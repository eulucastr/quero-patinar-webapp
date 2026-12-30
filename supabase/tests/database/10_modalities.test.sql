-- Modalidades: lista no banco, editada só pela superadmin; arquivar não tira de quem já tem.
begin;
create extension if not exists pgtap;
select plan(23);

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
update public.admins set role = 'superadmin' where user_id = :'admin';
insert into public.admins (user_id) values (:'novo');

-- 1. Só superadmin edita (admin comum e pessoas, não).
select pg_temp.login(:'novo');
select throws_ok($$ select public.add_modality('Patins aquático') $$, 'P0001', 'apenas_superadmin', 'admin comum não adiciona');
select pg_temp.login(:'ana');
select throws_ok($$ select public.rename_modality('park', 'Parque') $$, 'P0001', 'apenas_superadmin', 'quem não administra não renomeia');
select throws_ok($$ insert into public.modalities (value, label, position) values ('x', 'X', 99) $$, '42501', null, 'ninguém grava direto na tabela');
select results_eq($$ select count(*)::int from public.modalities $$, array[11], 'todo mundo logado lê a lista (as 11 de antes)');

-- 2. Adicionar: o valor vem do nome, sem acentos; nome repetido (de qualquer jeito) é recusado.
select pg_temp.login(:'admin');
select results_eq($$ select public.add_modality('  Dança Jam ') $$, array['danca_jam'], 'adiciona com o valor tirado do nome');
select results_eq(
  $$ select label, position from public.modalities where value = 'danca_jam' $$,
  $$ values ('Dança Jam'::text, 12) $$, 'entra no fim da lista, com o nome sem espaços sobrando'
);
select throws_ok($$ select public.add_modality('dança jam') $$, 'P0001', 'modalidade_ja_existe', 'nome repetido é recusado');
select throws_ok($$ select public.add_modality('X') $$, 'P0001', 'nome_invalido', 'nome curto demais é recusado');
select throws_ok($$ select public.rename_modality('park', 'slalom') $$, 'P0001', 'modalidade_ja_existe', 'renomear para um nome que já existe é recusado');

-- 3. Renomear e reordenar.
select lives_ok($$ select public.rename_modality('danca_jam', 'Jam') $$, 'renomeia');
select results_eq($$ select value from public.modalities where label = 'Jam' $$, array['danca_jam'], 'o valor gravado não muda com o nome');
select public.move_modality('street', -1);
select results_eq(
  $$ select array_agg(value order by position) from (select * from public.modalities order by position limit 3) m $$,
  $v$ values (array['street', 'passeio', 'park']) $v$, 'subir troca com a de cima'
);
select lives_ok($$ select public.move_modality('street', -1) $$, 'na ponta, subir não faz nada');

-- 4. Usar nos perfis, lugares e eventos: só valores da lista.
select pg_temp.login(:'ana');
select lives_ok($$ update public.profiles set modalities = '{slalom, danca_jam}' where id = auth.uid() $$, 'a nova já pode ser escolhida');
select throws_ok($$ update public.profiles set modalities = '{inventada}' where id = auth.uid() $$, '23514', 'modalidade_invalida', 'valor fora da lista é recusado');
select throws_ok(
  $$ insert into public.spots (name, latitude, longitude, modalities) values ('Pista X', -22.9, -43.2, '{inventada}') $$,
  '23514', 'modalidade_invalida', 'vale para os lugares também'
);

-- 5. Arquivar: quem já tem continua (e pode salvar de novo), mas ninguém escolhe de novo.
select pg_temp.login(:'admin');
select lives_ok($$ select public.set_modality_archived('danca_jam', true) $$, 'arquiva');
select pg_temp.login(:'ana');
select lives_ok(
  $$ update public.profiles set modalities = '{slalom, danca_jam}', bio = 'Mesmo perfil.' where id = auth.uid() $$,
  'quem já tinha a arquivada salva o perfil sem erro'
);
select lives_ok(
  $$ select public.save_profile('ana', 'Ana', 'Rio de Janeiro', 'inline', '{danca_jam, street}', 'intermediario', null,
       '1995-05-10', 'mulher', true, false, '22250040', -22.95, -43.18) $$,
  'e também pela função de salvar o perfil (insert com on conflict)'
);
select pg_temp.login(:'bruno');
select throws_ok($$ update public.profiles set modalities = '{danca_jam}' where id = auth.uid() $$, '23514', 'modalidade_invalida', 'quem não tinha não escolhe uma arquivada');
select pg_temp.login(:'admin');
select lives_ok($$ select public.set_modality_archived('danca_jam', false) $$, 'restaura');
select pg_temp.login(:'bruno');
select lives_ok($$ update public.profiles set modalities = '{danca_jam}' where id = auth.uid() $$, 'restaurada, volta a ser escolhida');

-- 6. Sempre sobra pelo menos uma ativa.
select pg_temp.as_postgres();
update public.modalities set archived_at = now() where value <> 'passeio';
select pg_temp.login(:'admin');
select throws_ok($$ select public.set_modality_archived('passeio', true) $$, 'P0001', 'ultima_modalidade', 'a última ativa não pode ser arquivada');

select * from finish();
rollback;
