-- Grupos: quem cria administra, participação por conta própria e moderação.
begin;
create extension if not exists pgtap;
select plan(19);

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

-- Guarda um valor para usar dentro das consultas testadas (current_setting('test.chave')).
create function pg_temp.remember(p_key text, p_value text) returns setof text language plpgsql as $fn$
begin
  perform set_config('test.' || p_key, p_value, false);
end;
$fn$;

select pg_temp.login(:'ana');
select throws_ok(
  $$ insert into public.groups (name, city) values ('Sem Local', 'Rio') $$,
  '42501', null, 'grupo novo precisa de local no mapa'
);
select throws_ok(
  $$ insert into public.groups (name, city, latitude, longitude, created_by)
     values ('Falso', 'Rio', -22.9, -43.2, 'a0000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'não dá para criar grupo em nome de outra pessoa'
);
select throws_ok(
  $$ insert into public.groups (name, city, latitude, longitude, status) values ('Já Aprovado', 'Rio', -22.9, -43.2, 'approved') $$,
  '42501', null, 'o app não escolhe o status do grupo'
);

select pg_temp.login(:'ana');
select lives_ok(
  format($$ insert into public.groups (name, city, latitude, longitude) values ('Rolê da Ana', 'Rio', -22.9, -43.2) $$),
  'qualquer pessoa cria um grupo com local'
);
select pg_temp.as_postgres();
select pg_temp.remember('grupo', (select id::text from public.groups where name = 'Rolê da Ana'));

select results_eq(
  $$ select created_by, status from public.groups where id = current_setting('test.grupo')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'pending'::text) $$,
  'grupo nasce pendente e com quem criou'
);
select results_eq(
  $$ select user_id from public.group_members where group_id = current_setting('test.grupo')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid) $$,
  'quem cria já participa do grupo'
);

select pg_temp.login(:'ana');
select throws_ok(
  $$ insert into public.groups (name, city, latitude, longitude) values ('ROLÊ DA ANA ', ' rio', -22.9, -43.2) $$,
  '23505', null, 'nome repetido na mesma cidade é recusado, sem diferenciar maiúsculas e espaços'
);

-- Participação.
select pg_temp.login(:'bruno');
select lives_ok($$ insert into public.group_members (group_id) values (current_setting('test.grupo')::uuid) $$, 'outra pessoa entra no grupo');
select throws_ok(
  $$ insert into public.group_members (group_id, user_id) values (current_setting('test.grupo')::uuid, 'a0000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'não dá para colocar outra pessoa no grupo'
);
update public.groups set name = 'Invadido' where id = current_setting('test.grupo')::uuid;
delete from public.groups where id = current_setting('test.grupo')::uuid;
select results_eq($$ select name from public.groups where id = current_setting('test.grupo')::uuid $$, array['Rolê da Ana'], 'só quem criou edita ou apaga o grupo');
select lives_ok(
  $$ delete from public.group_members where group_id = current_setting('test.grupo')::uuid and user_id = auth.uid() $$,
  'quem participa sai quando quiser'
);

select pg_temp.login(:'ana');
delete from public.group_members where group_id = current_setting('test.grupo')::uuid and user_id = :'ana';
select results_eq(
  $$ select count(*)::int from public.group_members where group_id = current_setting('test.grupo')::uuid and user_id = auth.uid() $$,
  array[1], 'quem criou não sai do próprio grupo'
);

-- Moderação.
select pg_temp.login(:'admin');
select lives_ok($$ select public.set_review_status('group', current_setting('test.grupo')::uuid, 'approved') $$, 'admin aprova');
select pg_temp.login(:'ana');
update public.groups set description = 'Novo texto' where id = current_setting('test.grupo')::uuid;
select results_eq($$ select status from public.groups where id = current_setting('test.grupo')::uuid $$, array['pending'], 'editar um grupo aprovado devolve para a fila');

select pg_temp.login(:'admin');
select public.set_review_status('group', current_setting('test.grupo')::uuid, 'rejected');
select pg_temp.login(:'bruno');
select is_empty($$ select 1 from public.groups where id = current_setting('test.grupo')::uuid $$, 'grupo recusado some para as outras pessoas');
select throws_ok(
  $$ insert into public.group_members (group_id) values (current_setting('test.grupo')::uuid) $$,
  '42501', null, 'ninguém entra num grupo recusado'
);
select pg_temp.login(:'ana');
select results_eq($$ select status from public.groups where id = current_setting('test.grupo')::uuid $$, array['rejected'], 'quem criou ainda vê o grupo recusado');

-- Admin: o que cria já nasce aprovado, e editar não devolve para a fila.
select pg_temp.login(:'admin');
insert into public.groups (name, city, latitude, longitude) values ('Grupo Oficial', 'São Paulo', -23.5, -46.6);
select results_eq($$ select status from public.groups where name = 'Grupo Oficial' $$, array['approved'], 'grupo do admin nasce aprovado');
update public.groups set description = 'Editado' where name = 'Grupo Oficial';
select results_eq($$ select status from public.groups where name = 'Grupo Oficial' $$, array['approved'], 'edição do admin não volta para a fila');

select * from finish();
rollback;
