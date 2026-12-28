-- Quero Patinar: CEP obrigatório no perfil, usado para calcular distâncias quando a localização não é permitida.
-- Como aplicar: rode depois de 20261228000000_eventos.sql, colando no SQL Editor (uma única vez).
--
-- O CEP e o ponto aproximado dele ficam nos dados privados: só a própria pessoa lê.
-- A cidade pública do perfil vem do CEP (o app preenche; não dá para escrever à mão).

begin;

alter table public.profiles_private
  add column cep text check (cep ~ '^[0-9]{8}$'),
  -- Ponto aproximado do CEP (3 casas decimais, uns 100 m). Pode faltar se o serviço de mapas não achar.
  add column home_latitude double precision check (home_latitude between -90 and 90),
  add column home_longitude double precision check (home_longitude between -180 and 180),
  add constraint profiles_private_home_point check ((home_latitude is null) = (home_longitude is null));

-- Perfis antigos ficam sem CEP; o app pede para completar antes de continuar.

drop function public.save_profile(text, text, text, text, text[], text, text, date, text, boolean, boolean);

create function public.save_profile(
  p_username text,
  p_name text,
  p_city text,
  p_skates text,
  p_modalities text[],
  p_level text,
  p_bio text,
  p_birth_date date,
  p_gender text,
  p_show_age boolean,
  p_show_gender boolean,
  p_cep text,
  p_home_latitude double precision default null,
  p_home_longitude double precision default null
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_cep is null then
    raise exception 'cep_obrigatorio';
  end if;

  insert into public.profiles_private (id, birth_date, gender, show_age, show_gender, cep, home_latitude, home_longitude)
  values (
    auth.uid(), p_birth_date, p_gender, p_show_age, p_show_gender, p_cep,
    round(p_home_latitude::numeric, 3), round(p_home_longitude::numeric, 3)
  )
  on conflict (id) do update set
    birth_date = excluded.birth_date,
    gender = excluded.gender,
    show_age = excluded.show_age,
    show_gender = excluded.show_gender,
    cep = excluded.cep,
    home_latitude = excluded.home_latitude,
    home_longitude = excluded.home_longitude;

  insert into public.profiles (id, username, name, city, skates, modalities, level, bio)
  values (auth.uid(), p_username, p_name, p_city, p_skates, p_modalities, p_level, p_bio)
  on conflict (id) do update set
    username = excluded.username,
    name = excluded.name,
    city = excluded.city,
    skates = excluded.skates,
    modalities = excluded.modalities,
    level = excluded.level,
    bio = excluded.bio;
end;
$$;

revoke execute on function public.save_profile from public, anon;
grant execute on function public.save_profile to authenticated;

commit;
