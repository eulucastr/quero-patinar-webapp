-- Arquivos: cada pessoa envia e apaga só na própria pasta.
begin;
create extension if not exists pgtap;
select plan(6);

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
  $$ insert into storage.objects (bucket_id, name, owner) values ('group-logos', 'a0000000-0000-4000-8000-000000000001/logo.webp', auth.uid()) $$,
  'envia para a própria pasta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('group-logos', 'a0000000-0000-4000-8000-000000000002/logo.webp') $$,
  '42501', null, 'não envia para a pasta de outra pessoa'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('spot-photos', 'foto.webp') $$,
  '42501', null, 'não envia fora de uma pasta'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('spot-photos', 'a0000000-0000-4000-8000-000000000001/lugar.webp') $$,
  'envia foto de lugar para a própria pasta'
);

select pg_temp.login(:'bruno');
delete from storage.objects where name like 'a0000000-0000-4000-8000-000000000001/%';
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from storage.objects where name like 'a0000000-0000-4000-8000-000000000001/%' $$,
  array[2], 'ninguém apaga arquivos de outra pessoa'
);
select results_eq(
  $$ select file_size_limit, allowed_mime_types from storage.buckets where id = 'spot-photos' $$,
  $$ values (2097152::bigint, array['image/jpeg', 'image/png', 'image/webp']) $$,
  'fotos: até 2 MB, só JPEG, PNG ou WebP'
);

select * from finish();
rollback;
