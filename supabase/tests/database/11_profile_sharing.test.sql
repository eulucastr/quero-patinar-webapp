-- Perfis visíveis: foto, WhatsApp só se a pessoa quiser (e só para quem está logado).
begin;
create extension if not exists pgtap;
select plan(10);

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

-- 1. WhatsApp: a Ana guarda o número e escolhe mostrar; o Bruno não mostra.
select pg_temp.login(:'ana');
select lives_ok(
  $$ update public.profiles_private set whatsapp = '5521987654321', show_whatsapp = true where id = auth.uid() $$,
  'guarda o próprio WhatsApp e escolhe mostrar'
);
select throws_ok(
  $$ update public.profiles_private set whatsapp = '21987654321' where id = auth.uid() $$,
  '23514', null, 'número fora do formato (55 + DDD + número) é recusado'
);
select pg_temp.login(:'bruno');
select throws_ok(
  $$ update public.profiles_private set show_whatsapp = true where id = auth.uid() $$,
  '23514', null, 'mostrar sem ter número é recusado'
);
update public.profiles_private set whatsapp = '5511912345678' where id = :'bruno';

-- 2. O que as outras pessoas veem.
select is_empty(
  $$ select 1 from public.profiles_private where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'a tabela privada da Ana continua fechada para os outros'
);
select results_eq(
  $$ select whatsapp from public.get_profile_details('a0000000-0000-4000-8000-000000000001') $$,
  array['5521987654321'], 'quem está logado recebe o WhatsApp que a pessoa escolheu mostrar'
);
select pg_temp.login(:'ana');
select results_eq(
  $$ select whatsapp from public.get_profile_details('a0000000-0000-4000-8000-000000000002') $$,
  array[null::text], 'quem não escolheu mostrar não tem o número revelado'
);
select pg_temp.logout();
select throws_ok(
  $$ select * from public.get_profile_details('a0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'quem não entrou não chama a função'
);

-- 3. Foto de perfil: cada um na própria pasta, e o caminho fica no perfil.
select pg_temp.login(:'ana');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-4000-8000-000000000001/eu.webp') $$,
  'envia a própria foto para a própria pasta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-4000-8000-000000000002/eu.webp') $$,
  '42501', null, 'não envia foto para a pasta de outra pessoa'
);
select lives_ok(
  $$ update public.profiles set avatar_path = 'a0000000-0000-4000-8000-000000000001/eu.webp' where id = auth.uid() $$,
  'guarda o caminho da foto no próprio perfil'
);

select * from finish();
rollback;
