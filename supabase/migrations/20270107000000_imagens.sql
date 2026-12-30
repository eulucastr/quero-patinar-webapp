-- Quero Patinar: imagens quadradas, recortadas por quem envia, com miniatura. E a moderação:
--   - fotos de lugares e logos de grupos: pode tirar, pôr, trocar e recortar (já editava lugares e grupos);
--   - fotos de perfil: só pode tirar, e a pessoa recebe um aviso.
-- Como aplicar: rode depois de 20270106000000_visitantes.sql, colando no SQL Editor (uma única vez).
--
-- Cada imagem são dois arquivos no bucket: o inteiro (ex.: <pasta>/123.webp) e a miniatura (<pasta>/123.thumb.webp).
-- O banco guarda só o caminho do inteiro; o da miniatura sai dele.

begin;

-- 1. Aviso novo: "A moderação removeu sua foto de perfil."
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('rejected', 'edited', 'deleted', 'group_event', 'nearby_event', 'photo_removed'));
alter table public.notifications drop constraint notifications_subject_kind_check;
alter table public.notifications add constraint notifications_subject_kind_check
  check (subject_kind in ('spot', 'group', 'event', 'profile'));

-- 2. A moderação tira a foto de perfil de alguém. Devolve o caminho da foto, para o app apagar os arquivos
-- (a moderação já pode apagar fotos de perfil no Storage). Quem teve a foto tirada recebe um aviso.
create function public.remove_profile_photo(p_user_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_path text;
  v_name text;
begin
  if not public.is_admin() then
    raise exception 'apenas_admin';
  end if;
  select avatar_path, name into v_path, v_name from public.profiles where id = p_user_id;
  if not found then
    raise exception 'perfil_nao_encontrado';
  end if;
  if v_path is null then
    return null;
  end if;
  update public.profiles set avatar_path = null where id = p_user_id;
  if p_user_id <> auth.uid() then
    insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name)
    values (p_user_id, 'photo_removed', 'profile', p_user_id, v_name);
  end if;
  return v_path;
end;
$$;

revoke all on function public.remove_profile_photo(uuid) from public, anon;
grant execute on function public.remove_profile_photo(uuid) to authenticated;

-- 3. Quando a moderação põe ou troca a foto de um lugar ou o logo de um grupo, o arquivo vai para a pasta de
-- quem criou: assim a própria pessoa consegue trocar ou apagar depois (senão sobraria um arquivo que ninguém apaga).
create policy "A administração envia fotos de lugares para qualquer pasta" on storage.objects
  for insert to authenticated with check (bucket_id = 'spot-photos' and (select public.is_admin()));
create policy "A administração envia logos para qualquer pasta" on storage.objects
  for insert to authenticated with check (bucket_id = 'group-logos' and (select public.is_admin()));

commit;
