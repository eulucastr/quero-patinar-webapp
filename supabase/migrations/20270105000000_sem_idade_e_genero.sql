-- Quero Patinar: idade e gênero nunca aparecem para outras pessoas (nem se a pessoa tiver escolhido mostrar).
-- Como aplicar: rode depois de 20270104000000_perfis_visiveis.sql, colando no SQL Editor (uma única vez).
-- As colunas show_age/show_gender continuam existindo (o app móvel antigo ainda as grava); só não saem do banco.

begin;

-- O perfil compartilha só o WhatsApp (se a pessoa escolheu mostrar, e só para quem está logado).
drop function public.get_profile_details(uuid);

create function public.get_profile_details(p_user_id uuid)
returns table (whatsapp text)
language sql stable security definer set search_path = '' as $$
  select case when p.show_whatsapp and auth.uid() is not null then p.whatsapp end
  from public.profiles_private p
  where p.id = p_user_id;
$$;

revoke all on function public.get_profile_details(uuid) from public, anon;
grant execute on function public.get_profile_details(uuid) to authenticated;

-- A função antiga que devolvia idade e gênero não é usada por nenhum app: ninguém mais a chama.
revoke all on function public.get_shared_details(uuid) from public, anon, authenticated;

commit;
