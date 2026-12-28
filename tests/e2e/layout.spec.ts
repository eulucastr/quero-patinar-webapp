import { expect, test } from './fixtures';

const PAGES = ['/', '/comunidade', '/eventos', '/perfil', '/novo-pico', '/novo-grupo', '/grupo/10000000-0000-4000-8000-000000000001', '/moderacao'];

test('nenhuma tela rola para o lado @smoke', async ({ page, admin }) => {
  void admin;
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} rola para o lado`).toBeLessThanOrEqual(0);
  }
});

test('navegação certa para cada aparelho', async ({ page, admin, isMobile }) => {
  void admin;
  await page.goto('/comunidade');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  if (isMobile) {
    // Barra de baixo: o + inteiro, dentro da tela, e as abas com área de toque confortável.
    const add = await page.getByRole('button', { name: 'Adicionar' }).boundingBox();
    const viewport = page.viewportSize()!;
    expect(add!.width).toBe(60);
    expect(add!.x + add!.width).toBeLessThanOrEqual(viewport.width);
    for (const link of await nav.getByRole('link').all()) {
      const box = (await link.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
    }
    await expect(page.getByRole('button', { name: 'Criar' })).toBeHidden();
  } else {
    // Barra lateral com os nomes das seções sempre à vista.
    for (const name of ['Mapa', 'Comunidade', 'Eventos', 'Avisos', 'Moderação', 'Perfil']) {
      await expect(nav.getByRole('link', { name })).toHaveText(name);
    }
    await expect(page.getByRole('button', { name: 'Criar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Adicionar' })).toBeHidden();
  }
});

test('telas internas: no celular, sem a barra de abas (como no app); no computador, com a lateral', async ({ page, member, isMobile }) => {
  void member;
  await page.goto('/novo-pico');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  if (isMobile) await expect(nav).toBeHidden();
  else await expect(nav).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voltar' })).toBeVisible();
});
