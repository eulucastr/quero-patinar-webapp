-- Quero Patinar: eventos (rolês), com "Eu vou" e ligação opcional a um grupo.
-- Como aplicar: rode depois de 20261225000000_aprovacao_automatica_admin.sql, colando no SQL Editor (uma única vez).

begin;

-- 1. Eventos. Qualquer pessoa cria; só quem administra um grupo pode ligar o evento a ele.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text check (char_length(description) <= 1000),
  starts_at timestamptz not null,
  -- Sem horário de término, o banco considera 3 horas de duração (ver set_event_end).
  ends_at timestamptz not null,
  place_name text check (char_length(btrim(place_name)) between 2 and 100),
  city text not null check (char_length(btrim(city)) between 2 and 60),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  modalities text[] not null check (
    cardinality(modalities) >= 1
    and modalities <@ array[
      'passeio', 'street', 'park', 'slalom', 'velocidade', 'downhill',
      'danca', 'artistico', 'hockey', 'derby', 'outra'
    ]
  ),
  -- Se o grupo for apagado, o evento continua, sem grupo.
  group_id uuid references public.groups (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_ends_after_start check (ends_at > starts_at)
);

create index events_ends_at_idx on public.events (ends_at);
create index events_group_idx on public.events (group_id);

create function public.set_event_end() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ends_at is null then
    new.ends_at = new.starts_at + interval '3 hours';
  end if;
  return new;
end;
$$;

create trigger events_set_end
  before insert or update on public.events
  for each row execute function public.set_event_end();

create trigger events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- O que a administração cria já nasce aprovado (mesma regra de grupos e picos).
create trigger events_approve_admin
  before insert on public.events
  for each row execute function public.approve_admin_content();

-- Quem cria o evento já vai (como quem cria um grupo já participa dele).
-- security definer: a tabela de presenças é criada logo abaixo e só aceita a própria pessoa.
create function public.add_event_creator() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null then
    insert into public.event_attendees (event_id, user_id) values (new.id, new.created_by);
  end if;
  return new;
end;
$$;

create trigger events_add_creator
  after insert on public.events
  for each row execute function public.add_event_creator();

-- Editar um evento aprovado faz ele voltar para a fila, menos quando quem edita administra o app.
create function public.review_event_again() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'approved' and not public.is_admin() and (
    new.title, new.description, new.starts_at, new.ends_at, new.place_name, new.city,
    new.latitude, new.longitude, new.modalities, new.group_id
  ) is distinct from (
    old.title, old.description, old.starts_at, old.ends_at, old.place_name, old.city,
    old.latitude, old.longitude, old.modalities, old.group_id
  ) then
    new.status = 'pending';
  end if;
  return new;
end;
$$;

create trigger events_review_again
  before update on public.events
  for each row execute function public.review_event_again();

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select, delete on public.events to authenticated;
-- status e created_by ficam de fora: o app não consegue escolher.
grant insert (title, description, starts_at, ends_at, place_name, city, latitude, longitude, modalities, group_id)
  on public.events to authenticated;
grant update (title, description, starts_at, ends_at, place_name, city, latitude, longitude, modalities, group_id)
  on public.events to authenticated;

create policy "Eventos visíveis, menos os recusados" on public.events
  for select to authenticated using (
    status <> 'rejected' or created_by = (select auth.uid()) or (select public.is_admin())
  );

-- Evento novo precisa começar no futuro; o grupo, se houver, tem que ser de quem cria.
create policy "Qualquer pessoa cria um evento" on public.events
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and starts_at > now()
    and (
      group_id is null
      or exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    )
  );

create policy "Só quem criou edita o evento" on public.events
  for update to authenticated
  using (created_by = (select auth.uid()))
  with check (
    created_by = (select auth.uid())
    and (
      group_id is null
      or exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    )
  );

create policy "Só quem criou apaga o evento" on public.events
  for delete to authenticated using (created_by = (select auth.uid()));

-- 2. "Eu vou".
create table public.event_attendees (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_attendees_user_idx on public.event_attendees (user_id);

alter table public.event_attendees enable row level security;
revoke all on public.event_attendees from anon, authenticated;
grant select, delete on public.event_attendees to authenticated;
grant insert (event_id) on public.event_attendees to authenticated;

create policy "Presenças visíveis para quem está logado" on public.event_attendees
  for select to authenticated using (true);

-- A consulta aos eventos respeita a regra deles: não dá para ir a um evento recusado nem a um que já acabou.
create policy "Cada pessoa confirma a própria presença" on public.event_attendees
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.events e where e.id = event_id and e.ends_at > now())
  );

create policy "Cada pessoa desiste por conta própria" on public.event_attendees
  for delete to authenticated using (user_id = (select auth.uid()));

-- 3. Moderação: a mesma função agora aceita eventos.
create or replace function public.set_review_status(p_kind text, p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  if p_kind = 'group' then
    update public.groups set status = p_status where id = p_id;
  elsif p_kind = 'spot' then
    update public.spots set status = p_status where id = p_id;
  elsif p_kind = 'event' then
    update public.events set status = p_status where id = p_id;
  else
    raise exception 'tipo_invalido';
  end if;
end;
$$;

commit;
