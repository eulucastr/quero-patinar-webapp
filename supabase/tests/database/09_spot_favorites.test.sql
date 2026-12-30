-- Favoritos de lugares: visíveis para quem está logado, só de lugares que cada um vê; cada um mexe só nos seus.
begin;
create extension if not exists pgtap;
select plan(12);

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

-- Um lugar aprovado (criado pela administração) e um da Ana, que vai ser recusado.
select pg_temp.login(:'admin');
insert into public.spots (name, latitude, longitude, modalities) values ('Aterro', -22.93, -43.17, '{slalom}');
select pg_temp.login(:'ana');
insert into public.spots (name, latitude, longitude, modalities) values ('Quadra da Ana', -22.9, -43.2, '{street}');

-- Favoritar: em nome de quem está logado.
select pg_temp.login(:'bruno');
select lives_ok(
  $$ insert into public.spot_favorites (spot_id) select id from public.spots where name = 'Aterro' $$,
  'qualquer pessoa favorita um lugar que vê'
);
select results_eq(
  $$ select user_id from public.spot_favorites $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid) $$,
  'o favorito fica em nome de quem favoritou'
);
select throws_ok(
  $$ insert into public.spot_favorites (spot_id) select id from public.spots where name = 'Aterro' $$,
  '23505', null, 'o mesmo lugar não entra duas vezes'
);
select throws_ok(
  $$ insert into public.spot_favorites (spot_id, user_id)
     select id, 'a0000000-0000-4000-8000-000000000001' from public.spots where name = 'Aterro' $$,
  '42501', null, 'ninguém favorita em nome de outra pessoa'
);

-- Quem favoritou é visível para quem está logado ("3 pessoas favoritaram"); apagar, só os próprios.
select pg_temp.login(:'ana');
select isnt_empty($$ select 1 from public.spot_favorites $$, 'os favoritos dos outros aparecem (quem favoritou cada lugar)');
select lives_ok(
  $$ delete from public.spot_favorites $$,
  'apagar os favoritos dos outros não dá erro...'
);
select pg_temp.login(:'bruno');
select isnt_empty($$ select 1 from public.spot_favorites $$, '...mas também não apaga nada');

-- Lugar recusado: não dá para favoritar, e os favoritos antigos somem enquanto ele estiver recusado.
select lives_ok(
  $$ insert into public.spot_favorites (spot_id) select id from public.spots where name = 'Quadra da Ana' $$,
  'favorita um lugar pendente (visível)'
);
select pg_temp.as_postgres();
create temp table quadra as select id from public.spots where name = 'Quadra da Ana';
grant select on quadra to authenticated;
select pg_temp.login(:'admin');
select public.set_review_status('spot', (select id from quadra), 'rejected');
select pg_temp.login(:'bruno');
select results_eq(
  $$ select count(*)::int from public.spot_favorites $$, array[1],
  'o favorito do lugar recusado some (só o Aterro continua)'
);
select throws_ok(
  $$ insert into public.spot_favorites (spot_id) select id from quadra $$,
  '42501', null, 'não dá para favoritar um lugar recusado'
);

-- Desfavoritar.
select lives_ok(
  $$ delete from public.spot_favorites where spot_id = (select id from public.spots where name = 'Aterro') $$,
  'desfaz o próprio favorito'
);
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from public.spot_favorites where spot_id = (select id from public.spots where name = 'Aterro') $$,
  array[0], 'o favorito foi mesmo apagado'
);

select * from finish();
rollback;
