import type { Page } from '@playwright/test';

import type { Locator } from '@playwright/test';

import { createTipKey } from '../../src/lib/create-tip';
import { EMPTY_POINT, expect, goToSection, openOnMap, rightClickOnMap, sql, test, toasts, touchHoldOnMap } from './fixtures';

/** Abre o filtro de modalidade (cartão ou painel, conforme a tela) e escolhe uma. */
async function chooseModality(page: Page, name: string) {
  await page.getByRole('button', { name: /^(Filtrar por modalidade|Modalidade: .+)$/ }).click();
  await page.getByRole('radio', { name, exact: true }).click();
}

test.describe('Mapa', () => {
  test('abre um lugar pela busca sem acento, com detalhes e rota @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/');
    const search = page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' });
    await search.fill('aterro do flamengo');
    await expect(page.getByRole('listbox', { name: 'Resultados' }).getByRole('option')).toHaveCount(1);
    await search.press('Enter');

    const sheet = page.getByRole('region', { name: 'Aterro do Flamengo' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Ciclovia longa à beira-mar.')).toBeVisible();
    await expect(sheet.getByText('Velocidade')).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Como chegar' })).toHaveAttribute(
      'href',
      /google\.com\/maps\/dir\/\?api=1&destination=-22\.929,-43\.172/,
    );
    await expect(page.getByRole('button', { name: 'Lugar: Aterro do Flamengo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('clicar no pino abre o grupo e leva à página dele', async ({ page, member, context }) => {
    void member;
    // Perto do Aterro, para os pinos começarem à vista.
    await context.setGeolocation({ latitude: -22.9335, longitude: -43.1745 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Grupo: Slalom Aterro' }).click();
    const sheet = page.getByRole('region', { name: 'Slalom Aterro' });
    await expect(sheet.getByText(/Rio de Janeiro · \d+ participantes?/)).toBeVisible();
    await sheet.getByRole('link', { name: 'Ver grupo' }).click();
    await expect(page).toHaveURL(/\/grupo\/10000000-0000-4000-8000-000000000002$/);
    await expect(page.getByRole('heading', { name: 'Slalom Aterro', level: 2 })).toBeVisible();
  });

  test('filtros mostram só o tipo e a modalidade escolhidos', async ({ page, member, context }) => {
    void member;
    // Perto do Aterro: só os pinos à vista ficam na página.
    await context.setGeolocation({ latitude: -22.9335, longitude: -43.1745 });
    await page.goto('/');
    const spot = page.getByRole('button', { name: 'Lugar: Aterro do Flamengo' });
    const group = page.getByRole('button', { name: 'Grupo: Slalom Aterro' });
    await expect(spot).toBeVisible();
    await expect(group).toBeVisible();

    await page.getByRole('button', { name: 'Grupos', exact: true }).click();
    await expect(spot).toBeHidden();
    await expect(group).toBeVisible();

    await chooseModality(page, 'Velocidade');
    await expect(spot).toBeVisible();
    await expect(group).toBeHidden();

    await chooseModality(page, 'Hockey');
    await expect(page.getByText('Nada com esse filtro ainda.')).toBeVisible();
    await page.getByRole('button', { name: 'Ver tudo' }).click();
    await expect(spot).toBeVisible();
    await expect(group).toBeVisible();
  });

  test('cada pino mostra a distância; afastar agrupa e aproximar separa', async ({
    page,
    member,
    isMobile,
    context,
  }) => {
    void member;
    // Os botões de zoom só existem com mouse; no toque é a pinça.
    test.skip(isMobile, 'sem botões de zoom no toque');
    // Perto do Aterro: só os pinos à vista ficam na página.
    await context.setGeolocation({ latitude: -22.9335, longitude: -43.1745 });
    await page.goto('/');
    const spot = page.getByRole('button', { name: /^Lugar: Aterro do Flamengo, a \d+(,\d)? (m|km)$/ });
    await expect(spot).toBeVisible();
    await expect(spot).toContainText(/\d+(,\d)? (m|km)/);

    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Afastar' }).click();
    await expect(page.getByRole('button', { name: /itens aqui: .*lugar/ }).first()).toBeVisible();
    await expect(spot).toBeHidden();

    // "Aproximar" exato: as bolhas também terminam com "Aproximar".
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Aproximar', exact: true }).click();
    await expect(spot).toBeVisible();
  });

  test('tocar num grupo de pinos aproxima o mapa', async ({ page, member, isMobile, context }) => {
    void member;
    test.skip(isMobile, 'sem botões de zoom no toque');
    // Perto do Aterro: só os pinos à vista ficam na página.
    await context.setGeolocation({ latitude: -22.9335, longitude: -43.1745 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Lugar: Aterro do Flamengo/ })).toBeVisible();
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Afastar' }).click();
    const clusters = page.getByRole('button', { name: /itens aqui/ });
    await expect(clusters.first()).toBeVisible();
    // Outros testes criam itens ao mesmo tempo; o que importa é que a bolha tocada se desfaz.
    const label = (await clusters.first().getAttribute('aria-label'))!;
    await clusters.first().click();
    await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  });

  test('itens no mesmo ponto viram uma bolha que abre a lista', async ({ page, member }) => {
    // Um ponto só deste teste (os testes rodam em paralelo).
    const latitude = -22.85 - Math.random() * 0.05;
    const longitude = -43.3 - Math.random() * 0.05;
    const tag = Date.now().toString().slice(-6);
    await sql`insert into public.spots (name, latitude, longitude, modalities, created_by, status) values
      (${`Pista ${tag} A`}, ${latitude}, ${longitude}, '{street}', ${member.id}, 'approved'),
      (${`Pista ${tag} B`}, ${latitude}, ${longitude}, '{park}', ${member.id}, 'approved')`;
    try {
      await page.goto(`/?lat=${latitude}&lng=${longitude}`);
      const stack = page.getByRole('button', { name: '2 itens no mesmo ponto: 2 lugares. Ver a lista' });
      await stack.click();
      const list = page.getByRole('region', { name: '2 itens neste ponto' });
      await list.getByRole('button', { name: new RegExp(`Pista ${tag} B`) }).click();
      await expect(page.getByRole('region', { name: `Pista ${tag} B` })).toBeVisible();
      // O escolhido sai da bolha e aparece sozinho.
      await expect(page.getByRole('button', { name: new RegExp(`^Lugar: Pista ${tag} A`) })).toBeVisible();
    } finally {
      await sql`delete from public.spots where name like ${`Pista ${tag} %`}`;
    }
  });

  test('pinos quase no mesmo lugar não se escondem: viram a lista', async ({ page, member }) => {
    // Um ponto só deste teste (os testes rodam em paralelo), com 3 lugares: o nome da bolha não se confunde com a
    // de outro teste. Cada lugar fica uns 4 m ao norte do anterior.
    const latitude = -22.6 - Math.random() * 0.05;
    const longitude = -43.3 - Math.random() * 0.05;
    const tag = Date.now().toString().slice(-6);
    await sql`insert into public.spots (name, latitude, longitude, modalities, created_by, status) values
      (${`Quadra ${tag} A`}, ${latitude}, ${longitude}, '{street}', ${member.id}, 'approved'),
      (${`Quadra ${tag} B`}, ${latitude + 0.00004}, ${longitude}, '{park}', ${member.id}, 'approved'),
      (${`Quadra ${tag} C`}, ${latitude + 0.00008}, ${longitude}, '{park}', ${member.id}, 'approved')`;
    try {
      await page.goto(`/?lat=${latitude}&lng=${longitude}`);
      // Nenhum dos dois fica escondido atrás do outro: a bolha os reúne.
      await expect(page.getByRole('button', { name: new RegExp(`^Lugar: Quadra ${tag}`) })).toHaveCount(0);
      await page.getByRole('button', { name: '3 itens no mesmo ponto: 3 lugares. Ver a lista' }).click();
      const list = page.getByRole('region', { name: '3 itens neste ponto' });
      await expect(list.getByText('Estão muito perto uns dos outros no mapa.')).toBeVisible();
      await list.getByRole('button', { name: new RegExp(`Quadra ${tag} A`) }).click();
      await expect(page.getByRole('region', { name: `Quadra ${tag} A` })).toBeVisible();
    } finally {
      await sql`delete from public.spots where name like ${`Quadra ${tag} %`}`;
    }
  });

  test('longe de tudo, oferece o mais próximo', async ({ page, member, context }) => {
    void member;
    await context.setGeolocation({ latitude: -3.119, longitude: -60.0217 }); // Manaus
    await page.goto('/');
    await expect(page.getByText('Nada por aqui ainda.')).toBeVisible();
    await page.getByRole('button', { name: 'Ver o mais próximo' }).click();
    await expect(page.getByRole('link', { name: 'Como chegar' })).toBeVisible();
    await expect(page.getByText('Nada por aqui ainda.')).toBeHidden();
  });

  test('item ainda em moderação aparece sem nenhum aviso de análise', async ({ page, member }) => {
    void member;
    await page.goto('/');
    const sheet = await openOnMap(page, 'Iniciantes BH');
    await expect(sheet.getByRole('heading', { name: 'Iniciantes BH' })).toBeVisible();
    await expect(sheet.getByText(/análise|moderação/i)).toHaveCount(0);
  });
  test('trocar de aba e voltar: o mapa continua onde estava', async ({ page, member }) => {
    void member;
    // Um ponto sem nada por perto; sem a memória, a volta abriria na localização (Copacabana, cheia de pinos).
    await page.goto(`/?lat=${EMPTY_POINT.latitude}&lng=${EMPTY_POINT.longitude}`);
    await expect(page.getByText('Nada por aqui ainda.')).toBeVisible();

    await goToSection(page, 'Lugares');
    await expect(page).toHaveURL(/\/lugares$/);
    await goToSection(page, 'Mapa');
    await expect(page.getByText('Nada por aqui ainda.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Lugar: Aterro do Flamengo/ })).toHaveCount(0);
  });

  test('trocar de aba e voltar: o zoom também', async ({ page, member, isMobile }) => {
    void member;
    test.skip(isMobile, 'sem botões de zoom no toque');
    await page.goto('/?lat=-22.929&lng=-43.172');
    const aterro = page.getByRole('button', { name: /^Lugar: Aterro do Flamengo/ });
    await expect(aterro).toBeVisible();
    // Afastando, os pinos viram bolhas.
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Afastar' }).click();
    await expect(aterro).toBeHidden();
    await expect(page.getByRole('button', { name: /itens aqui/ }).first()).toBeVisible();

    await goToSection(page, 'Perfil');
    await goToSection(page, 'Mapa');
    await expect(page.getByRole('button', { name: /itens aqui/ }).first()).toBeVisible();
    await expect(aterro).toBeHidden();
  });

  test('os filtros do mapa ficam numa linha só; no celular, o dedo rola a fileira', async ({
    page,
    member,
    isMobile,
    browserName,
  }) => {
    void member;
    await page.goto('/');
    const row = page.getByRole('group', { name: 'Filtros do mapa' });
    const chips = row.getByRole('button');
    await expect(chips.first()).toBeVisible();
    const tops = await Promise.all((await chips.all()).map(async (chip) => Math.round((await chip.boundingBox())!.y)));
    expect(new Set(tops).size).toBe(1);

    if (isMobile && browserName === 'chromium') {
      // Não cabe tudo: a fileira rola, sem a página inteira ir para o lado.
      const modality = page.getByRole('button', { name: 'Filtrar por modalidade' });
      const viewport = page.viewportSize()!;
      expect((await modality.boundingBox())!.x + (await modality.boundingBox())!.width).toBeGreaterThan(viewport.width);
      // Arrastar com o dedo começando num chip (a fileira deixa o toque passar para o mapa nos vãos).
      const start = (await chips.nth(1).boundingBox())!;
      const y = start.y + start.height / 2;
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x + 20, y }] });
      for (let dx = 20; dx <= 200; dx += 20)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + 20 - dx, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(() => row.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
      await expect.poll(async () => {
        const box = (await modality.boundingBox())!;
        return box.x + box.width <= viewport.width;
      }).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      // E o chip rolado continua funcionando.
      await modality.click();
      await expect(page.getByRole('dialog', { name: 'Filtrar por modalidade' })).toBeVisible();
    }
  });

  test.describe('criar direto no mapa', () => {
    const emptySpot = `/?lat=${EMPTY_POINT.latitude}&lng=${EMPTY_POINT.longitude}`;
    const marker = (page: Page) => page.getByRole('img', { name: 'Ponto marcado' });

    /** A caixa (ou painel) de escolha e o pino marcado não se sobrepõem. */
    async function expectApart(chooser: Locator, pin: Locator) {
      await expect
        .poll(async () => {
          const [a, b] = [(await chooser.boundingBox())!, (await pin.boundingBox())!];
          const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          return overlapX <= 0 || overlapY <= 0;
        })
        .toBe(true);
    }

    test('segurar o dedo num ponto vazio cria um lugar já marcado ali @smoke', async ({ page, member }) => {
      await page.goto(emptySpot);
      const menu = await touchHoldOnMap(page);
      await expect(menu.getByText('No ponto que você marcou no mapa.')).toBeVisible();
      await expect(marker(page)).toBeVisible();

      await menu.getByRole('button', { name: 'Novo lugar' }).click();
      await expect(page).toHaveURL(/\/novo-lugar\?lat=-?[\d.]+&lng=-?[\d.]+$/);
      await expect(page.getByRole('button', { name: 'Local marcado' })).toBeVisible();

      const name = `Segurado ${Date.now().toString().slice(-6)}`;
      try {
        await page.getByLabel('Nome do lugar').fill(name);
        await page.getByRole('checkbox', { name: 'Park' }).click();
        await page.getByRole('button', { name: 'Adicionar lugar' }).click();
        await expect(toasts(page)).toContainText('Lugar adicionado!');
        // No ponto segurado (o mapa abriu perto dele).
        const [spot] = await sql<{ latitude: number; longitude: number }[]>`
          select latitude, longitude from public.spots where name = ${name} and created_by = ${member.id}`;
        expect(Math.abs(spot.latitude - EMPTY_POINT.latitude)).toBeLessThan(0.01);
        expect(Math.abs(spot.longitude - EMPTY_POINT.longitude)).toBeLessThan(0.01);
      } finally {
        await sql`delete from public.spots where name = ${name}`;
      }
    });

    test('com o dedo de verdade: soltar depois de segurar não fecha a escolha', async ({
      page,
      member,
      browserName,
      isMobile,
    }) => {
      void member;
      test.skip(!isMobile || browserName !== 'chromium', 'toque de verdade só pelo CDP do Chromium');
      await page.goto(emptySpot);
      const map = page.getByRole('region', { name: 'Mapa' });
      const menu = page.getByRole('dialog', { name: 'O que vamos criar?' });
      const cdp = await page.context().newCDPSession(page);
      await expect(async () => {
        const box = (await map.boundingBox())!;
        const touchPoints = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
        try {
          await expect(menu).toBeVisible({ timeout: 1500 });
        } finally {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
      }).toPass();
      // O clique que o navegador gera ao soltar o dedo não pode fechar o que acabou de abrir.
      await menu.getByRole('button', { name: 'Novo evento' }).click();
      await expect(page).toHaveURL(/\/novo-evento\?lat=-?[\d.]+&lng=-?[\d.]+$/);
      await expect(page.getByRole('button', { name: 'Local marcado' })).toBeVisible();
    });

    test('no celular, o pino marcado perto da base sobe e fica acima do painel', async ({ page, member, isMobile }) => {
      void member;
      test.skip(!isMobile, 'no computador a escolha é uma caixinha ao lado do pino');
      await page.goto(emptySpot);
      const menu = await touchHoldOnMap(page, 0.85);
      await expectApart(menu, marker(page));
    });

    test('no computador, o botão direito abre a escolha ao lado do pino, sem cobri-lo', async ({
      page,
      member,
      isMobile,
    }) => {
      void member;
      test.skip(isMobile, 'sem botão direito no celular');
      await page.goto(emptySpot);
      const menu = await rightClickOnMap(page);
      await expect(menu.getByText('No ponto que você marcou no mapa.')).toBeVisible();
      await expectApart(menu, marker(page));
      // O teclado já está na escolha.
      await expect(menu.getByRole('button', { name: 'Novo lugar' })).toBeFocused();

      // Clicar no mapa fecha; Esc também.
      const box = (await page.getByRole('region', { name: 'Mapa' }).boundingBox())!;
      await page.mouse.click(box.x + box.width - 100, box.y + box.height - 100);
      await expect(menu).toBeHidden();
      await expect(marker(page)).toHaveCount(0);
      await rightClickOnMap(page);
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(marker(page)).toHaveCount(0);
    });

    test('no computador, Criar liga a mira: clicar no mapa marca o ponto', async ({ page, member, isMobile }) => {
      void member;
      test.skip(isMobile, 'Criar fica na barra lateral do computador');
      await page.goto(emptySpot);
      const criar = page.getByRole('button', { name: 'Criar' });
      await criar.click();
      await expect(criar).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('Clique no mapa onde fica.')).toBeVisible();

      // Esc sai do modo sem marcar nada.
      await page.keyboard.press('Escape');
      await expect(page.getByText('Clique no mapa onde fica.')).toBeHidden();
      await expect(criar).toHaveAttribute('aria-pressed', 'false');

      await criar.click();
      const map = page.getByRole('region', { name: 'Mapa' });
      const menu = page.getByRole('dialog', { name: 'O que vamos criar?' });
      const box = (await map.boundingBox())!;
      await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2);
      await expect(menu.getByText('No ponto que você marcou no mapa.')).toBeVisible();
      await expect(page.getByText('Clique no mapa onde fica.')).toBeHidden();
      await expectApart(menu, marker(page));
      await menu.getByRole('button', { name: 'Novo grupo' }).click();
      await expect(page).toHaveURL(/\/novo-grupo\?lat=-?[\d.]+&lng=-?[\d.]+$/);
      await expect(page.getByRole('button', { name: 'Local marcado' })).toBeVisible();
    });

    test('no computador, Criar de outra tela leva ao mapa; Pular cria sem marcar', async ({
      page,
      member,
      isMobile,
    }) => {
      void member;
      test.skip(isMobile, 'Criar fica na barra lateral do computador');
      await page.goto('/comunidade');
      await page.getByRole('button', { name: 'Criar' }).click();
      await expect(page.getByText('Clique no mapa onde fica.')).toBeVisible();
      await page.getByRole('button', { name: 'Pular' }).click();
      const menu = page.getByRole('dialog', { name: 'O que vamos criar?' });
      await expect(menu.getByText('Coloque no mapa para a galera achar.')).toBeVisible();
      await menu.getByRole('button', { name: 'Novo evento' }).click();
      await expect(page).toHaveURL(/\/novo-evento$/);
      await expect(page.getByRole('button', { name: 'Marcar no mapa' })).toBeVisible();
    });

    test('a dica aparece junto com "Nada por aqui", para cada conta, até Entendi', async ({ page, member }) => {
      // Esta conta ainda não viu a dica; outra conta no mesmo navegador já viu (não conta para esta).
      await page.addInitScript(
        ([mine, other]) => {
          localStorage.removeItem(mine);
          localStorage.setItem(other, '1');
        },
        [createTipKey(member.id), createTipKey('outra-conta')] as const,
      );
      await page.goto(emptySpot);
      const tip = page.getByRole('note').filter({ hasText: /(Toque e segure|botão direito) no mapa/ });
      await expect(tip).toBeVisible();
      await expect(page.getByText('Nada por aqui ainda.')).toBeVisible();

      // Abrir a escolha não basta para a dica sumir de vez.
      await touchHoldOnMap(page);
      await expect(tip).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(tip).toBeVisible();

      await tip.getByRole('button', { name: 'Entendi' }).click();
      await expect(tip).toBeHidden();
      expect(await page.evaluate((key) => localStorage.getItem(key), createTipKey(member.id))).toBe('1');
    });

    test('no celular, os créditos do mapa (ⓘ) sobem acima dos avisos da base', async ({ page, member, isMobile }) => {
      test.skip(!isMobile, 'no computador os avisos ficam no painel lateral');
      await page.addInitScript((key) => localStorage.removeItem(key), createTipKey(member.id));
      await page.goto(emptySpot);
      const tip = page.getByRole('note').filter({ hasText: 'Toque e segure no mapa' });
      const nothingHere = page.getByText('Nada por aqui ainda.');
      await expect(tip).toBeVisible();
      await expect(nothingHere).toBeVisible();

      // O ⓘ do MapLibre é o resumo (summary) de um quadro que abre; o nome vem do aria-label.
      const credits = page.getByLabel('Mostrar créditos do mapa');
      await expectApart(credits, tip);
      await expectApart(credits, nothingHere);

      // Alinhado com os avisos: mesma borda direita e o mesmo espaço de 8px que há entre um aviso e outro.
      // No celular e num tablet (onde os avisos ficam centralizados, com largura máxima).
      const topNotice = page.getByText('Nada por aqui ainda.').locator('..');
      const aligned = async () => {
        const [info, bar] = [(await credits.boundingBox())!, (await topNotice.boundingBox())!];
        return [Math.round(info.x + info.width - (bar.x + bar.width)), Math.round(bar.y - (info.y + info.height))];
      };
      await expect.poll(aligned).toEqual([0, 8]);
      const phone = page.viewportSize()!;
      await page.setViewportSize({ width: 900, height: phone.height });
      await expect.poll(aligned).toEqual([0, 8]);
      await page.setViewportSize(phone);

      const top = async () => (await credits.boundingBox())!.y;
      const withTip = await top();

      // Sem a dica, a pilha da base encolhe e o ⓘ desce junto, ainda acima do outro aviso.
      await tip.getByRole('button', { name: 'Entendi' }).click();
      await expect.poll(top).toBeGreaterThan(withTip);
      await expectApart(credits, nothingHere);
      // E continua clicável: o clique falharia se algo estivesse por cima. Abre o quadro dos créditos.
      await credits.click();
      await expect(credits.locator('..')).toHaveAttribute('open', '');
    });

    test('criar algo marcado no mapa também tira a dica', async ({ page, member }) => {
      await page.addInitScript((key) => localStorage.removeItem(key), createTipKey(member.id));
      await page.goto(emptySpot);
      await (await touchHoldOnMap(page)).getByRole('button', { name: 'Novo grupo' }).click();
      const name = `Dica ${Date.now().toString().slice(-6)}`;
      try {
        await page.getByLabel('Nome do grupo').fill(name);
        await page.getByLabel('Cidade').fill('Rio de Janeiro');
        await page.getByRole('button', { name: 'Criar grupo' }).click();
        await expect(toasts(page)).toContainText('Grupo criado!');
        expect(await page.evaluate((key) => localStorage.getItem(key), createTipKey(member.id))).toBe('1');
      } finally {
        await sql`delete from public.groups where name = ${name}`;
      }
    });
  });
});
