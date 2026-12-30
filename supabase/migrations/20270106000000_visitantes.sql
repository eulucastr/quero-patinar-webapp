-- Quero Patinar: o app aberto para quem não entrou (visitantes), só para ver. Lugares, grupos, eventos, perfis e
-- quem participa de cada coisa ficam visíveis; nada pode ser criado, alterado ou apagado sem entrar.
-- Como aplicar: rode depois de 20270105000000_sem_idade_e_genero.sql, colando no SQL Editor (uma única vez).
--
-- Continuam fechados para visitantes: dados privados (nascimento, CEP, ponto de casa, WhatsApp), avisos,
-- configurações de avisos e a equipe da moderação. O WhatsApp só sai pela função get_profile_details, que
-- visitantes não chamam (e que também confere quem está logado).

begin;

grant select on
  public.spots, public.groups, public.group_members, public.events, public.event_attendees,
  public.profiles, public.spot_favorites, public.modalities
to anon;

-- O que foi recusado pela moderação não aparece (para quem está logado, só quem criou e a moderação veem).
create policy "Visitantes veem lugares, menos os recusados" on public.spots
  for select to anon using (status <> 'rejected');
create policy "Visitantes veem grupos, menos os recusados" on public.groups
  for select to anon using (status <> 'rejected');
create policy "Visitantes veem eventos, menos os recusados" on public.events
  for select to anon using (status <> 'rejected');

-- Quem participa, quem vai e quem favoritou: como para quem está logado.
create policy "Visitantes veem os participantes" on public.group_members
  for select to anon using (true);
create policy "Visitantes veem quem vai" on public.event_attendees
  for select to anon using (true);
create policy "Visitantes veem quem favoritou" on public.spot_favorites
  for select to anon using (exists (select 1 from public.spots s where s.id = spot_id));

-- Perfis: só a parte pública (nome, @usuário, foto, cidade, nível, patins, modalidades, bio).
create policy "Visitantes veem os perfis" on public.profiles
  for select to anon using (true);

create policy "Visitantes veem as modalidades" on public.modalities
  for select to anon using (true);

commit;
