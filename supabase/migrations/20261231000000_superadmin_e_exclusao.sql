-- Quero Patinar: a moderação apaga picos, grupos e eventos; superadmin gerencia a equipe pelo app.
-- Como aplicar: rode depois de 20261230000000_avisos.sql, colando no SQL Editor (uma única vez).
--
-- Papéis: 'admin' modera (aprova, recusa, edita, apaga). 'superadmin' também adiciona pessoas à equipe
-- pelo e-mail, remove, promove a superadmin e volta para admin. Ninguém mexe no próprio papel (assim a
-- equipe nunca fica sem superadmin por engano). A tabela continua fechada para o app: tudo passa pelas
-- funções abaixo, que conferem quem está pedindo.

begin;

-- 1. Papéis.
alter table public.admins
  add column role text not null default 'admin' check (role in ('admin', 'superadmin')),
  add column added_by uuid references auth.users (id) on delete set null;

-- Quem já administrava há mais tempo vira o primeiro superadmin (se ainda não houver nenhum).
update public.admins set role = 'superadmin'
where user_id = (select user_id from public.admins order by created_at, user_id limit 1)
  and not exists (select 1 from public.admins where role = 'superadmin');

create function public.is_superadmin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'superadmin');
$$;

-- Papel de quem está logado: 'superadmin', 'admin' ou null.
create function public.my_admin_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.admins where user_id = auth.uid();
$$;

-- Equipe, com e-mail (só superadmin vê).
create function public.list_admins()
returns table (user_id uuid, email text, name text, username text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  return query
    select a.user_id, u.email::text, p.name, p.username, a.role, a.created_at
    from public.admins a
    join auth.users u on u.id = a.user_id
    left join public.profiles p on p.id = a.user_id
    order by a.role desc, a.created_at;
end;
$$;

-- Adiciona como admin a conta com esse e-mail (a pessoa precisa já ter se cadastrado).
create function public.add_admin_by_email(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'email_nao_encontrado';
  end if;
  if exists (select 1 from public.admins where user_id = v_user) then
    raise exception 'ja_e_admin';
  end if;
  insert into public.admins (user_id, role, added_by) values (v_user, 'admin', auth.uid());
  return v_user;
end;
$$;

-- Promove a superadmin ou volta para admin.
create function public.set_admin_role(p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'nao_pode_mudar_a_si_mesmo';
  end if;
  if p_role not in ('admin', 'superadmin') then
    raise exception 'papel_invalido';
  end if;
  update public.admins set role = p_role where user_id = p_user_id;
  if not found then
    raise exception 'nao_e_admin';
  end if;
end;
$$;

create function public.remove_admin(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_superadmin() then
    raise exception 'apenas_superadmin';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'nao_pode_mudar_a_si_mesmo';
  end if;
  delete from public.admins where user_id = p_user_id;
  if not found then
    raise exception 'nao_e_admin';
  end if;
end;
$$;

revoke execute on function public.is_superadmin, public.my_admin_role, public.list_admins,
  public.add_admin_by_email, public.set_admin_role, public.remove_admin from public, anon;
grant execute on function public.is_superadmin, public.my_admin_role, public.list_admins,
  public.add_admin_by_email, public.set_admin_role, public.remove_admin to authenticated;

-- 2. A moderação apaga picos, grupos e eventos de qualquer pessoa.
grant delete on public.spots to authenticated;

create policy "A administração apaga os picos" on public.spots
  for delete to authenticated using ((select public.is_admin()));
create policy "A administração apaga os grupos" on public.groups
  for delete to authenticated using ((select public.is_admin()));
create policy "A administração apaga os eventos" on public.events
  for delete to authenticated using ((select public.is_admin()));

-- E as imagens deles (que ficam na pasta de quem criou). Apagar pela API também exige poder ver o arquivo.
create policy "A administração vê logos" on storage.objects
  for select to authenticated using (bucket_id = 'group-logos' and (select public.is_admin()));
create policy "A administração vê fotos de picos" on storage.objects
  for select to authenticated using (bucket_id = 'spot-photos' and (select public.is_admin()));
create policy "A administração apaga logos" on storage.objects
  for delete to authenticated using (bucket_id = 'group-logos' and (select public.is_admin()));
create policy "A administração apaga fotos de picos" on storage.objects
  for delete to authenticated using (bucket_id = 'spot-photos' and (select public.is_admin()));

commit;
