import { confirmLocation, expect, goToSection, openOnMap, signIn, test, toasts } from './fixtures';

test.describe('Moderação', () => {
  test('aprovar tira da fila e Desfazer devolve @smoke', async ({ page, admin, createUser, browser }) => {
    void admin;
    // Alguém cria um lugar pelo app.
    const author = await createUser();
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);
    await authorPage.goto('/novo-lugar');
    const name = `Lugar ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do lugar').fill(name);
    await confirmLocation(authorPage);
    await authorPage.getByRole('checkbox', { name: 'Street' }).click();
    await authorPage.getByRole('button', { name: 'Adicionar lugar' }).click();
    await expect(toasts(authorPage)).toContainText('Lugar adicionado!');

    await page.goto('/');
    await goToSection(page, 'Moderação');
    const card = page.getByRole('listitem').filter({ hasText: name });
    await expect(card).toContainText(`por @${author.username}`);
    await card.getByRole('button', { name: 'Aprovar' }).click();
    await expect(card).toHaveCount(0);
    await toasts(page).getByRole('button', { name: 'Desfazer' }).click();
    await expect(card).toBeVisible();

    await card.getByRole('button', { name: 'Aprovar' }).click();
    await page.getByRole('button', { name: 'Aprovados' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  });

  test('grupo recusado: só quem criou ainda vê, com o aviso', async ({ page, admin, createUser, browser }) => {
    void admin;
    const author = await createUser();
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);
    await authorPage.goto('/novo-grupo');
    const name = `Grupo ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do grupo').fill(name);
    await confirmLocation(authorPage);
    await authorPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(authorPage).toHaveURL(/\/grupo\//);
    const url = authorPage.url();

    // Recusa pela tela de detalhes.
    await page.goto('/moderacao');
    await page
      .getByRole('listitem')
      .filter({ hasText: name })
      .getByRole('link', { name: new RegExp(name) })
      .click();
    await expect(page.getByText('Grupo · Pendente')).toBeVisible();
    await page.getByRole('button', { name: 'Recusar' }).click();
    await expect(toasts(page)).toContainText(`${name}: recusado.`);

    await authorPage.reload();
    await expect(
      authorPage.getByText('Este grupo foi recusado pela moderação e não aparece para outras pessoas.'),
    ).toBeVisible();

    const other = await createUser();
    const otherPage = await (await browser.newContext()).newPage();
    await signIn(otherPage, other);
    await otherPage.goto(url);
    await expect(otherPage.getByRole('heading', { name: 'Grupo não encontrado' })).toBeVisible();
    await otherPage.goto('/');
    await otherPage.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' }).fill(name);
    await expect(otherPage.getByText(`Nada encontrado com “${name}”.`)).toBeVisible();

    // Quem criou ainda acha no mapa, marcado como recusado.
    await authorPage.goto('/');
    const sheet = await openOnMap(authorPage, name);
    await expect(sheet.getByText('Recusado: só você vê este grupo.')).toBeVisible();
  });

  test('a moderação apaga pela revisão e pela tela de edição, com confirmação', async ({
    page,
    admin,
    createUser,
    browser,
  }) => {
    void admin;
    const author = await createUser();
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);

    // Um lugar, apagado pela revisão.
    await authorPage.goto('/novo-lugar');
    const spot = `Lugar ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do lugar').fill(spot);
    await confirmLocation(authorPage);
    await authorPage.getByRole('checkbox', { name: 'Street' }).click();
    await authorPage.getByRole('button', { name: 'Adicionar lugar' }).click();
    await expect(toasts(authorPage)).toContainText('Lugar adicionado!');

    await page.goto('/moderacao');
    await page
      .getByRole('listitem')
      .filter({ hasText: spot })
      .getByRole('link', { name: new RegExp(spot) })
      .click();
    await page.getByRole('button', { name: 'Apagar lugar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/revisao\//);
    await page.getByRole('button', { name: 'Apagar lugar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar lugar' }).click();
    await expect(page).toHaveURL(/\/moderacao$/);
    await expect(toasts(page)).toContainText('Lugar apagado.');
    await expect(page.getByText(spot)).toHaveCount(0);

    // Um grupo, apagado pela tela de edição da moderação.
    await authorPage.goto('/novo-grupo');
    const group = `Grupo ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do grupo').fill(group);
    await confirmLocation(authorPage);
    await authorPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(authorPage).toHaveURL(/\/grupo\//);
    const url = authorPage.url();

    await page.goto(url);
    await page.getByRole('link', { name: 'Editar como moderação' }).click();
    await page.getByRole('region', { name: 'Moderação' }).getByRole('button', { name: 'Apagar grupo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar grupo' }).click();
    await expect(toasts(page)).toContainText('Grupo apagado. Quem criou foi avisado.');

    await authorPage.goto(url);
    await expect(authorPage.getByRole('heading', { name: 'Grupo não encontrado' })).toBeVisible();

    // Quem criou é avisado das exclusões (sem link: não há mais página).
    await authorPage.goto('/avisos');
    await expect(authorPage.getByText(`A moderação apagou seu lugar “${spot}”.`)).toBeVisible();
    const deletedGroup = authorPage.getByRole('listitem').filter({ hasText: `A moderação apagou seu grupo “${group}”.` });
    await expect(deletedGroup).toBeVisible();
    await expect(deletedGroup.getByRole('link')).toHaveCount(0);
  });
});
