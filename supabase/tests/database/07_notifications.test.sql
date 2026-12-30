-- Avisos: recusa e edição pela moderação, eventos novos dos grupos e perto do CEP, e quem pode ver o quê.
begin;
create extension if not exists pgtap;
select plan(20);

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

create function pg_temp.remember(p_key text, p_value text) returns setof text language plpgsql as $fn$
begin
  perform set_config('test.' || p_key, p_value, false);
end;
$fn$;

-- Pontos do CEP: Ana em Botafogo; Bruno em Niterói, pedindo avisos até 10 km; a admin em São Paulo.
update public.profiles_private set cep = '22250040', home_latitude = -22.947, home_longitude = -43.182 where id = :'ana';
update public.profiles_private set cep = '24020005', home_latitude = -22.895, home_longitude = -43.124, notify_nearby_km = 10 where id = :'bruno';
update public.profiles_private set cep = '04094050', home_latitude = -23.587, home_longitude = -46.658, notify_nearby_km = 50 where id = :'admin';

-- O grupo da Ana, com o Bruno participando.
insert into public.groups (name, city, latitude, longitude, created_by) values ('Slalom da Ana', 'Rio', -22.93, -43.17, :'ana');
select pg_temp.remember('grupo', (select id::text from public.groups where name = 'Slalom da Ana'));
insert into public.group_members (group_id, user_id) values (current_setting('test.grupo')::uuid, :'bruno');

-- 1. Evento novo do grupo.
select pg_temp.login(:'ana');
insert into public.events (title, starts_at, city, latitude, longitude, modalities, group_id)
  values ('Treino da Ana', now() + interval '1 day', 'Rio', -22.93, -43.17, '{slalom}', current_setting('test.grupo')::uuid);
select pg_temp.as_postgres();
select pg_temp.remember('treino', (select id::text from public.events where title = 'Treino da Ana'));
select results_eq(
  $$ select user_id, type, group_name from public.notifications where subject_id = current_setting('test.treino')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid, 'group_event'::text, 'Slalom da Ana'::text) $$,
  'quem participa do grupo é avisado (uma vez só, mesmo estando perto); quem criou não'
);

-- Sem avisos de grupo, nada chega.
update public.profiles_private set notify_group_events = false where id = :'bruno';
select pg_temp.login(:'ana');
insert into public.events (title, starts_at, city, latitude, longitude, modalities, group_id)
  values ('Treino sem aviso', now() + interval '2 days', 'São Paulo', -23.5, -46.6, '{slalom}', current_setting('test.grupo')::uuid);
select pg_temp.as_postgres();
select is_empty(
  $$ select 1 from public.notifications n join public.events e on e.id = n.subject_id
     where e.title = 'Treino sem aviso' and n.user_id = 'a0000000-0000-4000-8000-000000000002' $$,
  'quem desligou os avisos de grupo não recebe'
);

-- 2. Eventos perto do CEP.
select pg_temp.login(:'ana');
insert into public.events (title, starts_at, city, latitude, longitude, modalities)
  values ('Rolê em Icaraí', now() + interval '1 day', 'Niterói', -22.905, -43.110, '{passeio}');
select pg_temp.as_postgres();
select results_eq(
  $$ select n.user_id from public.notifications n join public.events e on e.id = n.subject_id
     where e.title = 'Rolê em Icaraí' and n.type = 'nearby_event' $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid) $$,
  'quem pediu avisos perto recebe os eventos dentro do raio (e só essa pessoa)'
);
select ok(
  (select distance_km between 1 and 3 from public.notifications n join public.events e on e.id = n.subject_id
   where e.title = 'Rolê em Icaraí'),
  'o aviso guarda a distância até o CEP'
);

-- 3. Quem pode ver e mexer nos avisos.
select pg_temp.login(:'ana');
select is_empty($$ select 1 from public.notifications where user_id <> auth.uid() $$, 'cada pessoa só vê os próprios avisos');
select throws_ok(
  $$ insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name)
     values (auth.uid(), 'edited', 'spot', gen_random_uuid(), 'Falso') $$,
  '42501', null, 'o app não cria avisos (só o banco)'
);
select pg_temp.login(:'bruno');
select lives_ok($$ update public.notifications set read_at = now() $$, 'marca os próprios avisos como lidos');
select throws_ok(
  $$ update public.notifications set subject_name = 'Outro' $$,
  '42501', null, 'não muda o texto do aviso'
);

