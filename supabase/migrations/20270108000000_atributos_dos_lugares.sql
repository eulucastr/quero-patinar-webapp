-- Quero Patinar: atributos dos lugares (tipo de piso, bebedouro, banheiro, estacionamento, inclinação, iluminação…),
-- que a moderação edita no app: adicionar, renomear, reordenar e remover atributos e as opções das listas.
-- Como aplicar: rode depois de 20270107000000_imagens.sql, colando no SQL Editor (uma única vez).
--
-- Dois tipos de atributo:
--   - sim/não ('bool'): o lugar tem ou não tem (ex.: Bebedouro). Só aparece quando tem.
--   - lista ('list'): uma ou mais opções (ex.: Tipo de piso → Asfalto, Granito).
-- O lugar guarda, em spots.attributes, os ids do que foi marcado: o id do atributo sim/não, ou o id de cada opção
-- escolhida de uma lista. Renomear não mexe nos lugares; remover apaga o atributo e as opções, e o app ignora os ids
-- que sobrarem nos lugares (somem na próxima edição do lugar).

begin;

-- 1. As tabelas.
create table public.spot_attributes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 30),
  kind text not null check (kind in ('bool', 'list')),
  position integer not null,
  created_at timestamptz not null default now()
);
create unique index spot_attributes_name_key on public.spot_attributes (lower(btrim(name)));

create table public.spot_attribute_options (
  id uuid primary key default gen_random_uuid(),
  attribute_id uuid not null references public.spot_attributes (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 2 and 30),
  position integer not null,
  created_at timestamptz not null default now()
);
create unique index spot_attribute_options_label_key
  on public.spot_attribute_options (attribute_id, lower(btrim(label)));
create index spot_attribute_options_attribute_idx on public.spot_attribute_options (attribute_id);

-- Leitura para todo mundo (visitantes também veem os lugares); escrita só pelas funções abaixo.
alter table public.spot_attributes enable row level security;
alter table public.spot_attribute_options enable row level security;
revoke all on public.spot_attributes, public.spot_attribute_options from anon, authenticated;
grant select on public.spot_attributes, public.spot_attribute_options to anon, authenticated;
create policy "Atributos visíveis para todos" on public.spot_attributes
  for select to anon, authenticated using (true);
create policy "Opções visíveis para todos" on public.spot_attribute_options
  for select to anon, authenticated using (true);

-- 2. Os que já vêm prontos.
with created as (
  insert into public.spot_attributes (name, kind, position) values
    ('Tipo de piso', 'list', 1),
    ('Inclinação', 'list', 2),
    ('Iluminação', 'list', 3),
    ('Bebedouro', 'bool', 4),
    ('Banheiro', 'bool', 5),
    ('Estacionamento', 'bool', 6)
  returning id, name
)
insert into public.spot_attribute_options (attribute_id, label, position)
select created.id, option.label, option.position
from created
join (values
  ('Tipo de piso', 'Asfalto', 1),
  ('Tipo de piso', 'Concreto liso', 2),
  ('Tipo de piso', 'Cimento queimado', 3),
  ('Tipo de piso', 'Granito', 4),
  ('Tipo de piso', 'Pedra portuguesa', 5),
  ('Tipo de piso', 'Madeira', 6),
  ('Tipo de piso', 'Piso emborrachado', 7),
  ('Inclinação', 'Plano', 1),
  ('Inclinação', 'Pouca inclinação', 2),
  ('Inclinação', 'Muita inclinação', 3),
  ('Iluminação', 'Bem iluminado', 1),
  ('Iluminação', 'Pouca iluminação', 2),
  ('Iluminação', 'Sem iluminação', 3)
) as option (attribute, label, position) on option.attribute = created.name;

-- 3. O que o lugar tem. Quem cria marca ao criar; depois, só a moderação edita (como o resto do lugar).
alter table public.spots add column attributes uuid[] not null default '{}';
grant insert (attributes), update (attributes) on public.spots to authenticated;

-- Só ids que existem: um atributo sim/não ou uma opção de lista. Os que o lugar já tinha continuam valendo (um
-- atributo removido não impede de salvar o lugar).
create function public.check_spot_attributes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_before uuid[] := case when tg_op = 'UPDATE' then old.attributes else '{}' end;
  v_bad uuid;
