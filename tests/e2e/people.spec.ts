import { accessibilityViolations, expect, profileActivity, profileStat, pickImage, signIn, sql, test, toasts } from './fixtures';

// Perfis das outras pessoas: pelos participantes, por quem vai, por quem favoritou e pelo link compartilhado.

test.describe('Perfis', () => {
  test('pelos participantes de um grupo, abre o perfil, com WhatsApp, grupos e lugares @smoke', async ({
    page,
    member,
    createUser,
  }) => {
    void member;
    const rita = await createUser({ name: 'Rita Rodas' });
    await sql`update public.profiles set bio = 'Slalom todo sábado.' where id = ${rita.id}`;
    await sql`update public.profiles_private set whatsapp = '5521987654321', show_whatsapp = true where id = ${rita.id}`;
    const groupId = '10000000-0000-4000-8000-000000000002';
    await sql`insert into public.group_members (group_id, user_id) values (${groupId}, ${rita.id})`;
    const [aterro] = await sql<{ id: string }[]>`select id from public.spots where name = 'Aterro do Flamengo'`;
    await sql`insert into public.spot_favorites (spot_id, user_id) values (${aterro.id}, ${rita.id})`;

    await page.goto(`/grupo/${groupId}`);
    // Pelo @usuário (outros testes também põem gente no grupo de exemplo).
    await page.getByRole('link', { name: new RegExp(`Rita Rodas @${rita.username}`) }).click();
    await expect(page).toHaveURL(new RegExp(`/perfil/${rita.username}$`));
    await expect(page.getByRole('heading', { name: 'Rita Rodas', level: 2 })).toBeVisible();
    await expect(page.getByText('Slalom todo sábado.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Conversar no WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/5521987654321',
    );
    await expect(profileActivity(page).getByRole('link', { name: /Slalom Aterro/ })).toBeVisible();
    await profileStat(page, 'Lugares').click();
    await expect(profileActivity(page).getByRole('link', { name: /Aterro do Flamengo/ })).toContainText('Favorito');
    await expect(profileStat(page, 'Grupos')).toHaveText('Grupos (1)');
    await expect(profileStat(page, 'Lugares')).toHaveText('Lugares (1)');
    expect(await accessibilityViolations(page)).toEqual([]);

    // Dos grupos dela, volta ao grupo.
    await profileStat(page, 'Grupos').click();
    await profileActivity(page).getByRole('link', { name: /Slalom Aterro/ }).click();
    await expect(page).toHaveURL(new RegExp(`/grupo/${groupId}$`));
  });

  test('sem escolher mostrar, o WhatsApp não aparece; eventos em "Vai" e "Já foi"', async ({
    page,
    member,
    createUser,
  }) => {
    void member;
    const joao = await createUser({ name: 'João Quad' });
    await sql`update public.profiles_private set whatsapp = '5511912345678', show_whatsapp = false where id = ${joao.id}`;
    const [upcoming] = await sql<{ id: string }[]>`
      insert into public.events (title, starts_at, ends_at, city, latitude, longitude, modalities, created_by, status)
      values ('Rolê de amanhã', now() + interval '1 day', now() + interval '1 day 2 hours', 'Rio de Janeiro',
              -22.97, -43.18, '{passeio}', ${joao.id}, 'approved') returning id`;
    const [past] = await sql<{ id: string }[]>`
      insert into public.events (title, starts_at, ends_at, city, latitude, longitude, modalities, created_by, status)
      values ('Rolê de ontem', now() - interval '1 day', now() - interval '22 hours', 'Rio de Janeiro',
              -22.97, -43.18, '{passeio}', ${joao.id}, 'approved') returning id`;
    await sql`insert into public.event_attendees (event_id, user_id) values (${upcoming.id}, ${joao.id}), (${past.id}, ${joao.id})
              on conflict do nothing`;
    try {
      // Pela lista de quem vai ao evento.
      await page.goto(`/evento/${upcoming.id}`);
      await page.getByRole('link', { name: /João Quad/ }).click();
      await expect(page.getByRole('heading', { name: 'João Quad', level: 2 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Conversar no WhatsApp' })).toHaveCount(0);
      const activity = profileActivity(page);
      await profileStat(page, 'Eventos').click();
      await expect(activity.getByRole('link', { name: /Rolê de amanhã/ })).not.toContainText('Já foi');
      await expect(activity.getByRole('link', { name: /Rolê de ontem/ })).toContainText('Já foi');
      // Idade e gênero nunca aparecem.
      await expect(page.getByText(/\d+ anos/)).toHaveCount(0);
    } finally {
      await sql`delete from public.events where id in (${upcoming.id}, ${past.id})`;
    }
  });

  test('"N pessoas favoritaram": a lista abre o perfil de cada uma', async ({ page, member, createUser }) => {
    void member;
    const lia = await createUser({ name: 'Lia Patins' });
    const name = `Pracinha ${Date.now().toString().slice(-6)}`;
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status)
      values (${name}, -22.92, -43.25, '{passeio}', ${lia.id}, 'approved') returning id`;
    try {
      await page.goto(`/lugar/${spot.id}`);
      await expect(page.getByText('Ninguém favoritou ainda.')).toBeVisible();
      await sql`insert into public.spot_favorites (spot_id, user_id) values (${spot.id}, ${lia.id})`;
      await page.reload();
      await page.getByRole('button', { name: '1 pessoa favoritou' }).click();
      const list = page.getByRole('dialog', { name: '1 pessoa favoritou' });
      await expect(list.getByRole('link', { name: /Lia Patins/ })).toBeVisible();
      expect(await list.getByRole('list').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      await list.getByRole('link', { name: /Lia Patins/ }).click();
      await expect(page).toHaveURL(new RegExp(`/perfil/${lia.username}$`));
      // Ela adicionou e favoritou: o lugar aparece uma vez, com as duas coisas.
      await profileStat(page, 'Lugares').click();
      await expect(profileActivity(page).getByRole('link', { name: new RegExp(name) })).toContainText(
        /Favorito.*Adicionou/,
      );

      // Favoritar também conta: agora são duas pessoas.
      await page.goto(`/lugar/${spot.id}`);
      await page.getByRole('button', { name: 'Favoritar', exact: true }).click();
      await expect(page.getByRole('button', { name: '2 pessoas favoritaram' })).toBeVisible();
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
    }
  });

  test('foto e WhatsApp no próprio perfil; outra pessoa vê o botão', async ({ page, member, browser, createUser }) => {
    await page.goto('/editar-perfil');
    await pickImage(page);
    await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
    await page.getByLabel('WhatsApp (opcional)').fill('21987654321');
    await expect(page.getByLabel('WhatsApp (opcional)')).toHaveValue('(21) 98765-4321');
    await page.getByRole('switch', { name: 'Mostrar meu WhatsApp no perfil' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Perfil atualizado.');

    const [saved] = await sql<{ avatar_path: string | null; whatsapp: string | null; show_whatsapp: boolean }[]>`
      select p.avatar_path, pp.whatsapp, pp.show_whatsapp
      from public.profiles p join public.profiles_private pp using (id) where p.id = ${member.id}`;
    expect(saved.avatar_path).toMatch(new RegExp(`^${member.id}/`));
    expect(saved.whatsapp).toBe('5521987654321');
    expect(saved.show_whatsapp).toBe(true);

    // Outra pessoa, em outra sessão, vê o botão no perfil.
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signIn(otherPage, await createUser({ name: 'Visita' }));
    await otherPage.goto(`/perfil/${member.username}`);
    await expect(otherPage.getByRole('link', { name: 'Conversar no WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/5521987654321',
    );
    await other.close();

    // Remover a foto.
    await page.goto('/editar-perfil');
    await page.getByRole('button', { name: 'Remover foto' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Perfil atualizado.');
    const [after] = await sql<{ avatar_path: string | null }[]>`select avatar_path from public.profiles where id = ${member.id}`;
    expect(after.avatar_path).toBeNull();
  });

  test('grupos, eventos e lugares em abas; cada uma com até 5 e "Mostrar todos"', async ({ page, member, createUser }) => {
    void member;
    const bia = await createUser({ name: 'Bia Longboard' });
    await sql`insert into public.group_members (group_id, user_id) values ('10000000-0000-4000-8000-000000000002', ${bia.id})`;
    const tag = Date.now().toString().slice(-6);
    const names = [1, 2, 3, 4, 5, 6].map((n) => `Quadra ${tag} ${n}`);
    for (const [i, name] of names.entries())
      await sql`insert into public.spots (name, latitude, longitude, modalities, created_by, status)
                values (${name}, ${-22.9 - i / 100}, -43.2, '{street}', ${bia.id}, 'approved')`;
    try {
      await page.goto(`/perfil/${bia.username}`);
      const activity = profileActivity(page);
      const panel = activity.getByRole('tabpanel');
      // Nessa ordem, com as contagens; começa na primeira que tem algo.
      await expect(activity.getByRole('tab')).toHaveText(['Grupos (1)', 'Eventos (0)', 'Lugares (6)']);
      await expect(profileStat(page, 'Grupos')).toHaveAttribute('aria-selected', 'true');
      await expect(panel.getByRole('link', { name: /Slalom Aterro/ })).toBeVisible();

      // Pelo teclado: setas trocam de aba.
      await profileStat(page, 'Grupos').focus();
      await page.keyboard.press('ArrowRight');
      await expect(profileStat(page, 'Eventos')).toBeFocused();
      await expect(panel).toContainText('Nenhum evento confirmado por enquanto.');
      await page.keyboard.press('End');
      await expect(profileStat(page, 'Lugares')).toHaveAttribute('aria-selected', 'true');

      // Até 5 na aba; o resto no "Mostrar todos".
      await expect(panel.getByRole('link')).toHaveCount(5);
      await activity.getByRole('button', { name: 'Mostrar todos (6)' }).click();
      const all = page.getByRole('dialog', { name: 'Lugares de Bia' });
      await expect(all.getByRole('link')).toHaveCount(6);
      // A lista não rola para o lado.
      expect(await all.getByRole('list').evaluate((list) => list.scrollWidth - list.clientWidth)).toBeLessThanOrEqual(0);
      await all.getByRole('link', { name: new RegExp(names[5]) }).click();
      await expect(page).toHaveURL(/\/lugar\//);
      await expect(page.getByRole('heading', { name: names[5], level: 2 })).toBeVisible();
    } finally {
      await sql`delete from public.spots where name like ${`Quadra ${tag} %`}`;
    }
  });

  test('cidade de nome longo: aparece inteira, sem alargar a tela', async ({ page, member, createUser }) => {
    void member;
    const city = 'Vila Bela da Santíssima Trindade';
    const leo = await createUser({ name: 'Leo Patins', city });
    await page.goto(`/perfil/${leo.username}`);
    const value = page.getByRole('region', { name: 'Sobre Leo' }).getByText(city, { exact: true });
    await expect(value).toBeVisible();
    // Nada cortado com reticências...
    expect(await value.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // ...e a página continua do tamanho da tela.
    expect(await page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test('número inválido ou "mostrar" sem número não salvam', async ({ page, member }) => {
    void member;
    await page.goto('/editar-perfil');
    await page.getByLabel('WhatsApp (opcional)').fill('98765');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Confira o número, com DDD: (21) 98765-4321.')).toBeVisible();
    await page.getByLabel('WhatsApp (opcional)').fill('');
    await page.getByRole('switch', { name: 'Mostrar meu WhatsApp no perfil' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Escreva o número para mostrar no perfil.')).toBeVisible();
  });

  test('o link do próprio perfil se compartilha; quem não entrou vê o perfil e, entrando, volta para ele', async ({
    page,
    member,
    browser,
    browserName,
    createUser,
  }) => {
    // Sem compartilhamento do sistema no computador: o link é copiado.
    test.skip(browserName !== 'chromium', 'permissão de área de transferência só no Chromium');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/perfil');
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await page.getByRole('button', { name: 'Compartilhar perfil' }).click();
    await expect(toasts(page)).toContainText('Link do perfil copiado.');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(new RegExp(`/perfil/${member.username}$`));

    // Quem não entrou abre o link e já vê o perfil; entrando pela navegação, volta para ele (e não para o mapa).
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    const account = await createUser({ name: 'Convidada' });
    await visitorPage.goto(new URL(link).pathname);
    await expect(visitorPage.getByRole('heading', { name: member.name, level: 2 })).toBeVisible();
    // O "Entrar" visível: no topo da tela (celular) ou na barra lateral (computador).
    await visitorPage.getByRole('link', { name: /^Entrar/ }).locator('visible=true').first().click();
    await expect(visitorPage).toHaveURL(/\/entrar$/);
    await visitorPage.getByLabel('E-mail').fill(account.email);
    await visitorPage.getByLabel('Senha', { exact: true }).fill(account.password);
    await visitorPage.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(visitorPage).toHaveURL(new RegExp(`/perfil/${member.username}$`));
    await expect(visitorPage.getByRole('heading', { name: member.name, level: 2 })).toBeVisible();
    await visitor.close();

    // O próprio link leva à aba Perfil.
    await page.goto(`/perfil/${member.username}`);
    await expect(page).toHaveURL(/\/perfil$/);
  });
});
