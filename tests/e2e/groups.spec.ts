import { confirmLocation, expect, goToSection, openCreateMenu, signIn, test, testImage, toasts } from './fixtures';

test.describe('Grupos', () => {
  test('cria com logo, edita e apaga com confirmação @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/');
    await (await openCreateMenu(page)).getByRole('button', { name: 'Novo grupo' }).click();

    const name = `Rolê ${Date.now().toString().slice(-6)}`;
    await page.locator('input[type=file]').setInputFiles(testImage());
    await page.getByLabel('Nome do grupo').fill('Patins no Ibirapuera');
    await page.getByLabel('Cidade').fill('são paulo');
    await confirmLocation(page);
    await page.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(page.getByText('Já existe um grupo com esse nome nessa cidade.')).toBeVisible();

    await page.getByLabel('Nome do grupo').fill(name);
    await page.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(page).toHaveURL(/\/grupo\//);
    await expect(toasts(page)).toContainText('Grupo criado!');
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Logo do grupo' })).toBeVisible();
    await expect(page.getByText(/análise/i)).toHaveCount(0);

    await page.getByRole('link', { name: 'Editar grupo' }).click();
    await page.getByLabel('Descrição (opcional)').fill('Todo sábado às 9h.');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Alterações salvas.');
    await expect(page.getByText('Todo sábado às 9h.')).toBeVisible();

    // Cancelar mantém o grupo; confirmar apaga.
    await page.getByRole('button', { name: 'Apagar grupo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
    await page.getByRole('button', { name: 'Apagar grupo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar grupo' }).click();
    await expect(toasts(page)).toContainText('Grupo apagado.');
    await goToSection(page, 'Comunidade');
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test('outra pessoa participa e sai; quem criou não tem botão de sair', async ({ browser, createUser }) => {
    const owner = await createUser({ name: 'Dona do Grupo' });
    const guest = await createUser({ name: 'Convidada' });

    const ownerPage = await (await browser.newContext()).newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto('/novo-grupo');
    const name = `Encontro ${Date.now().toString().slice(-6)}`;
    await ownerPage.getByLabel('Nome do grupo').fill(name);
    await confirmLocation(ownerPage);
    await ownerPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(ownerPage).toHaveURL(/\/grupo\//);
    const url = ownerPage.url();
    await expect(ownerPage.getByRole('button', { name: 'Sair do grupo' })).toHaveCount(0);

    const guestPage = await (await browser.newContext()).newPage();
    await signIn(guestPage, guest);
    await guestPage.goto(url);
    await guestPage.getByRole('button', { name: 'Participar' }).click();
    await expect(toasts(guestPage)).toContainText(`Você agora participa de ${name}.`);
    await expect(guestPage.getByRole('listitem').filter({ hasText: 'Convidada' })).toBeVisible();

    // No celular, telas internas não têm a barra de abas (como no app): vai direto.
    await guestPage.goto('/comunidade');
    await expect(guestPage.getByRole('link', { name: new RegExp(name) })).toBeVisible();
    await guestPage.getByRole('link', { name: new RegExp(name) }).click();
    await guestPage.getByRole('button', { name: 'Sair do grupo' }).click();
    await expect(guestPage.getByRole('button', { name: 'Participar' })).toBeVisible();

    // Quem criou vê a lista atualizada.
    await ownerPage.reload();
    await expect(ownerPage.getByRole('listitem').filter({ hasText: 'Convidada' })).toHaveCount(0);
  });
});