begin
  select picked.id into v_bad
  from unnest(new.attributes) as picked(id)
  where not picked.id = any (v_before)
    and not exists (select 1 from public.spot_attributes a where a.id = picked.id and a.kind = 'bool')
    and not exists (select 1 from public.spot_attribute_options o where o.id = picked.id)
  limit 1;
  if v_bad is not null then
    raise exception 'atributo_invalido' using errcode = '23514', detail = v_bad::text;
  end if;
  -- Sem repetidos.
  new.attributes := array(select distinct unnest(new.attributes));
  return new;
end;
$$;

create trigger spots_check_attributes before insert or update of attributes on public.spots
  for each row execute function public.check_spot_attributes();

-- 4. Edição, pela moderação. Funções (e não acesso direto às tabelas) para reordenar de uma vez só e conferir as
-- regras: nomes únicos, e toda lista com pelo menos uma opção.

create function public.add_spot_attribute(p_name text, p_kind text, p_options text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_name);
  v_id uuid;
  v_label text;
  v_position integer := 0;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  -- Uma edição da lista por vez: duas pessoas mexendo na ordem ao mesmo tempo não embaralham as posições.
  lock table public.spot_attributes in share row exclusive mode;
  if char_length(v_name) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  if p_kind not in ('bool', 'list') then
    raise exception 'tipo_invalido';
  end if;
  if exists (select 1 from public.spot_attributes where lower(btrim(name)) = lower(v_name)) then
    raise exception 'atributo_ja_existe';
  end if;
  if p_kind = 'list' and coalesce(cardinality(array_remove(p_options, null)), 0) = 0 then
    raise exception 'lista_sem_opcoes';
  end if;

  insert into public.spot_attributes (name, kind, position)
  values (v_name, p_kind, coalesce((select max(position) from public.spot_attributes), 0) + 1)
  returning id into v_id;

  if p_kind = 'list' then
    foreach v_label in array p_options loop
      v_label := btrim(v_label);
      continue when v_label is null or v_label = '';
      if char_length(v_label) not between 2 and 30 then
        raise exception 'nome_invalido';
      end if;
      if exists (
        select 1 from public.spot_attribute_options where attribute_id = v_id and lower(btrim(label)) = lower(v_label)
      ) then
        raise exception 'opcao_ja_existe';
      end if;
      v_position := v_position + 1;
      insert into public.spot_attribute_options (attribute_id, label, position) values (v_id, v_label, v_position);
    end loop;
    if v_position = 0 then
      raise exception 'lista_sem_opcoes';
    end if;
  end if;
  return v_id;
end;
$$;

