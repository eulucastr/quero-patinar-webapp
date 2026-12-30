-- Equipe: papéis de admin e superadmin, gerência pelo e-mail e a moderação apagando conteúdo.
begin;
create extension if not exists pgtap;
select plan(21);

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

-- A admin do início vira superadmin.
update public.admins set role = 'superadmin' where user_id = :'admin';

-- 1. Quem não é superadmin não gerencia a equipe.
select pg_temp.login(:'ana');
select throws_ok($$ select * from public.list_admins() $$, 'P0001', 'apenas_superadmin', 'usuária comum não vê a equipe');
select throws_ok($$ select public.add_admin_by_email('bruno@teste.dev') $$, 'P0001', 'apenas_superadmin', 'usuária comum não adiciona ninguém');
select ok((select public.my_admin_role()) is null, 'sem papel para quem não é da equipe');

-- 2. Superadmin adiciona pelo e-mail (sem diferenciar maiúsculas e espaços).
select pg_temp.login(:'admin');
select lives_ok($$ select public.add_admin_by_email('  ANA@teste.dev ') $$, 'superadmin adiciona pelo e-mail');
select throws_ok($$ select public.add_admin_by_email('ana@teste.dev') $$, 'P0001', 'ja_e_admin', 'quem já é da equipe não entra de novo');
select throws_ok($$ select public.add_admin_by_email('ninguem@teste.dev') $$, 'P0001', 'email_nao_encontrado', 'e-mail sem conta é recusado');
select results_eq(
  $$ select email, role from public.list_admins() order by email $$,
  $$ values ('admin@teste.dev'::text, 'superadmin'::text), ('ana@teste.dev'::text, 'admin'::text) $$,
  'a lista da equipe mostra e-mail e papel'
);

-- 3. Admin comum modera, mas não gerencia a equipe.
select pg_temp.login(:'ana');
select results_eq($$ select public.is_admin(), public.is_superadmin() $$, $$ values (true, false) $$, 'nova pessoa entra como admin');
select throws_ok($$ select public.add_admin_by_email('bruno@teste.dev') $$, 'P0001', 'apenas_superadmin', 'admin comum não adiciona ninguém');

-- 4. Promover e voltar; ninguém muda o próprio papel.
select pg_temp.login(:'admin');
select throws_ok(
  $$ select public.set_admin_role('a0000000-0000-4000-8000-000000000003', 'admin') $$,
  'P0001', 'nao_pode_mudar_a_si_mesmo', 'superadmin não rebaixa a si mesmo'
);
select throws_ok(
  $$ select public.remove_admin('a0000000-0000-4000-8000-000000000003') $$,
  'P0001', 'nao_pode_mudar_a_si_mesmo', 'superadmin não remove a si mesmo'
);
select lives_ok($$ select public.set_admin_role('a0000000-0000-4000-8000-000000000001', 'superadmin') $$, 'superadmin promove');
select pg_temp.login(:'ana');
select results_eq($$ select public.my_admin_role() $$, array['superadmin'], 'a pessoa promovida é superadmin');
select lives_ok($$ select public.set_admin_role('a0000000-0000-4000-8000-000000000003', 'admin') $$, 'outro superadmin pode rebaixar');
select throws_ok(
  $$ select public.set_admin_role('a0000000-0000-4000-8000-000000000002', 'superadmin') $$,
  'P0001', 'nao_e_admin', 'só promove quem já é da equipe'
);
select throws_ok(
  $$ select public.set_admin_role('a0000000-0000-4000-8000-000000000003', 'dono') $$,
  'P0001', 'papel_invalido', 'papel fora da lista é recusado'
);

-- 5. A tabela continua fechada para o app.
select throws_ok($$ insert into public.admins (user_id) values (auth.uid()) $$, '42501', null, 'ninguém escreve direto na tabela de admins');

-- 6. A moderação apaga conteúdo de outras pessoas; quem não é da equipe, não.
select pg_temp.as_postgres();
insert into public.spots (name, latitude, longitude, modalities, created_by) values ('Pista do Bruno', -22.9, -43.2, '{street}', :'bruno');
insert into public.groups (name, city, latitude, longitude, created_by) values ('Grupo do Bruno', 'Rio', -22.9, -43.2, :'bruno');
select pg_temp.login(:'novo');
delete from public.spots where name = 'Pista do Bruno';
delete from public.groups where name = 'Grupo do Bruno';
select pg_temp.as_postgres();
select results_eq(
  $$ select (select count(*) from public.spots where name = 'Pista do Bruno')::int + (select count(*) from public.groups where name = 'Grupo do Bruno')::int $$,
  array[2], 'quem não é da equipe não apaga o que é dos outros'
);
select pg_temp.login(:'admin');
delete from public.spots where name = 'Pista do Bruno';
delete from public.groups where name = 'Grupo do Bruno';
select pg_temp.as_postgres();
select is_empty(
  $$ select 1 from public.spots where name = 'Pista do Bruno' union all select 1 from public.groups where name = 'Grupo do Bruno' $$,
  'a moderação apaga lugares e grupos de qualquer pessoa'
);

-- 7. Remover da equipe.
select pg_temp.login(:'ana');
select lives_ok($$ select public.remove_admin('a0000000-0000-4000-8000-000000000003') $$, 'superadmin remove outra pessoa da equipe');
select pg_temp.login(:'admin');
select results_eq($$ select public.is_admin() $$, array[false], 'quem foi removido perde o acesso');

select * from finish();
rollback;
