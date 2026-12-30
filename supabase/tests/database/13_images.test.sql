-- Imagens: a moderação tira a foto de perfil (e avisa), e põe fotos e logos na pasta de quem criou.
begin;
create extension if not exists pgtap;
select plan(9);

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

update public.profiles set avatar_path = 'a0000000-0000-4000-8000-000000000001/eu.webp' where id = :'ana';

-- 1. Só a moderação tira a foto de perfil de alguém.
select pg_temp.login(:'bruno');
select throws_ok(
  $$ select public.remove_profile_photo('a0000000-0000-4000-8000-000000000001') $$,
  'P0001', 'apenas_admin', 'quem não modera não tira a foto dos outros'
);
select pg_temp.login(:'admin');
select results_eq(
  $$ select public.remove_profile_photo('a0000000-0000-4000-8000-000000000001') $$,
  array['a0000000-0000-4000-8000-000000000001/eu.webp'], 'a moderação tira e recebe o caminho (para apagar os arquivos)'
);
select results_eq(
  $$ select avatar_path from public.profiles where id = 'a0000000-0000-4000-8000-000000000001' $$,
  array[null::text], 'o perfil fica sem foto'
);
select results_eq(
  $$ select public.remove_profile_photo('a0000000-0000-4000-8000-000000000001') $$,
  array[null::text], 'sem foto, não há o que tirar'
);

-- 2. A pessoa recebe um aviso (um só).
select pg_temp.login(:'ana');
select results_eq(
  $$ select type, subject_kind, subject_name from public.notifications $$,
  $$ values ('photo_removed'::text, 'profile'::text, 'Ana'::text) $$,
  'quem teve a foto tirada recebe o aviso'
);

-- 3. A moderação põe foto de lugar e logo na pasta de quem criou; os outros, só na própria pasta.
select pg_temp.login(:'admin');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('spot-photos', 'a0000000-0000-4000-8000-000000000001/x.webp') $$,
  'a moderação envia foto de lugar para a pasta de quem criou'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('group-logos', 'a0000000-0000-4000-8000-000000000001/x.webp') $$,
  'e logo de grupo também'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-4000-8000-000000000001/x.webp') $$,
  '42501', null, 'mas foto de perfil não: a moderação só tira'
);
select pg_temp.login(:'bruno');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('spot-photos', 'a0000000-0000-4000-8000-000000000001/y.webp') $$,
  '42501', null, 'quem não modera continua só na própria pasta'
);

select * from finish();
rollback;
