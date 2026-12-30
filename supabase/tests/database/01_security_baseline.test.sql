-- Base da segurança: toda tabela exposta tem RLS, e quem não entrou só lê o conteúdo público.
begin;
create extension if not exists pgtap;
select plan(6);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity $$,
  'todas as tabelas de public têm RLS ligada'
);

select is_empty(
  $$ select g.table_name, g.privilege_type from information_schema.role_table_grants g
     join information_schema.tables t on t.table_schema = g.table_schema and t.table_name = g.table_name
     where g.grantee = 'anon' and g.table_schema = 'public' and t.table_type = 'BASE TABLE'
       and not (g.privilege_type = 'SELECT' and g.table_name in (
         'spots', 'groups', 'group_members', 'events', 'event_attendees', 'profiles', 'spot_favorites', 'modalities',
         'spot_attributes', 'spot_attribute_options'
       )) $$,
  -- O Supabase dá acesso a anon em toda tabela nova: cada migration precisa revogar. Visitantes só leem o
  -- conteúdo público (lista acima); nada de escrever, nem ler dados privados, avisos ou a equipe.
  'anon só lê o conteúdo público, e não escreve em nada'
);

select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
       and p.proname not like '\_%' and has_function_privilege('anon', p.oid, 'execute')
       and p.proname in ('save_profile', 'get_shared_details', 'is_admin', 'set_review_status',
                         'add_modality', 'rename_modality', 'move_modality', 'set_modality_archived',
                         'get_profile_details', 'remove_profile_photo',
                         'add_spot_attribute', 'rename_spot_attribute', 'move_spot_attribute',
                         'remove_spot_attribute', 'add_spot_attribute_option', 'rename_spot_attribute_option',
                         'move_spot_attribute_option', 'remove_spot_attribute_option') $$,
  'anon não executa as funções do app'
);

select is_empty(
  $$ select table_name from information_schema.role_table_grants
     where grantee = 'authenticated' and table_schema = 'public' and table_name = 'admins' $$,
  'a tabela de admins não é acessível pelo app'
);

select ok(
  (select bool_and(prosecdef = false) from pg_proc where proname in ('save_profile', 'check_minimum_age', 'review_group_again')),
  'save_profile e os gatilhos de validação rodam com os direitos de quem chama'
);

select is(
  (select array_agg(id order by id) from storage.buckets where public),
  array['avatars', 'group-logos', 'spot-photos'],
  'os três buckets de imagens existem e são públicos para leitura'
);

select * from finish();
rollback;
