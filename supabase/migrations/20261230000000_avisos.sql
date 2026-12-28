-- Quero Patinar: avisos (notificações) e edição pela administração.
-- Como aplicar: rode depois de 20261229000000_cep.sql, colando no SQL Editor (uma única vez).
--
-- Quem cria algo só fica sabendo da moderação quando ela recusa ou edita o que a pessoa criou.
-- Além disso: eventos novos dos grupos em que a pessoa está e, se ela quiser, eventos novos perto do CEP dela.
-- Os avisos são criados só pelo banco (gatilhos); o app apenas lê, marca como lidos e apaga.

begin;

-- 1. Preferências (nos dados privados: só a própria pessoa lê e muda).
alter table public.profiles_private
  add column notify_group_events boolean not null default true,
  -- Raio em km a partir do ponto do CEP. null = não avisar.
  add column notify_nearby_km integer check (notify_nearby_km in (2, 5, 10, 25, 50));

-- 2. Avisos.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('rejected', 'edited', 'group_event', 'nearby_event')),
  subject_kind text not null check (subject_kind in ('spot', 'group', 'event')),
  subject_id uuid not null,
  -- Cópias do momento do aviso: o texto continua fazendo sentido mesmo se algo mudar depois.
  subject_name text not null,
  latitude double precision,
  longitude double precision,
  starts_at timestamptz, -- eventos
  group_name text, -- eventos de grupo
  distance_km double precision, -- eventos perto
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_subject_idx on public.notifications (subject_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Cada pessoa vê os próprios avisos" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada pessoa marca os próprios avisos como lidos" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Cada pessoa apaga os próprios avisos" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

-- 3. A administração edita qualquer pico, grupo ou evento (quem criou é avisado).
grant update (name, description, latitude, longitude, modalities, photo_path) on public.spots to authenticated;

create policy "A administração edita os picos" on public.spots
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "A administração edita os grupos" on public.groups
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "A administração edita os eventos" on public.events
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- 4. Recusado ou editado pela administração: avisa quem criou.
create function public.notify_review_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := case tg_table_name when 'spots' then 'spot' when 'groups' then 'group' else 'event' end;
  v_new jsonb := to_jsonb(new);
  v_old jsonb := to_jsonb(old);
  v_name text := coalesce(v_new ->> 'name', v_new ->> 'title');
  v_starts timestamptz := (v_new ->> 'starts_at')::timestamptz;
begin
  if new.created_by is null then
    return new;
  end if;

  -- Recusado agora (por outra pessoa; a administração não avisa a si mesma).
  if new.status = 'rejected' and old.status <> 'rejected' and (select auth.uid()) is distinct from new.created_by then
    insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name, latitude, longitude, starts_at)
    values (new.created_by, 'rejected', v_kind, new.id, v_name, new.latitude, new.longitude, v_starts);
    -- Um evento recusado some para as outras pessoas: os avisos sobre ele também.
    if v_kind = 'event' then
      delete from public.notifications
      where subject_id = new.id and type in ('group_event', 'nearby_event');
    end if;
  end if;

  -- Voltou atrás (ex.: "Desfazer" na moderação): o aviso de recusa que ainda não foi lido sai.
  if old.status = 'rejected' and new.status <> 'rejected' then
    delete from public.notifications
    where subject_id = new.id and type = 'rejected' and user_id = new.created_by and read_at is null;
  end if;

  -- Editado pela administração: compara só o conteúdo (não o status nem as datas de controle).
  if public.is_admin() and (select auth.uid()) is distinct from new.created_by
     and (v_new - 'status' - 'updated_at') is distinct from (v_old - 'status' - 'updated_at') then
    -- Várias edições seguidas viram um aviso só, enquanto ele não for lido.
    update public.notifications
      set created_at = now(), subject_name = v_name, latitude = new.latitude, longitude = new.longitude, starts_at = v_starts
      where user_id = new.created_by and subject_id = new.id and type = 'edited' and read_at is null;
    if not found then
      insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name, latitude, longitude, starts_at)
      values (new.created_by, 'edited', v_kind, new.id, v_name, new.latitude, new.longitude, v_starts);
    end if;
  end if;

  return new;
end;
$$;

create trigger spots_notify_review after update on public.spots
  for each row execute function public.notify_review_change();
create trigger groups_notify_review after update on public.groups
  for each row execute function public.notify_review_change();
create trigger events_notify_review after update on public.events
  for each row execute function public.notify_review_change();

-- 5. Evento novo: avisa quem está no grupo do evento e quem pediu avisos de eventos perto do CEP.
create function public.notify_new_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is not null then
    insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name, latitude, longitude, starts_at, group_name)
    select m.user_id, 'group_event', 'event', new.id, new.title, new.latitude, new.longitude, new.starts_at, g.name
    from public.group_members m
    join public.groups g on g.id = m.group_id
    join public.profiles_private p on p.id = m.user_id
    where m.group_id = new.group_id
      and m.user_id is distinct from new.created_by
      and p.notify_group_events;
  end if;

  -- Perto: distância em linha reta do ponto do CEP (haversine), com um corte rápido por latitude antes.
  insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name, latitude, longitude, starts_at, distance_km)
  select near.id, 'nearby_event', 'event', new.id, new.title, new.latitude, new.longitude, new.starts_at, near.km
  from (
    select p.id, p.notify_nearby_km,
      2 * 6371 * asin(least(1, sqrt(
        power(sin(radians(new.latitude - p.home_latitude) / 2), 2)
        + cos(radians(p.home_latitude)) * cos(radians(new.latitude))
          * power(sin(radians(new.longitude - p.home_longitude) / 2), 2)
      ))) as km
    from public.profiles_private p
    where p.notify_nearby_km is not null
      and p.home_latitude is not null
      and p.id is distinct from new.created_by
      and abs(new.latitude - p.home_latitude) <= p.notify_nearby_km / 111.0
  ) near
  where near.km <= near.notify_nearby_km
    -- Quem já foi avisado pelo grupo não recebe dois avisos do mesmo evento.
    and not exists (
      select 1 from public.notifications n where n.subject_id = new.id and n.user_id = near.id
    );

  return new;
end;
$$;

create trigger events_notify_new after insert on public.events
  for each row execute function public.notify_new_event();

-- 6. Algo apagado: os avisos sobre ele saem junto.
create function public.delete_subject_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where subject_id = old.id;
  return old;
end;
$$;

create trigger spots_delete_notifications after delete on public.spots
  for each row execute function public.delete_subject_notifications();
create trigger groups_delete_notifications after delete on public.groups
  for each row execute function public.delete_subject_notifications();
create trigger events_delete_notifications after delete on public.events
  for each row execute function public.delete_subject_notifications();

-- Só os gatilhos chamam estas funções.
revoke execute on function public.notify_review_change, public.notify_new_event, public.delete_subject_notifications
  from public, anon, authenticated;

commit;
