import { expect, signIn, test } from './fixtures';

test.describe('Quem pode ver cada página', () => {
  test('conta sem perfil só vê a tela de completar perfil', async ({ page, createUser }) => {
    await signIn(page, await createUser({ profile: false }));
    for (const path of ['/', '/comunidade', '/perfil', '/novo-lugar']) {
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

  test('endereço desconhecido mostra a página 404, com link para o início', async ({ page, member }) => {
    void member;
    await page.goto('/pagina-que-nao-existe');
    await expect(page).toHaveURL(/\/pagina-que-nao-existe$/);
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir para o início' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('region', { name: 'Mapa' })).toBeVisible();
  });

  test('sem entrar, um endereço desconhecido também mostra a 404 (e não pede login)', async ({ page }) => {
    await page.goto('/lugar/abc/sobrando');
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await expect(page).not.toHaveURL(/\/entrar/);
    await page.getByRole('link', { name: 'Ir para o início' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('sem entrar, o link de um grupo abre (só para ver); páginas pessoais pedem login', async ({ page }) => {
    await page.goto('/grupo/10000000-0000-4000-8000-000000000001');
    await expect(page.getByRole('heading', { name: 'Patins no Ibirapuera', level: 2 })).toBeVisible();
    for (const path of ['/avisos', '/perfil', '/novo-lugar', '/editar-perfil', '/moderacao']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/entrar$/);
    }
  });
});