-- 4. Recusa: avisa quem criou; os avisos de outras pessoas sobre o evento somem.
select pg_temp.login(:'admin');
select public.set_review_status('event', (select id from public.events where title = 'Rolê em Icaraí'), 'rejected');
select pg_temp.as_postgres();
select results_eq(
  $$ select n.user_id, n.type from public.notifications n join public.events e on e.id = n.subject_id where e.title = 'Rolê em Icaraí' $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'rejected'::text) $$,
  'evento recusado: quem criou é avisado e os avisos de evento novo saem'
);
select pg_temp.login(:'admin');
select public.set_review_status('event', (select id from public.events where title = 'Rolê em Icaraí'), 'pending');
select pg_temp.as_postgres();
select is_empty(
  $$ select 1 from public.notifications n join public.events e on e.id = n.subject_id where e.title = 'Rolê em Icaraí' $$,
  'desfazer a recusa tira o aviso ainda não lido'
);

-- 5. Edição pela moderação.
select pg_temp.login(:'admin');
update public.groups set description = 'Editado' where id = current_setting('test.grupo')::uuid;
update public.groups set description = 'Editado de novo' where id = current_setting('test.grupo')::uuid;
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from public.notifications where subject_id = current_setting('test.grupo')::uuid and type = 'edited' $$,
  array[1], 'edições seguidas da moderação viram um aviso só'
);
select pg_temp.login(:'admin');
select public.set_review_status('group', current_setting('test.grupo')::uuid, 'approved');
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from public.notifications where subject_id = current_setting('test.grupo')::uuid $$,
  array[1], 'aprovar não gera aviso'
);
select pg_temp.login(:'ana');
update public.groups set description = 'A própria Ana' where id = current_setting('test.grupo')::uuid;
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from public.notifications where subject_id = current_setting('test.grupo')::uuid $$,
  array[1], 'quem criou editando o próprio grupo não recebe aviso'
);

insert into public.spots (name, latitude, longitude, modalities, created_by) values ('Pista da Ana', -22.9, -43.2, '{street}', :'ana');
select pg_temp.login(:'bruno');
update public.spots set name = 'Invadida' where name = 'Pista da Ana';
select pg_temp.as_postgres();
select results_eq($$ select count(*)::int from public.spots where name = 'Pista da Ana' $$, array[1], 'só a moderação edita lugares');
select pg_temp.login(:'admin');
select lives_ok($$ update public.spots set name = 'Pista da Ana (centro)' where name = 'Pista da Ana' $$, 'a moderação edita lugares');
select pg_temp.as_postgres();
select results_eq(
  $$ select user_id, subject_kind, subject_name from public.notifications where type = 'edited' and subject_kind = 'spot' $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'spot'::text, 'Pista da Ana (centro)'::text) $$,
  'quem criou o lugar é avisado da edição, com o nome novo'
);
select pg_temp.login(:'admin');
select results_eq(
  $$ select count(*)::int from public.notifications where subject_kind = 'spot' $$,
  array[0], 'a moderação não recebe aviso do que ela mesma edita'
);

-- 6. Apagar algo apaga os avisos sobre ele.
select pg_temp.as_postgres();
delete from public.groups where id = current_setting('test.grupo')::uuid;
select is_empty($$ select 1 from public.notifications where subject_id = current_setting('test.grupo')::uuid $$, 'grupo apagado leva os avisos junto');

-- 7. Apagado pela moderação: quem criou é avisado; quem apaga o que é seu não recebe aviso.
select pg_temp.login(:'admin');
delete from public.spots where name = 'Pista da Ana (centro)';
select pg_temp.as_postgres();
select results_eq(
  $$ select user_id, type, subject_kind, subject_name from public.notifications where type = 'deleted' $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'deleted'::text, 'spot'::text, 'Pista da Ana (centro)'::text) $$,
  'lugar apagado pela moderação: quem criou recebe um aviso com o nome'
);
select pg_temp.login(:'ana');
delete from public.events where title = 'Treino da Ana';
select pg_temp.as_postgres();
select results_eq(
  $$ select count(*)::int from public.notifications where type = 'deleted' $$,
  array[1], 'apagar o que é seu não gera aviso'
);

select * from finish();
rollback;