create function public.rename_spot_attribute(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(p_name);
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  if char_length(v_name) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  if exists (select 1 from public.spot_attributes where lower(btrim(name)) = lower(v_name) and id <> p_id) then
    raise exception 'atributo_ja_existe';
  end if;
  update public.spot_attributes set name = v_name where id = p_id;
  if not found then
    raise exception 'atributo_nao_encontrado';
  end if;
end;
$$;

-- Troca de lugar com o vizinho: p_offset -1 sobe, 1 desce. Na ponta, não faz nada.
create function public.move_spot_attribute(p_id uuid, p_offset integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_position integer;
  v_neighbor uuid;
  v_neighbor_position integer;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  lock table public.spot_attributes in share row exclusive mode;
  select position into v_position from public.spot_attributes where id = p_id;
  if v_position is null then
    raise exception 'atributo_nao_encontrado';
  end if;
  select id, position into v_neighbor, v_neighbor_position
  from public.spot_attributes
  where case when p_offset < 0 then position < v_position else position > v_position end
  order by case when p_offset < 0 then -position else position end
  limit 1;
  if v_neighbor is null then
    return;
  end if;
  update public.spot_attributes set position = v_neighbor_position where id = p_id;
  update public.spot_attributes set position = v_position where id = v_neighbor;
end;
$$;

-- Remove o atributo e as opções dele. Os lugares deixam de mostrá-lo.
create function public.remove_spot_attribute(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  delete from public.spot_attributes where id = p_id;
  if not found then
    raise exception 'atributo_nao_encontrado';
  end if;
end;
$$;

create function public.add_spot_attribute_option(p_attribute_id uuid, p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_label text := btrim(p_label);
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  lock table public.spot_attribute_options in share row exclusive mode;
  if not exists (select 1 from public.spot_attributes where id = p_attribute_id and kind = 'list') then
    raise exception 'atributo_nao_encontrado';
  end if;
  if char_length(v_label) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  if exists (
    select 1 from public.spot_attribute_options
    where attribute_id = p_attribute_id and lower(btrim(label)) = lower(v_label)
  ) then
    raise exception 'opcao_ja_existe';
  end if;
  insert into public.spot_attribute_options (attribute_id, label, position)
  values (
    p_attribute_id, v_label,
    coalesce((select max(position) from public.spot_attribute_options where attribute_id = p_attribute_id), 0) + 1
  )
  returning id into v_id;
  return v_id;
end;
$$;

create function public.rename_spot_attribute_option(p_id uuid, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_label text := btrim(p_label);
  v_attribute uuid;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  if char_length(v_label) not between 2 and 30 then
    raise exception 'nome_invalido';
  end if;
  select attribute_id into v_attribute from public.spot_attribute_options where id = p_id;
  if v_attribute is null then
    raise exception 'opcao_nao_encontrada';
  end if;
  if exists (
    select 1 from public.spot_attribute_options
    where attribute_id = v_attribute and lower(btrim(label)) = lower(v_label) and id <> p_id
  ) then
    raise exception 'opcao_ja_existe';
  end if;
  update public.spot_attribute_options set label = v_label where id = p_id;
end;
$$;

create function public.move_spot_attribute_option(p_id uuid, p_offset integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_attribute uuid;
  v_position integer;
  v_neighbor uuid;
  v_neighbor_position integer;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  lock table public.spot_attribute_options in share row exclusive mode;
  select attribute_id, position into v_attribute, v_position from public.spot_attribute_options where id = p_id;
  if v_attribute is null then
    raise exception 'opcao_nao_encontrada';
  end if;
  select id, position into v_neighbor, v_neighbor_position
  from public.spot_attribute_options
  where attribute_id = v_attribute
    and case when p_offset < 0 then position < v_position else position > v_position end
  order by case when p_offset < 0 then -position else position end
  limit 1;
  if v_neighbor is null then
    return;
  end if;
  update public.spot_attribute_options set position = v_neighbor_position where id = p_id;
  update public.spot_attribute_options set position = v_position where id = v_neighbor;
end;
$$;

-- Uma lista fica sempre com pelo menos uma opção (para tirar todas, remova o atributo).
create function public.remove_spot_attribute_option(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_attribute uuid;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  lock table public.spot_attribute_options in share row exclusive mode;
  select attribute_id into v_attribute from public.spot_attribute_options where id = p_id;
  if v_attribute is null then
    raise exception 'opcao_nao_encontrada';
  end if;
  if not exists (select 1 from public.spot_attribute_options where attribute_id = v_attribute and id <> p_id) then
    raise exception 'ultima_opcao';
  end if;
  delete from public.spot_attribute_options where id = p_id;
end;
$$;

revoke all on function public.check_spot_attributes() from public, anon, authenticated;
revoke all on function public.add_spot_attribute(text, text, text[]) from public, anon;
revoke all on function public.rename_spot_attribute(uuid, text) from public, anon;
revoke all on function public.move_spot_attribute(uuid, integer) from public, anon;
revoke all on function public.remove_spot_attribute(uuid) from public, anon;
revoke all on function public.add_spot_attribute_option(uuid, text) from public, anon;
revoke all on function public.rename_spot_attribute_option(uuid, text) from public, anon;
revoke all on function public.move_spot_attribute_option(uuid, integer) from public, anon;
revoke all on function public.remove_spot_attribute_option(uuid) from public, anon;
grant execute on function public.add_spot_attribute(text, text, text[]) to authenticated;
grant execute on function public.rename_spot_attribute(uuid, text) to authenticated;
grant execute on function public.move_spot_attribute(uuid, integer) to authenticated;
grant execute on function public.remove_spot_attribute(uuid) to authenticated;
grant execute on function public.add_spot_attribute_option(uuid, text) to authenticated;
grant execute on function public.rename_spot_attribute_option(uuid, text) to authenticated;
grant execute on function public.move_spot_attribute_option(uuid, integer) to authenticated;
grant execute on function public.remove_spot_attribute_option(uuid) to authenticated;

commit;
