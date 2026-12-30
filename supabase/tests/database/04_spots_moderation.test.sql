-- Lugares e moderação: status controlado pelo banco e só admin decide.
begin;
create extension if not exists pgtap;
select plan(13);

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

select pg_temp.login(:'ana');
select lives_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities) values ('Pista da Ana', -22.9, -43.2, '{street}') $$,
  'qualquer pessoa cria um lugar'
);
select results_eq(
  $$ select status, created_by from public.spots where name = 'Pista da Ana' $$,
  $$ values ('pending'::text, 'a0000000-0000-4000-8000-000000000001'::uuid) $$,
  'lugar nasce pendente, em nome de quem criou'
);
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities, status) values ('Aprovado', -22.9, -43.2, '{street}', 'approved') $$,
  '42501', null, 'o app não escolhe o status'
);
-- Modalidades são opcionais nos lugares (desde 20270109000000_lugares_sem_modalidade.sql).
select lives_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities) values ('Sem modalidade', -22.9, -43.2, '{}') $$,
  'lugar pode não ter modalidade'
);
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities) values ('Fora do mapa', 95, -43.2, '{street}') $$,
  '23514', null, 'coordenadas fora do planeta são recusadas'
);
select throws_ok(
  $$ update public.spots set status = 'approved' where name = 'Pista da Ana' $$,
  '42501', null, 'ninguém muda o status direto na tabela'
);

-- Só admin decide.
select pg_temp.login(:'bruno');
select throws_ok(
  $$ select public.set_review_status('spot', (select id from public.spots where name = 'Pista da Ana'), 'approved') $$,
  'P0001', 'apenas_admin', 'quem não administra não aprova'
);
select pg_temp.login(:'admin');
select results_eq($$ select public.is_admin() $$, array[true], 'is_admin reconhece quem administra');
select throws_ok(
  $$ select public.set_review_status('evento', gen_random_uuid(), 'approved') $$,
  'P0001', 'tipo_invalido', 'tipo desconhecido é recusado'
);
select public.set_review_status('spot', (select id from public.spots where name = 'Pista da Ana'), 'rejected');

select pg_temp.login(:'bruno');
select is_empty($$ select 1 from public.spots where name = 'Pista da Ana' $$, 'lugar recusado some para as outras pessoas');
select pg_temp.login(:'ana');
select isnt_empty($$ select 1 from public.spots where name = 'Pista da Ana' $$, 'quem criou ainda vê o lugar recusado');
select pg_temp.login(:'admin');
select isnt_empty($$ select 1 from public.spots where name = 'Pista da Ana' $$, 'admin vê os recusados (para poder restaurar)');

insert into public.spots (name, latitude, longitude, modalities) values ('Lugar Oficial', -23.5, -46.6, '{park}');
select results_eq($$ select status from public.spots where name = 'Lugar Oficial' $$, array['approved'], 'lugar do admin nasce aprovado');

select * from finish();
rollback;
