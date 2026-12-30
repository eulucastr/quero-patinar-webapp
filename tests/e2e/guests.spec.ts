import { accessibilityViolations, EMPTY_POINT, expect, openOnMap, sql, test, toasts } from './fixtures';

// Visitantes (quem não entrou): veem o mapa, as abas públicas e as páginas de lugares, grupos, eventos e pessoas;
// agir pede para entrar e, entrando, a pessoa volta para a mesma página.

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Principal' });
/** O "Entrar" visível: na navegação (abas e computador) ou no topo das telas internas do celular. */
const signInLink = (page: import('@playwright/test').Page) => page.getByRole('link', { name: /^Entrar/ }).locator('visible=true').first();

test.describe('Visitantes', () => {
  test('sem entrar: mapa e abas públicas, com "Entrar" no lugar das abas pessoais @smoke', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
    for (const name of ['Mapa', 'Lugares', 'Comunidade', 'Eventos']) {
      await expect(nav(page).getByRole('link', { name })).toBeVisible();
    }
    await expect(nav(page).getByRole('link', { name: /^Entrar/ })).toBeVisible();
    for (const name of [/^Avisos/, 'Perfil', 'Moderação']) {
      await expect(nav(page).getByRole('link', { name })).toHaveCount(0);
    }
    expect(await accessibilityViolations(page)).toEqual([]);

    // As listas abrem, sem os filtros pessoais.
    await nav(page).getByRole('link', { name: 'Lugares' }).click();
    await expect(page.getByRole('link', { name: /Aterro do Flamengo/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Favoritos', exact: true })).toHaveCount(0);
    await nav(page).getByRole('link', { name: 'Comunidade' }).click();
    await expect(page.getByRole('link', { name: /Slalom Aterro/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Meus grupos' })).toHaveCount(0);
    await nav(page).getByRole('link', { name: 'Eventos' }).click();
    await expect(page.getByRole('link', { name: /Treino de slalom no Aterro/ })).toBeVisible();
  });

  test('favoritar pede para entrar e, entrando, volta para a mesma página', async ({ page, createUser }) => {
    const account = await createUser({ name: 'Nova Patinadora' });
    await page.goto('/lugares');
    await page.getByRole('button', { name: 'Favoritar Aterro do Flamengo' }).click();
    const prompt = page.getByRole('dialog', { name: 'Entre para continuar' });
    await expect(prompt).toContainText('Para favoritar lugares');
    expect(await accessibilityViolations(page)).toEqual([]);

    // "Agora não" fecha e nada muda.
    await prompt.getByRole('button', { name: 'Agora não' }).click();
    await expect(prompt).toBeHidden();

    await page.getByRole('button', { name: 'Favoritar Aterro do Flamengo' }).click();
    await prompt.getByRole('button', { name: 'Entrar ou criar conta' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.getByLabel('E-mail').fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL(/\/lugares$/);
    // Agora, logada, favoritar funciona.
    await page.getByRole('button', { name: 'Favoritar Aterro do Flamengo' }).click();
    await expect(toasts(page)).toContainText('Aterro do Flamengo está nos seus favoritos.');
  });

  test('favoritar no pino do mapa: entrando, volta para o mesmo pino (mesmo tendo passado por outra página antes)', async ({
    page,
    createUser,
  }) => {
    const account = await createUser({ name: 'Visitante do Mapa' });
    const [aterro] = await sql<{ id: string }[]>`select id from public.spots where name = 'Aterro do Flamengo'`;
    // Antes, passou por um perfil e clicou em Entrar, mas desistiu (o destino antigo não pode valer depois).
    await page.goto('/perfil/ana.patina');
    await expect(page.getByRole('heading', { name: 'Ana Souza', level: 2 })).toBeVisible();
    await signInLink(page).click();
    await expect(page).toHaveURL(/\/entrar$/);

    await page.goto('/');
    const sheet = await openOnMap(page, 'Aterro do Flamengo');
    // O pino aberto fica no endereço.
    await expect(page).toHaveURL(new RegExp(`[?&]item=${aterro.id}`));
    await sheet.getByRole('button', { name: 'Favoritar', exact: true }).click();
    await page.getByRole('dialog', { name: 'Entre para continuar' }).getByRole('button', { name: 'Entrar ou criar conta' }).click();
    await page.getByLabel('E-mail').fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    // De volta ao mapa, com o mesmo pino aberto; agora favoritar funciona.
    await expect(page).toHaveURL(new RegExp(`/\\?.*item=${aterro.id}`));
    const again = page.getByRole('region', { name: 'Aterro do Flamengo' });
    await again.getByRole('button', { name: 'Favoritar', exact: true }).click();
    await expect(again.getByRole('button', { name: 'Nos seus favoritos' })).toBeVisible();
  });

  test('entrando pelo mapa (sem pino aberto), cai no mapa, e não num destino antigo', async ({ page, createUser }) => {
    const account = await createUser({ name: 'Sem Pino' });
    await page.goto('/perfil/ana.patina');
    await expect(page.getByRole('heading', { name: 'Ana Souza', level: 2 })).toBeVisible();
    await signInLink(page).click();
    await expect(page).toHaveURL(/\/entrar$/);
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
    await signInLink(page).click();
    await page.getByLabel('E-mail').fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
  });

  test('o link do mapa com um pino aberto abre direto nele', async ({ page }) => {
    const [aterro] = await sql<{ id: string }[]>`select id from public.spots where name = 'Aterro do Flamengo'`;
    await page.goto(`/?item=${aterro.id}`);
    await expect(page.getByRole('region', { name: 'Aterro do Flamengo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Lugar: Aterro do Flamengo/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('criar, participar e "Eu vou" pedem para entrar', async ({ page }) => {
    const prompt = page.getByRole('dialog', { name: 'Entre para continuar' });

    await page.goto('/comunidade');
    await page.getByRole('button', { name: 'Criar grupo' }).first().click();
    await expect(prompt).toContainText('Para criar um grupo');
    await prompt.getByRole('button', { name: 'Agora não' }).click();

    await page.goto('/grupo/10000000-0000-4000-8000-000000000002');
    await page.getByRole('button', { name: 'Participar' }).click();
    await expect(prompt).toContainText('Para participar de Slalom Aterro');
    await prompt.getByRole('button', { name: 'Agora não' }).click();
    // Ninguém entrou no grupo por isso.
    await expect(page.getByRole('button', { name: 'Participar' })).toBeVisible();

    await page.goto('/evento/20000000-0000-4000-8000-000000000001');
    await page.getByRole('button', { name: 'Eu vou' }).click();
    await expect(prompt).toContainText('Para confirmar presença');
  });

  test('no mapa, marcar um ponto para criar pede para entrar', async ({ page, isMobile }) => {
    test.skip(isMobile, 'botão direito só no computador (o toque é o mesmo caminho)');
    // Um ponto vazio: o botão direito não pode cair num pino.
    await page.goto(`/?lat=${EMPTY_POINT.latitude}&lng=${EMPTY_POINT.longitude}`);
    const map = page.getByRole('region', { name: 'Mapa' });
    const prompt = page.getByRole('dialog', { name: 'Entre para continuar' });
    await expect(async () => {
      const box = (await map.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
      await expect(prompt).toBeVisible({ timeout: 1500 });
    }).toPass();
    await expect(prompt).toContainText('Para adicionar um lugar, grupo ou evento');
    await expect(page.getByRole('dialog', { name: 'O que vamos criar?' })).toHaveCount(0);
  });

  test('perfil de alguém: aberto, mas sem WhatsApp para quem não entrou', async ({ page, createUser }) => {
    const rita = await createUser({ name: 'Rita Rodas' });
    await sql`update public.profiles_private set whatsapp = '5521987654321', show_whatsapp = true where id = ${rita.id}`;
    await page.goto(`/perfil/${rita.username}`);
    await expect(page.getByRole('heading', { name: 'Rita Rodas', level: 2 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Conversar no WhatsApp' })).toHaveCount(0);
  });

  test('página pessoal leva a entrar; "Explorar sem entrar" volta ao que dá para ver', async ({ page }) => {
    // De uma página pública: volta para ela.
    await page.goto('/grupo/10000000-0000-4000-8000-000000000002');
    await signInLink(page).click();
    await page.getByRole('button', { name: 'Explorar sem entrar' }).click();
    await expect(page).toHaveURL(/\/grupo\/10000000-0000-4000-8000-000000000002$/);

    // De uma página que pede login: vai para o mapa (voltar nela traria de novo para cá).
    await page.goto('/avisos');
    await expect(page).toHaveURL(/\/entrar$/);
    await page.getByRole('button', { name: 'Explorar sem entrar' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
  });
});
