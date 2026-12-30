import { expect, test } from './fixtures';

const PAGES = ['/', '/lugares', '/comunidade', '/grupo/10000000-0000-4000-8000-000000000002', '/perfil/ana.patina', '/eventos', '/perfil', '/novo-lugar', '/novo-grupo', '/grupo/10000000-0000-4000-8000-000000000001', '/moderacao'];

test('nenhuma tela rola para o lado @smoke', async ({ page, admin }) => {
  void admin;
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} rola para o lado`).toBeLessThanOrEqual(0);
    // No celular, conteúdo largo demais faz o navegador alargar a página e diminuir o zoom (aí o scrollWidth
    // acompanha e a conta acima não pega): a largura da página tem que ser a da tela.
    const width = await page.evaluate(() => window.innerWidth);
    expect(width, `${path} ficou mais larga que a tela`).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test('navegação certa para cada aparelho', async ({ page, admin, isMobile }) => {
  void admin;
  await page.goto('/comunidade');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  if (isMobile) {
    // Barra de baixo só com as abas (criar é segurando no mapa): dentro da tela, com área de toque confortável.
    const viewport = page.viewportSize()!;
    for (const link of await nav.getByRole('link').all()) {
      const box = (await link.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }
    await expect(nav.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Criar' })).toBeHidden();
  } else {
    // Barra lateral com os nomes das seções sempre à vista.
    for (const name of ['Mapa', 'Comunidade', 'Eventos', 'Avisos', 'Moderação', 'Perfil']) {
      await expect(nav.getByRole('link', { name })).toHaveText(name);
    }
    await expect(page.getByRole('button', { name: 'Criar' })).toBeVisible();
  }
});

test('telas internas: no celular, sem a barra de abas (como no app); no computador, com a lateral', async ({ page, member, isMobile }) => {
  void member;
  await page.goto('/novo-lugar');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  if (isMobile) await expect(nav).toBeHidden();
  else await expect(nav).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voltar' })).toBeVisible();
});
