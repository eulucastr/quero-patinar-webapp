-- Quero Patinar: as modalidades passam a ser uma lista no banco, que a superadmin edita no app
-- (adicionar, renomear, reordenar, arquivar e restaurar).
-- Como aplicar: rode depois de 20270102000000_lugares_e_favoritos.sql, colando no SQL Editor (uma única vez).

begin;

-- 1. A lista. `value` é o que fica gravado nos perfis, lugares e eventos (nunca muda); `label` é o nome que
-- aparece (pode mudar). Arquivar tira das escolhas, mas quem já tem a modalidade continua com ela.
create table public.modalities (
  value text primary key check (value ~ '^[a-z0-9_]{2,30}$'),
  label text not null check (char_length(btrim(label)) between 2 and 30),
  position integer not null,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index modalities_label_key on public.modalities (lower(btrim(label)));

insert into public.modalities (value, label, position) values
  ('passeio', 'Passeio', 1),
  ('street', 'Street', 2),
  ('park', 'Park', 3),
  ('slalom', 'Slalom', 4),
  ('velocidade', 'Velocidade', 5),
  ('downhill', 'Downhill', 6),
  ('danca', 'Dança', 7),
  ('artistico', 'Artístico', 8),
  ('hockey', 'Hockey', 9),
  ('derby', 'Roller derby', 10),
  ('outra', 'Outra', 11);

alter table public.modalities enable row level security;
revoke all on public.modalities from anon, authenticated;
grant select on public.modalities to authenticated;

-- Todas, inclusive as arquivadas: os itens que já têm uma arquivada continuam mostrando o nome dela.
create policy "Modalidades visíveis para quem está logado" on public.modalities
  for select to authenticated using (true);

-- 2. Quem grava modalidades nos perfis, lugares e eventos: só valores da lista. Uma arquivada só vale se o item
-- já a tinha (editar um perfil antigo não pode dar erro); escolher de novo, não.
create function public.check_modalities() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_before text[] := '{}';
  v_bad text;
begin
  if tg_op = 'UPDATE' then
    v_before := old.modalities;
  else
    -- Inserir pode ser a primeira parte de um "insert ... on conflict do update" (o perfil salvo de novo):
    -- o que já estava gravado também vale.
    execute format('select modalities from %I.%I where id = $1', tg_table_schema, tg_table_name)
      into v_before using new.id;
    v_before := coalesce(v_before, '{}');
  end if;

  select value into v_bad
  from unnest(new.modalities) as picked(value)
  where not exists (
    select 1 from public.modalities m
    where m.value = picked.value and (m.archived_at is null or picked.value = any (v_before))
  )
  limit 1;

  if v_bad is not null then
    raise exception 'modalidade_invalida' using errcode = '23514', detail = v_bad;
  end if;
  return new;
end;
$$;

alter table public.profiles drop constraint profiles_modalities_check;
alter table public.profiles add constraint profiles_modalities_check check (cardinality(modalities) >= 1);
alter table public.spots drop constraint spots_modalities_check;
alter table public.spots add constraint spots_modalities_check check (cardinality(modalities) >= 1);
alter table public.events drop constraint events_modalities_check;
alter table public.events add constraint events_modalities_check check (cardinality(modalities) >= 1);

create trigger profiles_check_modalities before insert or update of modalities on public.profiles
  for each row execute function public.check_modalities();
create trigger spots_check_modalities before insert or update of modalities on public.spots
  for each row execute function public.check_modalities();
create trigger events_check_modalities before insert or update of modalities on public.events
  for each row execute function public.check_modalities();

-- 3. Edição, só pela superadmin. Funções (e não acesso direto à tabela) para reordenar de uma vez só e conferir
-- as regras: nome único, e sempre pelo menos uma modalidade ativa (os formulários exigem uma).

create function public.add_modality(p_label text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_label text := btrim(p_label);
  v_base text;
  v_value text;
  v_n integer := 1;
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  -- Uma edição da lista por vez: duas superadmins mexendo na ordem ao mesmo tempo não embaralham as posições.
  lock table public.modalities in share row exclusive mode;
  if char_length(v_label) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  if exists (select 1 from public.modalities where lower(btrim(label)) = lower(v_label)) then
    raise exception 'modalidade_ja_existe';
  end if;

  -- O valor gravado vem do nome: "Dança Jam" → danca_jam (e danca_jam_2 se já existir).
  v_base := left(btrim(regexp_replace(
    translate(lower(v_label), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', '_', 'g'), '_'), 26);
  if char_length(v_base) < 2 then
    v_base := 'modalidade';
  end if;
  v_value := v_base;
  while exists (select 1 from public.modalities where value = v_value) loop
    v_n := v_n + 1;
    v_value := v_base || '_' || v_n;
  end loop;

  insert into public.modalities (value, label, position)
  values (v_value, v_label, coalesce((select max(position) from public.modalities), 0) + 1);
  return v_value;
end;
$$;

create function public.rename_modality(p_value text, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_label text := btrim(p_label);
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  if char_length(v_label) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  if exists (
    select 1 from public.modalities where lower(btrim(label)) = lower(v_label) and value <> p_value
  ) then
    raise exception 'modalidade_ja_existe';
  end if;
  update public.modalities set label = v_label where value = p_value;
  if not found then
    raise exception 'modalidade_nao_encontrada';
  end if;
end;
$$;

-- Troca de lugar com a vizinha (entre as ativas): p_offset -1 sobe, 1 desce. Na ponta, não faz nada.
create function public.move_modality(p_value text, p_offset integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_position integer;
  v_neighbor text;
  v_neighbor_position integer;
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  -- Uma edição da lista por vez: duas superadmins mexendo na ordem ao mesmo tempo não embaralham as posições.
  lock table public.modalities in share row exclusive mode;
  select position into v_position from public.modalities where value = p_value and archived_at is null;
  if v_position is null then
    raise exception 'modalidade_nao_encontrada';
  end if;
  select value, position into v_neighbor, v_neighbor_position
  from public.modalities
  where archived_at is null
    and case when p_offset < 0 then position < v_position else position > v_position end
  order by case when p_offset < 0 then -position else position end
  limit 1;
  if v_neighbor is null then
    return;
  end if;
  update public.modalities set position = v_neighbor_position where value = p_value;
  update public.modalities set position = v_position where value = v_neighbor;
end;
$$;

-- Arquivar: some das escolhas e dos filtros; quem já tem continua com ela. Restaurar: volta, no fim da lista.
create function public.set_modality_archived(p_value text, p_archived boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  -- Uma edição da lista por vez: duas superadmins mexendo na ordem ao mesmo tempo não embaralham as posições.
  lock table public.modalities in share row exclusive mode;
  if not exists (select 1 from public.modalities where value = p_value) then
    raise exception 'modalidade_nao_encontrada';
  end if;
  if p_archived then
    if not exists (select 1 from public.modalities where archived_at is null and value <> p_value) then
      raise exception 'ultima_modalidade';
    end if;
    update public.modalities set archived_at = coalesce(archived_at, now()) where value = p_value;
  else
    update public.modalities
    set archived_at = null, position = (select max(position) from public.modalities) + 1
    where value = p_value and archived_at is not null;
  end if;
end;
$$;

revoke all on function public.check_modalities() from public, anon, authenticated;
revoke all on function public.add_modality(text) from public, anon;
revoke all on function public.rename_modality(text, text) from public, anon;
revoke all on function public.move_modality(text, integer) from public, anon;
revoke all on function public.set_modality_archived(text, boolean) from public, anon;
grant execute on function public.add_modality(text) to authenticated;
grant execute on function public.rename_modality(text, text) to authenticated;
grant execute on function public.move_modality(text, integer) to authenticated;
grant execute on function public.set_modality_archived(text, boolean) to authenticated;

commit;
