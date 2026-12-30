-- Atributos dos lugares: lista no banco, editada pela moderação; os lugares só guardam o que existe.
begin;
create extension if not exists pgtap;
select plan(24);

create function pg_temp.login(p_user uuid) returns setof text language plpgsql as $fn$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
end;
$fn$;

create function pg_temp.logout() returns setof text language plpgsql as $fn$
begin
  reset role;
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  set local role anon;
end;
$fn$;

\set ana 'a0000000-0000-4000-8000-000000000001'
\set admin 'a0000000-0000-4000-8000-000000000003'

insert into auth.users (id, email) values (:'ana', 'ana@teste.dev'), (:'admin', 'admin@teste.dev');
insert into public.admins (user_id) values (:'admin');
insert into public.profiles_private (id, birth_date) values (:'ana', '1995-05-10'), (:'admin', '1990-01-01');
insert into public.profiles (id, username, name, city, skates, modalities, level) values
  (:'ana', 'ana', 'Ana', 'Rio de Janeiro', 'inline', '{slalom}', 'intermediario'),
  (:'admin', 'admin', 'Admin', 'São Paulo', 'ambos', '{passeio}', 'avancado');

-- Ids usados nos testes (dos que já vêm prontos).
create temp table ids as
select
  (select id from public.spot_attributes where name = 'Bebedouro') as bebedouro,
  (select id from public.spot_attributes where name = 'Tipo de piso') as piso,
  (select o.id from public.spot_attribute_options o join public.spot_attributes a on a.id = o.attribute_id
    where a.name = 'Tipo de piso' and o.label = 'Asfalto') as asfalto,
  (select o.id from public.spot_attribute_options o join public.spot_attributes a on a.id = o.attribute_id
    where a.name = 'Tipo de piso' and o.label = 'Granito') as granito;
grant select on ids to anon, authenticated;

-- 1. Os que já vêm prontos, e todo mundo lê (visitantes também).
select pg_temp.logout();
select results_eq(
  $$ select name from public.spot_attributes order by position $$,
  array['Tipo de piso', 'Inclinação', 'Iluminação', 'Bebedouro', 'Banheiro', 'Estacionamento'],
  'visitantes leem os atributos, na ordem'
);
select results_eq(
  $$ select count(*)::int from public.spot_attribute_options $$, array[13], 'e as opções das listas'
);
select throws_ok($$ select public.add_spot_attribute('Rampa', 'bool', null) $$, '42501', null, 'visitantes não editam');

-- 2. Quem não é da moderação não edita, nem grava direto nas tabelas.
select pg_temp.login(:'ana');
select throws_ok($$ select public.add_spot_attribute('Rampa', 'bool', null) $$, 'P0001', 'apenas_admin', 'pessoas não adicionam');
select throws_ok($$ select public.remove_spot_attribute((select bebedouro from ids)) $$, 'P0001', 'apenas_admin', 'nem removem');
select throws_ok(
  $$ insert into public.spot_attributes (name, kind, position) values ('X', 'bool', 99) $$, '42501', null,
  'ninguém grava direto na tabela'
);

-- 3. Quem cria um lugar marca o que ele tem; só ids que existem.
select lives_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities, attributes)
     values ('Pista', -22.9, -43.2, '{street}',
             array[(select bebedouro from ids), (select asfalto from ids), (select granito from ids), (select asfalto from ids)]) $$,
  'quem cria marca um sim/não e várias opções de uma lista'
);
select results_eq(
  $$ select cardinality(attributes) from public.spots where name = 'Pista' $$, array[3], 'sem repetidos'
);
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities, attributes)
     values ('Outra', -22.9, -43.2, '{street}', array[gen_random_uuid()]) $$,
  '23514', 'atributo_invalido', 'um id que não existe é recusado'
);
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities, attributes)
     values ('Outra', -22.9, -43.2, '{street}', array[(select piso from ids)]) $$,
  '23514', 'atributo_invalido', 'o id de uma lista (e não de uma opção) também'
);

-- 4. A moderação adiciona: sim/não, e lista com opções.
select pg_temp.login(:'admin');
select lives_ok($$ select public.add_spot_attribute('  Rampa ', 'bool', null) $$, 'adiciona um sim/não');
select results_eq(
  $$ select name, position from public.spot_attributes where name = 'Rampa' $$,
  $$ values ('Rampa'::text, 7) $$, 'com o nome limpo, no fim da lista'
);
select throws_ok($$ select public.add_spot_attribute('rampa', 'bool', null) $$, 'P0001', 'atributo_ja_existe', 'nome repetido, não');
select throws_ok($$ select public.add_spot_attribute('Sombra', 'list', '{}') $$, 'P0001', 'lista_sem_opcoes', 'lista sem opções, não');
select lives_ok($$ select public.add_spot_attribute('Sombra', 'list', array['Muita', ' Pouca ', '']) $$, 'adiciona uma lista');
select results_eq(
  $$ select o.label from public.spot_attribute_options o join public.spot_attributes a on a.id = o.attribute_id
     where a.name = 'Sombra' order by o.position $$,
  array['Muita', 'Pouca'], 'com as opções na ordem (as vazias ficam de fora)'
);

-- 5. Renomear, reordenar, e as opções.
select lives_ok($$ select public.rename_spot_attribute((select bebedouro from ids), 'Água') $$, 'renomeia');
select lives_ok($$ select public.move_spot_attribute((select bebedouro from ids), -1) $$, 'sobe');
select results_eq(
  $$ select name from public.spot_attributes where position in (3, 4) order by position $$,
  array['Água', 'Iluminação'], 'trocando de lugar com o de cima'
);
select lives_ok(
  $$ select public.add_spot_attribute_option((select piso from ids), 'Cerâmica') $$, 'adiciona uma opção'
);
select throws_ok(
  $$ select public.add_spot_attribute_option((select bebedouro from ids), 'Sim') $$, 'P0001', 'atributo_nao_encontrado',
  'sim/não não tem opções'
);
select throws_ok(
  $$ select public.remove_spot_attribute_option(o.id) from public.spot_attribute_options o
     join public.spot_attributes a on a.id = o.attribute_id where a.name = 'Sombra' $$,
  'P0001', 'ultima_opcao', 'a lista fica com pelo menos uma opção'
);

-- 6. Remover: o atributo sai; o lugar que o tinha continua salvando.
select lives_ok($$ select public.remove_spot_attribute((select bebedouro from ids)) $$, 'remove um atributo');
select lives_ok(
  $$ update public.spots set name = 'Pista nova', attributes = attributes where name = 'Pista' $$,
  'o lugar que tinha o atributo removido ainda salva'
);

select * from finish();
rollback;
