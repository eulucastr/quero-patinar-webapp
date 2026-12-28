import { expect, goToSection, signIn, test, toasts } from './fixtures';

test.describe('Equipe da moderação', () => {
  test('superadmin adiciona pelo e-mail, promove com confirmação e remove @smoke', async ({
    page,
    createUser,
    browser,
  }) => {
    const boss = await createUser({ admin: 'superadmin', name: 'Chefe' });
    const helper = await createUser({ name: 'Ajudante' });
    await signIn(page, boss);
    await page.goto('/');
    await goToSection(page, 'Moderação');
    await page.getByRole('link', { name: 'Equipe' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/equipe$/);

    // E-mail sem conta.
    await page.getByLabel('E-mail').fill('ninguem-aqui@queropatinar.dev');
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await expect(page.getByText('Nenhuma conta com esse e-mail.', { exact: false })).toBeVisible();

    // Maiúsculas e espaços não atrapalham.
    await page.getByLabel('E-mail').fill(`  ${helper.email.toUpperCase()} `);
    await page.getByRole('button', { name: 'Adicionar' }).click();
    await expect(toasts(page)).toContainText('agora faz parte da equipe, como admin.');
    const row = page.getByRole('listitem').filter({ hasText: helper.email });
    await expect(row).toContainText('Admin');

    // Na própria linha não há ações.
    const mine = page.getByRole('listitem').filter({ hasText: boss.email });
    await expect(mine).toContainText('você');
    await expect(mine.getByRole('button')).toHaveCount(0);

    // Promover pede confirmação; cancelar não muda nada.
    await row.getByRole('button', { name: 'Promover a superadmin' }).click();
    const dialog = page.getByRole('dialog', { name: 'Promover Ajudante a superadmin?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(row).toContainText('Admin');
    await row.getByRole('button', { name: 'Promover a superadmin' }).click();
    await dialog.getByRole('button', { name: 'Promover a superadmin' }).click();
    await expect(toasts(page)).toContainText('Ajudante agora é superadmin.');
    await expect(row).toContainText('Superadmin');
    await expect(row.getByRole('button', { name: 'Tornar admin' })).toBeVisible();

    // A pessoa promovida vê a equipe.
    const helperPage = await (await browser.newContext()).newPage();
    await signIn(helperPage, helper);
    await helperPage.goto('/equipe');
    await expect(helperPage.getByRole('heading', { name: /Pessoas na equipe/ })).toBeVisible();

    // Remover também pede confirmação.
    await row.getByRole('button', { name: 'Remover da equipe' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remover da equipe' }).click();
    await expect(toasts(page)).toContainText('Ajudante saiu da equipe.');
    await expect(page.getByRole('listitem').filter({ hasText: helper.email })).toHaveCount(0);
  });

  test('admin comum modera, mas não vê nem abre a equipe', async ({ page, admin }) => {
    void admin;
    await page.goto('/moderacao');
    await expect(page.getByRole('heading', { name: 'Moderação' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Equipe' })).toHaveCount(0);
    await page.goto('/equipe');
    await expect(page).not.toHaveURL(/\/equipe$/);
  });
});
