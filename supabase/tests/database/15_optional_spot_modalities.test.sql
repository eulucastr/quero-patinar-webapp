-- Lugares podem não ter modalidade; perfis e eventos continuam exigindo pelo menos uma.
begin;
create extension if not exists pgtap;
select plan(3);

\set ana 'a0000000-0000-4000-8000-000000000001'
insert into auth.users (id, email) values (:'ana', 'ana@teste.dev');
insert into public.profiles_private (id, birth_date) values (:'ana', '1995-05-10');
insert into public.profiles (id, username, name, city, skates, modalities, level) values
  (:'ana', 'ana', 'Ana', 'Rio de Janeiro', 'inline', '{slalom}', 'intermediario');

select set_config('request.jwt.claims', json_build_object('sub', :'ana', 'role', 'authenticated')::text, true);
set local role authenticated;

select lives_ok(
  $$ insert into public.spots (name, latitude, longitude) values ('Praça sem modalidade', -22.9, -43.2) $$,
  'um lugar sem modalidade é salvo'
);
select results_eq(
  $$ select cardinality(modalities) from public.spots where name = 'Praça sem modalidade' $$,
  array[0], 'com a lista vazia'
);

reset role;
select ok(
  exists (select 1 from pg_constraint where conname = 'profiles_modalities_check')
  and exists (select 1 from pg_constraint where conname = 'events_modalities_check'),
  'perfis e eventos continuam exigindo pelo menos uma'
);

select * from finish();
rollback;
