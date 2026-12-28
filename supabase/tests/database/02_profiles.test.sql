-- Perfis: dados privados só da própria pessoa, idade mínima, nome de usuário e o que é compartilhado.
begin;
create extension if not exists pgtap;
select plan(17);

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

select results_eq($$ select count(*)::int from public.profiles $$, array[3], 'perfis públicos são visíveis para quem entrou');
select results_eq($$ select id from public.profiles_private $$, $$ values ('a0000000-0000-4000-8000-000000000001'::uuid) $$, 'dados privados: só os próprios');

update public.profiles_private set show_age = false where id = :'bruno';
select pg_temp.as_postgres();
select is((select show_age from public.profiles_private where id = :'bruno'), false, 'ninguém altera os dados privados de outra pessoa (sem erro, 0 linhas)');
update public.profiles set bio = 'x' where id = :'bruno';

select pg_temp.login(:'ana');
update public.profiles set name = 'Outro nome' where id = :'bruno';
select pg_temp.as_postgres();
select is((select name from public.profiles where id = :'bruno'), 'Bruno', 'ninguém altera o perfil público de outra pessoa');

-- get_shared_details mostra só o que a pessoa deixou.
select pg_temp.login(:'bruno');
select results_eq(
  $$ select age is not null, gender from public.get_shared_details('a0000000-0000-4000-8000-000000000001') $$,
  $$ values (true, null::text) $$,
  'Ana mostra a idade e esconde o gênero'
);
select pg_temp.login(:'ana');
select results_eq(
  $$ select age, gender from public.get_shared_details('a0000000-0000-4000-8000-000000000002') $$,
  $$ values (null::integer, 'homem'::text) $$,
  'Bruno esconde a idade e mostra o gênero'
);

-- Cadastro pela função save_profile.
select pg_temp.login(:'novo');
select throws_ok(
  $$ select public.save_profile('novo', 'Novo', 'Recife', 'quad', '{passeio}', 'iniciante', null,
       (current_date - interval '17 years')::date, null, false, false, '50030230') $$,
  'P0001', 'menor_de_idade', 'menor de 18 anos não completa o cadastro'
);
select throws_ok(
  $$ select public.save_profile('ana', 'Novo', 'Recife', 'quad', '{passeio}', 'iniciante', null,
       '2000-01-01', null, false, false, '50030230') $$,
  '23505', null, 'nome de usuário já em uso é recusado'
);
select throws_ok(
  $$ select public.save_profile('Com Espaço', 'Novo', 'Recife', 'quad', '{passeio}', 'iniciante', null,
       '2000-01-01', null, false, false, '50030230') $$,
  '23514', null, 'nome de usuário fora do formato é recusado'
);
select throws_ok(
  $$ select public.save_profile('novo_ok', 'Novo', 'Recife', 'quad', '{surf}', 'iniciante', null,
       '2000-01-01', null, false, false, '50030230') $$,
  '23514', null, 'modalidade fora da lista é recusada'
);
select lives_ok(
  $$ select public.save_profile('novo_ok', 'Novo', 'Recife', 'quad', '{passeio,street}', 'iniciante', 'Oi',
       '2000-01-01', 'nao_informar', false, false, '50030230', -8.0631234, -34.8712345) $$,
  'cadastro válido é salvo'
);
select results_eq($$ select username from public.profiles where id = auth.uid() $$, array['novo_ok'], 'o perfil fica com o id de quem está logado');
select results_eq(
  $$ select cep, home_latitude, home_longitude from public.profiles_private where id = auth.uid() $$,
  $$ values ('50030230'::text, -8.063::double precision, -34.871::double precision) $$,
  'o CEP é salvo e o ponto dele fica arredondado (uns 100 m)'
);
select throws_ok(
  $$ select public.save_profile('novo_ok', 'Novo', 'Recife', 'quad', '{passeio}', 'iniciante', null,
       '2000-01-01', null, false, false, null) $$,
  'P0001', 'cep_obrigatorio', 'sem CEP o perfil não é salvo'
);
select throws_ok(
  $$ select public.save_profile('novo_ok', 'Novo', 'Recife', 'quad', '{passeio}', 'iniciante', null,
       '2000-01-01', null, false, false, '5003-230') $$,
  '23514', null, 'CEP fora do formato (8 números) é recusado'
);
select pg_temp.login(:'ana');
select is_empty(
  $$ select cep from public.profiles_private where id = 'a0000000-0000-4000-8000-000000000004' $$,
  'ninguém lê o CEP de outra pessoa'
);

-- Sem passar pela idade, não há perfil.
select pg_temp.as_postgres();
insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000005', 'direto@teste.dev');
select pg_temp.login('a0000000-0000-4000-8000-000000000005');
select throws_ok(
  $$ insert into public.profiles (id, username, name, city, skates, modalities, level)
     values (auth.uid(), 'direto', 'Direto', 'Rio', 'quad', '{passeio}', 'iniciante') $$,
  '42501', null, 'perfil não pode ser criado sem os dados privados (checagem de idade)'
);

select * from finish();
rollback;
