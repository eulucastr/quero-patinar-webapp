-- Quero Patinar: perfis que as outras pessoas podem abrir — foto de perfil, WhatsApp opcional e favoritos
-- visíveis (para "3 pessoas favoritaram" e para os lugares de cada pessoa).
-- Como aplicar: rode depois de 20270103000000_modalidades.sql, colando no SQL Editor (uma única vez).

begin;

-- 1. Foto de perfil. Fica no bucket avatars, na pasta da própria pessoa (como os logos e as fotos de lugares).
alter table public.profiles
  add column avatar_path text check (char_length(avatar_path) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Ver as próprias fotos de perfil" on storage.objects
  for select to authenticated using (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Enviar fotos de perfil para a própria pasta" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Apagar as próprias fotos de perfil" on storage.objects
  for delete to authenticated using (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- A moderação pode tirar uma foto imprópria (como já faz com logos e fotos de lugares).
create policy "A administração vê fotos de perfil" on storage.objects
  for select to authenticated using (bucket_id = 'avatars' and (select public.is_admin()));
create policy "A administração apaga fotos de perfil" on storage.objects
  for delete to authenticated using (bucket_id = 'avatars' and (select public.is_admin()));

-- 2. WhatsApp. Fica nos dados privados (só a própria pessoa lê a tabela); as outras pessoas só recebem o número
-- pela função abaixo, e só se ela escolheu mostrar. Formato: 55 + DDD + número, só dígitos (como no wa.me).
alter table public.profiles_private
  add column whatsapp text check (whatsapp ~ '^55[1-9][1-9][0-9]{8,9}$'),
  add column show_whatsapp boolean not null default false;

-- Mostrar sem número não faz sentido: sem número, o interruptor fica desligado.
alter table public.profiles_private
  add constraint profiles_private_whatsapp_shown_needs_number check (not show_whatsapp or whatsapp is not null);

-- O que uma pessoa compartilha no perfil: idade e gênero (se ela quis mostrar) e o WhatsApp (se quis mostrar,
-- e só para quem está logado). Quem está logado é conferido aqui dentro: a função pode um dia ser aberta a
-- visitantes sem que o número vá junto.
create function public.get_profile_details(p_user_id uuid)
returns table (age integer, gender text, whatsapp text)
language sql stable security definer set search_path = '' as $$
  select
    case when p.show_age
      then extract(year from age((now() at time zone 'America/Sao_Paulo')::date, p.birth_date))::integer end,
    case when p.show_gender then p.gender end,
    case when p.show_whatsapp and auth.uid() is not null then p.whatsapp end
  from public.profiles_private p
  where p.id = p_user_id;
$$;

revoke all on function public.get_profile_details(uuid) from public, anon;
grant execute on function public.get_profile_details(uuid) to authenticated;

-- 3. Favoritos: agora qualquer pessoa logada vê quem favoritou cada lugar (e os lugares de cada pessoa).
-- Continuam valendo só para lugares que quem pergunta vê: os de um lugar recusado não aparecem.
drop policy "Cada pessoa vê os próprios favoritos" on public.spot_favorites;
create policy "Favoritos visíveis para quem está logado" on public.spot_favorites
  for select to authenticated using (exists (select 1 from public.spots s where s.id = spot_id));

commit;
