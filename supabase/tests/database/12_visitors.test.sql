-- Visitantes (quem não entrou): veem o conteúdo público, sem os recusados; não escrevem nem leem dados privados.
begin;
create extension if not exists pgtap;
select plan(14);

-- Age como a conta, do jeito que a API do Supabase faz. Não devolve linhas (não atrapalha a saída TAP).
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

create function pg_temp.as_postgres() returns setof text language plpgsql as $fn$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$fn$;

\set ana 'a0000000-0000-4000-8000-000000000001'
\set bruno 'a0000000-0000-4000-8000-000000000002'
\set admin 'a0000000-0000-4000-8000-000000000003'
\set novo 'a0000000-0000-4000-8000-000000000004'

insert into auth.users (id, email) values
  (:'ana', 'ana@teste.dev'), (:'bruno', 'bruno@teste.dev'), (:'admin', 'admin@teste.dev'), (:'novo', 'novo@teste.dev');
insert into public.admins (user_id) values (:'admin');
insert into public.profiles_private (id, birth_date, gender, show_age, show_gender) values
  (:'ana', '1995-05-10', 'mulher', true, false),
  (:'bruno', '2000-01-01', 'homem', false, true),
  (:'admin', '1990-01-01', null, false, false);
insert into public.profiles (id, username, name, city, skates, modalities, level) values
  (:'ana', 'ana', 'Ana', 'Rio de Janeiro', 'inline', '{slalom}', 'intermediario'),
  (:'bruno', 'bruno', 'Bruno', 'Niterói', 'quad', '{passeio}', 'iniciante'),
  (:'admin', 'admin', 'Admin', 'São Paulo', 'ambos', '{passeio}', 'avancado');

-- Um lugar aprovado, um recusado, um grupo, uma pessoa que favoritou e o WhatsApp dela.
select pg_temp.login(:'admin');
insert into public.spots (name, latitude, longitude, modalities) values ('Aterro', -22.93, -43.17, '{slalom}');
select pg_temp.login(:'ana');
insert into public.spots (name, latitude, longitude, modalities) values ('Quadra da Ana', -22.9, -43.2, '{street}');
insert into public.spot_favorites (spot_id) select id from public.spots where name = 'Aterro';
update public.profiles_private set whatsapp = '5521987654321', show_whatsapp = true where id = auth.uid();
select pg_temp.login(:'admin');
select public.set_review_status('spot', (select id from public.spots where name = 'Quadra da Ana'), 'rejected');
select pg_temp.as_postgres();
insert into public.groups (name, city, created_by, status) values ('Rolê da Ana', 'Rio de Janeiro', :'ana', 'approved');

select pg_temp.logout();
-- 1. O que aparece.
select results_eq($$ select name from public.spots order by name $$, array['Aterro'], 'vê os lugares, menos os recusados');
select isnt_empty($$ select 1 from public.groups where name = 'Rolê da Ana' $$, 'vê os grupos');
select isnt_empty($$ select 1 from public.group_members $$, 'vê quem participa');
select results_eq(
  $$ select p.username from public.spot_favorites f join public.profiles p on p.id = f.user_id $$,
  array['ana'], 'vê quem favoritou (e o perfil público da pessoa)'
);
select results_eq(
  $$ select count(*)::int from public.modalities $$, array[11], 'vê as modalidades'
);

-- 2. O que não aparece.
select throws_ok($$ select * from public.profiles_private $$, '42501', null, 'não lê os dados privados');
select throws_ok($$ select * from public.notifications $$, '42501', null, 'não lê avisos');
select throws_ok($$ select * from public.admins $$, '42501', null, 'não lê a equipe da moderação');
select throws_ok(
  $$ select * from public.get_profile_details('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'não recebe o WhatsApp de ninguém'
);

-- 3. Não escreve em nada.
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities) values ('Invasão', -22.9, -43.2, '{street}') $$,
  '42501', null, 'não cria lugares'
);
select throws_ok(
  $$ insert into public.spot_favorites (spot_id) select id from public.spots where name = 'Aterro' $$,
  '42501', null, 'não favorita'
);
select throws_ok(
  $$ insert into public.group_members (group_id) select id from public.groups where name = 'Rolê da Ana' $$,
  '42501', null, 'não entra em grupos'
);
select throws_ok($$ update public.profiles set bio = 'hackeado' $$, '42501', null, 'não altera perfis');
select throws_ok($$ delete from public.spots $$, '42501', null, 'não apaga nada');

select * from finish();
rollback;
