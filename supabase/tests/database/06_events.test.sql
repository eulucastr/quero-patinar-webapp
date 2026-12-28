-- Eventos: qualquer pessoa cria; só quem administra o grupo liga o evento a ele; "Eu vou"; moderação.
begin;
create extension if not exists pgtap;
select plan(24);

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

-- Um grupo para cada: Ana administra o "Slalom da Ana"; Bruno, o "Rolê de Niterói".
insert into public.groups (name, city, latitude, longitude, created_by) values
  ('Slalom da Ana', 'Rio', -22.93, -43.17, :'ana'),
  ('Rolê de Niterói', 'Niterói', -22.90, -43.10, :'bruno');
select pg_temp.remember('grupo_ana', (select id::text from public.groups where name = 'Slalom da Ana'));
select pg_temp.remember('grupo_bruno', (select id::text from public.groups where name = 'Rolê de Niterói'));

-- Criar.
select pg_temp.logout();
select throws_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities)
     values ('Anônimo', now() + interval '1 day', 'Rio', -22.9, -43.2, '{passeio}') $$,
  '42501', null, 'sem login não cria evento'
);

select pg_temp.login(:'bruno');
select lives_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities)
     values ('Rolê do Bruno', now() + interval '1 day', 'Niterói', -22.9, -43.1, '{passeio}') $$,
  'qualquer pessoa cria um evento sem grupo'
);
select pg_temp.as_postgres();
select pg_temp.remember('evento', (select id::text from public.events where title = 'Rolê do Bruno'));
select results_eq(
  $$ select created_by, status, ends_at - starts_at from public.events where id = current_setting('test.evento')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid, 'pending'::text, interval '3 hours') $$,
  'evento nasce pendente, com quem criou, e dura 3 horas quando não tem término'
);
select results_eq(
  $$ select user_id from public.event_attendees where event_id = current_setting('test.evento')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid) $$,
  'quem cria já vai ao evento'
);

select pg_temp.login(:'bruno');
select lives_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities, group_id)
     values ('Treino do grupo', now() + interval '2 days', 'Niterói', -22.9, -43.1, '{passeio}', current_setting('test.grupo_bruno')::uuid) $$,
  'quem administra o grupo liga o evento a ele'
);
select throws_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities, group_id)
     values ('Carona', now() + interval '2 days', 'Rio', -22.9, -43.2, '{slalom}', current_setting('test.grupo_ana')::uuid) $$,
  '42501', null, 'não dá para ligar o evento ao grupo de outra pessoa'
);
select throws_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities)
     values ('Ontem', now() - interval '1 day', 'Rio', -22.9, -43.2, '{passeio}') $$,
  '42501', null, 'evento novo precisa ser no futuro'
);
select throws_ok(
  $$ insert into public.events (title, starts_at, ends_at, city, latitude, longitude, modalities)
     values ('Ao contrário', now() + interval '1 day', now() + interval '20 hours', 'Rio', -22.9, -43.2, '{passeio}') $$,
  '23514', null, 'término antes do início é recusado'
);
select throws_ok(
  $$ insert into public.events (title, starts_at, city, latitude, longitude, modalities, status)
     values ('Já Aprovado', now() + interval '1 day', 'Rio', -22.9, -43.2, '{passeio}', 'approved') $$,
  '42501', null, 'o app não escolhe o status do evento'
);

-- Editar.
select throws_ok(
  $$ update public.events set group_id = current_setting('test.grupo_ana')::uuid where id = current_setting('test.evento')::uuid $$,
  '42501', null, 'editando, também não dá para ligar ao grupo de outra pessoa'
);
select pg_temp.login(:'ana');
update public.events set title = 'Invadido' where id = current_setting('test.evento')::uuid;
select results_eq(
  $$ select title from public.events where id = current_setting('test.evento')::uuid $$,
  array['Rolê do Bruno'], 'só quem criou edita o evento'
);

-- "Eu vou".
select lives_ok($$ insert into public.event_attendees (event_id) values (current_setting('test.evento')::uuid) $$, 'outra pessoa confirma presença');
select throws_ok(
  $$ insert into public.event_attendees (event_id, user_id) values (current_setting('test.evento')::uuid, 'a0000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'não dá para confirmar a presença de outra pessoa'
);
delete from public.event_attendees where event_id = current_setting('test.evento')::uuid;
select results_eq(
  $$ select user_id from public.event_attendees where event_id = current_setting('test.evento')::uuid $$,
  $$ values ('a0000000-0000-4000-8000-000000000002'::uuid) $$,
  'cada pessoa desiste só da própria presença'
);

-- Moderação.
select pg_temp.login(:'admin');
select lives_ok($$ select public.set_review_status('event', current_setting('test.evento')::uuid, 'approved') $$, 'admin aprova evento');
select pg_temp.login(:'bruno');
update public.events set description = 'Levem lanterna' where id = current_setting('test.evento')::uuid;
select results_eq($$ select status from public.events where id = current_setting('test.evento')::uuid $$, array['pending'], 'editar um evento aprovado devolve para a fila');

select pg_temp.login(:'admin');
select public.set_review_status('event', current_setting('test.evento')::uuid, 'rejected');
select pg_temp.login(:'ana');
select is_empty($$ select 1 from public.events where id = current_setting('test.evento')::uuid $$, 'evento recusado some para as outras pessoas');
select throws_ok(
  $$ insert into public.event_attendees (event_id) values (current_setting('test.evento')::uuid) $$,
  '42501', null, 'ninguém confirma presença num evento recusado'
);
select pg_temp.login(:'bruno');
select results_eq($$ select status from public.events where id = current_setting('test.evento')::uuid $$, array['rejected'], 'quem criou ainda vê o evento recusado');

-- Evento que já acabou não recebe presença.
select pg_temp.as_postgres();
insert into public.events (title, starts_at, ends_at, city, latitude, longitude, modalities, status, created_by)
  values ('Já foi', now() - interval '5 hours', now() - interval '2 hours', 'Rio', -22.9, -43.2, '{passeio}', 'approved', :'bruno');
select pg_temp.login(:'ana');
select throws_ok(
  $$ insert into public.event_attendees (event_id) select id from public.events where title = 'Já foi' $$,
  '42501', null, 'não dá para ir a um evento que já acabou'
);

-- Admin: nasce aprovado.
select pg_temp.login(:'admin');
insert into public.events (title, starts_at, city, latitude, longitude, modalities)
  values ('Aula oficial', now() + interval '3 days', 'São Paulo', -23.5, -46.6, '{passeio}');
select results_eq($$ select status from public.events where title = 'Aula oficial' $$, array['approved'], 'evento do admin nasce aprovado');

-- Grupo apagado: o evento continua, sem grupo.
select pg_temp.as_postgres();
delete from public.groups where id = current_setting('test.grupo_bruno')::uuid;
select results_eq(
  $$ select group_id from public.events where title = 'Treino do grupo' $$,
  $$ values (null::uuid) $$,
  'apagar o grupo não apaga o evento'
);

-- Apagar.
select pg_temp.login(:'ana');
delete from public.events where title = 'Treino do grupo';
select pg_temp.login(:'bruno');
select results_eq($$ select count(*)::int from public.events where title = 'Treino do grupo' $$, array[1], 'só quem criou apaga o evento');
delete from public.events where title = 'Treino do grupo';
select is_empty($$ select 1 from public.events where title = 'Treino do grupo' $$, 'quem criou apaga o evento');

select * from finish();
rollback;
