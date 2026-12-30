import { confirmLocation, expect, signIn, sql, test, toasts } from './fixtures';

/** Amanhã no fuso dos testes, no formato do campo de data. */
function tomorrow() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 86_400_000));
}

test.describe('Avisos', () => {
  test('recusado pela moderação: quem criou vê o número na aba e o aviso @smoke', async ({ page, admin, createUser, browser }) => {
    void admin;
    const author = await createUser({ name: 'Autora' });
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);
    await authorPage.goto('/novo-grupo');
    const name = `Grupo ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do grupo').fill(name);
    await confirmLocation(authorPage);
    await authorPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(authorPage).toHaveURL(/\/grupo\//);

    await page.goto('/moderacao');
    await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Recusar' }).click();
    await expect(toasts(page)).toContainText('recusado');

    await authorPage.goto('/comunidade');
    const tab = authorPage.getByRole('navigation', { name: 'Principal' }).filter({ visible: true }).getByRole('link', { name: /Avisos/ });
    await expect(tab).toHaveAccessibleName(/Avisos, 1 novo/);
    await tab.click();
    const item = authorPage.getByRole('listitem').filter({ hasText: `Seu grupo “${name}” foi recusado pela moderação.` });
    await expect(item).toBeVisible();
    // Abrir a aba marca como lido.
    await expect(tab).toHaveAccessibleName('Avisos');

    await item.getByRole('link').click();
    await expect(authorPage.getByText('Este grupo foi recusado pela moderação e não aparece para outras pessoas.')).toBeVisible();
  });

  test('sem conferir de tempos em tempos: o número de novos atualiza ao trocar de aba', async ({ page, member }) => {
    await page.goto('/comunidade');
    const tab = page.getByRole('navigation', { name: 'Principal' }).filter({ visible: true }).getByRole('link', { name: /Avisos/ });
    await expect(tab).toHaveAccessibleName('Avisos');

    // Chega um aviso: a aba só confere quando a pessoa troca de aba (ou abre o app de novo).
    await sql`insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name)
              values (${member.id}, 'photo_removed', 'profile', ${member.id}, ${member.name})`;
    await page.getByRole('navigation', { name: 'Principal' }).filter({ visible: true }).getByRole('link', { name: 'Eventos' }).click();
    await expect(tab).toHaveAccessibleName(/Avisos, 1 novo/);
    await tab.click();
    await expect(page.getByText('A moderação removeu sua foto de perfil.', { exact: false })).toBeVisible();
  });

  test('editado pela moderação: quem criou é avisado; aprovar não avisa', async ({ page, admin, createUser, browser }) => {
    void admin;
    const author = await createUser({ name: 'Autor' });
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);
    await authorPage.goto('/novo-grupo');
    const name = `Rolê ${Date.now().toString().slice(-6)}`;
    await authorPage.getByLabel('Nome do grupo').fill(name);
    await confirmLocation(authorPage);
    await authorPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(authorPage).toHaveURL(/\/grupo\//);
    const url = authorPage.url();

    await page.goto('/moderacao');
    await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Aprovar' }).click();
    await page.goto(url);
    await page.getByRole('link', { name: 'Editar como moderação' }).click();
    await page.getByLabel('Descrição (opcional)').fill('Corrigido pela moderação.');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Alterações salvas. Quem criou foi avisado.');

    await authorPage.goto('/avisos');
    const items = authorPage.getByRole('region', { name: 'Avisos recebidos' }).getByRole('listitem');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText(`A moderação editou seu grupo “${name}”.`);

    // Apagar um aviso.
    await items.first().getByRole('button', { name: 'Apagar aviso' }).click();
    await expect(authorPage.getByRole('heading', { name: 'Nenhum aviso por enquanto' })).toBeVisible();
  });

  test('evento novo do grupo avisa quem participa, menos quem criou', async ({ browser, createUser }) => {
    const owner = await createUser({ name: 'Dona' });
    const member = await createUser({ name: 'Participante' });
    const ownerPage = await (await browser.newContext()).newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto('/novo-grupo');
    const group = `Grupo ${Date.now().toString().slice(-6)}`;
    await ownerPage.getByLabel('Nome do grupo').fill(group);
    await confirmLocation(ownerPage);
    await ownerPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(ownerPage).toHaveURL(/\/grupo\//);
    const groupUrl = ownerPage.url();

    const memberPage = await (await browser.newContext()).newPage();
    await signIn(memberPage, member);
    await memberPage.goto(groupUrl);
    await memberPage.getByRole('button', { name: 'Participar' }).click();
    await expect(memberPage.getByRole('button', { name: 'Sair do grupo' })).toBeVisible();

    await ownerPage.getByRole('link', { name: 'Criar evento do grupo' }).click();
    const title = `Treino ${Date.now().toString().slice(-6)}`;
    await ownerPage.getByLabel('Nome do evento').fill(title);
    await ownerPage.getByLabel('Dia').fill(tomorrow());
    await ownerPage.getByLabel('Começa').fill('19:00');
    await confirmLocation(ownerPage);
    await ownerPage.getByRole('checkbox', { name: 'Passeio' }).click();
    await ownerPage.getByRole('button', { name: 'Criar evento' }).click();
    await expect(ownerPage).toHaveURL(/\/evento\//);

    await memberPage.goto('/avisos');
    const item = memberPage.getByRole('listitem').filter({ hasText: `Novo evento do grupo ${group}: “${title}”, amanhã às 19:00.` });
    await expect(item).toBeVisible();
    await item.getByRole('link').click();
    await expect(memberPage.getByRole('heading', { name: title, level: 2 })).toBeVisible();

    await ownerPage.goto('/avisos');
    await expect(ownerPage.getByText(`“${title}”`)).toHaveCount(0);
  });

  test('eventos perto: a pessoa escolhe o raio e recebe os que ficam dentro dele', async ({ page, member, createUser, browser }) => {
    void member;
    await page.goto('/avisos');
    await expect(page.getByText('A distância é medida a partir do seu CEP 22250-040')).toBeVisible();
    await page.getByRole('button', { name: 'Avisar eventos perto de mim' }).click();
    await page.getByRole('radio', { name: 'Até 25 km' }).click();
    await expect(page.getByRole('button', { name: 'Eventos perto de mim: Até 25 km' })).toBeVisible();

    // Outra pessoa cria um evento no centro do mapa dela (Copacabana, a poucos km do CEP de Botafogo).
    const other = await createUser();
    const otherPage = await (await browser.newContext()).newPage();
    await signIn(otherPage, other);
    await otherPage.goto('/novo-evento');
    const title = `Rolê ${Date.now().toString().slice(-6)}`;
    await otherPage.getByLabel('Nome do evento').fill(title);
    await otherPage.getByLabel('Dia').fill(tomorrow());
    await otherPage.getByLabel('Começa').fill('20:00');
    await confirmLocation(otherPage);
    await otherPage.getByRole('checkbox', { name: 'Passeio' }).click();
    await otherPage.getByRole('button', { name: 'Criar evento' }).click();
    await expect(otherPage).toHaveURL(/\/evento\//);

    await page.reload();
    await expect(
      page.getByRole('listitem').filter({ hasText: new RegExp(`Novo evento perto de você, a .+ do seu CEP: “${title}”`) }),
    ).toBeVisible();
  });
});
