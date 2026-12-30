import { expect, goToSection, test } from './fixtures';

test.describe('Entrar e sair', () => {
  test('entra com e-mail e senha e sai @smoke', async ({ page, createUser }) => {
    const user = await createUser();
    // Sem entrar, o mapa já abre; "Entrar" fica na navegação.
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /^Entrar/ }).click();
    await expect(page).toHaveURL(/\/entrar$/);

    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Senha', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
    await goToSection(page, 'Perfil');
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/entrar$/);

    // Depois de sair, páginas pessoais voltam para o login (as públicas continuam abertas).
    await page.goto('/avisos');
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test('valida antes de enviar e explica o erro do servidor', async ({ page }) => {
    await page.goto('/entrar');
    const enter = page.getByRole('button', { name: 'Entrar', exact: true });

    await enter.click();
    await expect(page.getByRole('alert')).toHaveText('Escreva seu e-mail.');

    await page.getByLabel('E-mail').fill('alguem@queropatinar.dev');
    await page.getByLabel('Senha', { exact: true }).fill('curta');
    await enter.click();
    await expect(page.getByRole('alert')).toHaveText('A senha precisa de pelo menos 8 caracteres.');

    await page.getByLabel('Senha', { exact: true }).fill('senha-errada-123');
    await enter.click();
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  });

  test('cadastro novo leva para completar o perfil; e-mail repetido é avisado', async ({ page, createUser }) => {
    const existing = await createUser();
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Quero me cadastrar' }).click();
    await expect(page.getByText('Use pelo menos 8 caracteres.')).toBeVisible();

    await page.getByLabel('E-mail').fill(existing.email);
    await page.getByLabel('Senha', { exact: true }).fill('outra-senha-123');
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByRole('alert')).toHaveText('Já existe uma conta com esse e-mail.');

    await page.getByLabel('E-mail').fill(`novo-${Date.now()}@queropatinar.dev`);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/completar-perfil$/);
  });

  test('mostrar a senha troca o tipo do campo', async ({ page }) => {
    await page.goto('/entrar');
    const password = page.getByLabel('Senha', { exact: true });
    await password.fill('segredo-123');
    await expect(password).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Mostrar senha' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Esconder senha' }).click();
    await expect(password).toHaveAttribute('type', 'password');
  });
});
