-- Quero Patinar: os "picos" passam a se chamar "lugares", e cada pessoa pode favoritar lugares.
-- Como aplicar: rode depois de 20270101000000_aviso_de_exclusao.sql, colando no SQL Editor (uma única vez).
-- A tabela continua sendo public.spots (e o bucket, spot-photos): só o nome que aparece para as pessoas mudou.

begin;

-- 1. Nomes das regras: só o texto muda, o que cada uma faz continua igual.
alter policy "Picos visíveis, menos os recusados" on public.spots
  rename to "Lugares visíveis, menos os recusados";
alter policy "Qualquer pessoa cria um pico" on public.spots
  rename to "Qualquer pessoa cria um lugar";
alter policy "A administração edita os picos" on public.spots
  rename to "A administração edita os lugares";
alter policy "A administração apaga os picos" on public.spots
  rename to "A administração apaga os lugares";
-- As regras das fotos (em storage.objects) ficam com o nome antigo ("…fotos de picos"): no Supabase, a tabela
-- storage.objects não é do usuário do SQL Editor, e renomear uma regra exige ser dono dela (erro 42501, "must be
-- owner of table objects"). Criar regras ali funciona; renomear, não. O que elas fazem continua igual.

-- 2. Favoritos. São de cada pessoa: ninguém vê os favoritos dos outros.
create table public.spot_favorites (
  spot_id uuid not null references public.spots (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (spot_id, user_id)
);

create index spot_favorites_user_idx on public.spot_favorites (user_id);

alter table public.spot_favorites enable row level security;
revoke all on public.spot_favorites from anon, authenticated;
grant select, delete on public.spot_favorites to authenticated;
-- user_id fica de fora: o banco preenche com quem está logado.
grant insert (spot_id) on public.spot_favorites to authenticated;

-- O "exists" consulta public.spots com as regras de quem pergunta: um lugar recusado (que a pessoa não vê)
-- não pode ser favoritado, e os favoritos dele somem da lista e da contagem até ele voltar a ser aprovado.
create policy "Cada pessoa vê os próprios favoritos" on public.spot_favorites
  for select to authenticated using (
    user_id = (select auth.uid())
    and exists (select 1 from public.spots s where s.id = spot_id)
  );

create policy "Cada pessoa favorita por conta própria" on public.spot_favorites
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.spots s where s.id = spot_id)
  );

create policy "Cada pessoa desfaz os próprios favoritos" on public.spot_favorites
  for delete to authenticated using (user_id = (select auth.uid()));

commit;
