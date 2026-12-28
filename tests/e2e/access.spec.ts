import { expect, signIn, test } from './fixtures';

test.describe('Quem pode ver cada página', () => {
  test('conta sem perfil só vê a tela de completar perfil', async ({ page, createUser }) => {
    await signIn(page, await createUser({ profile: false }));
    for (const path of ['/', '/comunidade', '/perfil', '/novo-pico']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/completar-perfil$/);
    }
  });

  test('quem não administra não entra na moderação nem vê a aba', async ({ page, member }) => {
    void member;
    await page.goto('/moderacao');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: 'Moderação' })).toHaveCount(0);
    await page.goto('/revisao/spot/00000000-0000-4000-8000-000000000000');
    await expect(page).toHaveURL(/\/$/);
  });

  test('admin vê e abre a moderação', async ({ page, admin }) => {
    void admin;
    await page.goto('/moderacao');
    await expect(page.getByRole('heading', { name: 'Moderação' }).first()).toBeVisible();
  });

  test('endereço desconhecido volta para o mapa', async ({ page, member }) => {
    void member;
    await page.goto('/pagina-que-nao-existe');
    await expect(page).toHaveURL(/\/$/);
  });

  test('link direto de um grupo pede login antes', async ({ page }) => {
    await page.goto('/grupo/10000000-0000-4000-8000-000000000001');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
