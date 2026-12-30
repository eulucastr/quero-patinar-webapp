import type { Page } from '@playwright/test';

import { confirmLocation, expect, signIn, test, toasts } from './fixtures';

/** Amanhã no fuso dos testes (America/Sao_Paulo), no formato do campo de data. */
function tomorrow() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + 86_400_000));
}

async function fillEvent(page: Page, title: string, { start = '19:00', end = '' } = {}) {
  await page.getByLabel('Nome do evento').fill(title);
  await page.getByLabel('Dia').fill(tomorrow());
  await page.getByLabel('Começa').fill(start);
  if (end) await page.getByLabel('Termina (opcional)').fill(end);
  await confirmLocation(page);
  await page.getByLabel('Ponto de encontro (opcional)').fill('Em frente ao quiosque');
  await page.getByRole('checkbox', { name: 'Passeio' }).click();
}

test.describe('Eventos', () => {
  test('qualquer pessoa cria, edita e apaga um evento @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/novo-evento');

    // Sem grupos para administrar, a escolha de grupo nem aparece.
    await expect(page.getByRole('radiogroup', { name: 'Evento de um grupo (opcional)' })).toHaveCount(0);

    // Validação: foco vai para o primeiro erro.
    await page.getByRole('button', { name: 'Criar evento' }).click();
    await expect(page.getByText('Use pelo menos 3 letras.')).toBeVisible();
    await expect(page.getByText('Escolha o dia.')).toBeVisible();
    await expect(page.getByText('Marque o ponto de encontro no mapa.')).toBeVisible();
    await expect(page.getByLabel('Nome do evento')).toBeFocused();

    const title = `Rolê ${Date.now().toString().slice(-6)}`;
    await fillEvent(page, title, { start: '22:00', end: '01:00' });
    await page.getByRole('button', { name: 'Criar evento' }).click();

    await expect(page).toHaveURL(/\/evento\//);
    await expect(toasts(page)).toContainText('Evento criado!');
    await expect(page.getByRole('heading', { name: title, level: 2 })).toBeVisible();
    // Término antes do início atravessa a meia-noite.
    // Quando e onde em destaque: dia, horário com duração e o ponto de encontro.
    await expect(page.getByText('Amanhã', { exact: true })).toBeVisible();
    await expect(page.getByText('22:00 – 01:00')).toBeVisible();
    await expect(page.getByText('· 3 h')).toBeVisible();
    await expect(page.getByText('Em frente ao quiosque', { exact: true })).toBeVisible();
    await expect(page.getByText(/análise/i)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Quem vai (1)' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'organiza' })).toContainText(member.name);

    await page.getByRole('link', { name: 'Editar evento' }).click();
    await page.getByLabel('Descrição (opcional)').fill('Levem lanterna.');
    await page.getByRole('button', { name: 'Salvar' }).click();
    // Salvar volta sozinho para a página do evento: espera terminar antes de ir para outra tela.
    await expect(page).toHaveURL(/\/evento\/[^/]+$/);
    await expect(page.getByText('Levem lanterna.')).toBeVisible();
    await expect(toasts(page)).toContainText('Alterações salvas.');

    // Aparece na lista, no dia certo.
    await page.goto('/eventos');
    const day = page.getByRole('region', { name: 'Amanhã' });
    await expect(day.getByRole('link', { name: new RegExp(title) })).toBeVisible();
    await day.getByRole('link', { name: new RegExp(title) }).click();

    await page.getByRole('button', { name: 'Apagar evento' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar evento' }).click();
    await expect(toasts(page)).toContainText('Evento apagado.');
    // O app volta sozinho para a lista (de onde o evento foi aberto); navegar junto cancelaria uma das idas.
    await expect(page).toHaveURL(/\/eventos$/);
    await expect(page.getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
  });

  test('quem administra um grupo liga o evento a ele; outra pessoa confirma presença', async ({
    browser,
    createUser,
  }) => {
    const owner = await createUser({ name: 'Dona do Grupo' });
    const guest = await createUser({ name: 'Convidada' });

    // Grupo da dona.
    const ownerPage = await (await browser.newContext()).newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto('/novo-grupo');
    const group = `Grupo ${Date.now().toString().slice(-6)}`;
    await ownerPage.getByLabel('Nome do grupo').fill(group);
    await confirmLocation(ownerPage);
    await ownerPage.getByRole('button', { name: 'Criar grupo' }).click();
    await expect(ownerPage).toHaveURL(/\/grupo\//);
    const groupUrl = ownerPage.url();

    // Pela página do grupo, o formulário já vem com o grupo escolhido.
    await ownerPage.getByRole('link', { name: 'Criar evento do grupo' }).click();
    const groups = ownerPage.getByRole('radiogroup', { name: 'Evento de um grupo (opcional)' });
    await expect(groups.getByRole('radio')).toHaveText(['Nenhum', group]);
    await expect(groups.getByRole('radio', { name: group })).toHaveAttribute('aria-checked', 'true');

    const title = `Treino ${Date.now().toString().slice(-6)}`;
    await fillEvent(ownerPage, title);
    await ownerPage.getByRole('button', { name: 'Criar evento' }).click();
    await expect(ownerPage).toHaveURL(/\/evento\//);
    const eventUrl = ownerPage.url();
    await expect(ownerPage.getByRole('link', { name: new RegExp(`Evento do grupo\\s*${group}`) })).toBeVisible();

    await ownerPage.goto(groupUrl);
    await expect(ownerPage.getByRole('link', { name: new RegExp(title) })).toBeVisible();

    // A convidada não administra grupo nenhum: não vê a escolha de grupo.
    const guestContext = await browser.newContext();
    // Registra o que seria compartilhado (o compartilhamento do sistema não existe em todo navegador de teste).
    await guestContext.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: (data: ShareData) => {
          (window as unknown as { shared: ShareData }).shared = data;
          return Promise.resolve();
        },
      });
    });
    const guestPage = await guestContext.newPage();
    await signIn(guestPage, guest);
    await guestPage.goto('/novo-evento');
    await expect(guestPage.getByLabel('Nome do evento')).toBeVisible();
    await expect(guestPage.getByRole('radiogroup', { name: 'Evento de um grupo (opcional)' })).toHaveCount(0);

    // Nem pelo link do grupo de outra pessoa.
    await guestPage.goto(`/novo-evento?grupo=${groupUrl.split('/').pop()}`);
    await expect(guestPage.getByRole('radiogroup', { name: 'Evento de um grupo (opcional)' })).toHaveCount(0);

    await guestPage.goto(eventUrl);
    await expect(guestPage.getByRole('link', { name: 'Editar evento' })).toHaveCount(0);
    await guestPage.getByRole('button', { name: 'Eu vou' }).click();
    await expect(toasts(guestPage)).toContainText('Presença confirmada. Até lá!');
    await expect(guestPage.getByRole('heading', { name: 'Quem vai (2)' })).toBeVisible();
    await expect(guestPage.getByRole('listitem').filter({ hasText: 'Convidada' })).toBeVisible();

    await guestPage.getByRole('button', { name: 'Compartilhar' }).click();
    await expect
      .poll(() => guestPage.evaluate(() => (window as unknown as { shared?: ShareData }).shared?.url))
      .toBe(eventUrl);

    // "Eu vou" na lista.
    await guestPage.goto('/eventos');
    await guestPage.getByRole('button', { name: 'Eu vou' }).click();
    await expect(guestPage.getByRole('link', { name: new RegExp(title) })).toContainText('Você vai');

    await guestPage.getByRole('link', { name: new RegExp(title) }).click();
    await guestPage.getByRole('button', { name: 'Você vai', pressed: true }).click();
    await expect(toasts(guestPage)).toContainText('Presença cancelada.');
    await expect(guestPage.getByRole('heading', { name: 'Quem vai (1)' })).toBeVisible();
  });

  test('no mapa, o filtro Eventos mostra só eventos e abre o resumo', async ({ page, member, context }) => {
    void member;
    await context.setGeolocation({ latitude: -22.9335, longitude: -43.1745 });
    await page.goto('/');
    const spot = page.getByRole('button', { name: 'Lugar: Aterro do Flamengo' });
    const event = page.getByRole('button', { name: 'Evento: Treino de slalom no Aterro' });
    await expect(spot).toBeVisible();

    await page.getByRole('button', { name: 'Eventos', exact: true }).click();
    await expect(spot).toBeHidden();
    await event.click();
    const sheet = page.getByRole('region', { name: 'Treino de slalom no Aterro' });
    await expect(sheet).toContainText('Slalom Aterro');
    await sheet.getByRole('link', { name: 'Ver evento' }).click();
    await expect(page.getByRole('heading', { name: 'Treino de slalom no Aterro', level: 2 })).toBeVisible();
  });

  test('evento novo vai para a moderação', async ({ page, admin, createUser, browser }) => {
    void admin;
    const author = await createUser();
    const authorPage = await (await browser.newContext()).newPage();
    await signIn(authorPage, author);
    await authorPage.goto('/novo-evento');
    const title = `Aula ${Date.now().toString().slice(-6)}`;
    await fillEvent(authorPage, title);
    await authorPage.getByRole('button', { name: 'Criar evento' }).click();
    await expect(toasts(authorPage)).toContainText('Evento criado!');

    await page.goto('/moderacao');
    const card = page.getByRole('listitem').filter({ hasText: title });
    await expect(card).toContainText(`por @${author.username}`);
    await card.getByRole('link', { name: new RegExp(title) }).click();
    await expect(page.getByText('Evento · Pendente')).toBeVisible();
    await page.getByRole('button', { name: 'Aprovar' }).click();
    await expect(toasts(page)).toContainText(`${title}: aprovado.`);

    // Aprovar não gera aviso para quem criou.
    await authorPage.goto('/avisos');
    await expect(authorPage.getByRole('heading', { name: 'Nenhum aviso por enquanto' })).toBeVisible();
  });

  test('o local do evento aparece numa prévia do mapa, antes e depois de marcar', async ({ page, member }) => {
    void member;
    // Pelo caminho da aba Eventos (o mesmo formulário serve para grupos e lugares).
    await page.goto('/eventos');
    await page.getByRole('link', { name: 'Criar evento' }).first().click();
    await expect(page).toHaveURL(/\/novo-evento$/);

    // Antes: a região de quem cria, com o convite para escolher. Tocar na prévia abre o seletor.
    const invite = page.getByText(/(Toque|Clique) para escolher no mapa/);
    await expect(invite).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar no mapa' })).toBeVisible();
    await invite.click();
    const picker = page.getByRole('dialog', { name: 'Onde é o encontro' });
    await expect(picker).toBeVisible();
    await picker.getByRole('button', { name: 'Confirmar local' }).click();

    // Depois: o ponto marcado (o convite sai) e a linha oferece alterar.
    await expect(picker).toBeHidden();
    await expect(invite).toBeHidden();
    await expect(page.getByRole('button', { name: /^Local marcado/ })).toContainText('Alterar');
    await page.getByRole('button', { name: /^Local marcado/ }).click();
    await expect(picker).toBeVisible();
  });
});
