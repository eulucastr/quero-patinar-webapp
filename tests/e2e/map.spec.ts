import type { Page } from '@playwright/test';

import { expect, openOnMap, sql, test } from './fixtures';

/** Abre o filtro de modalidade (cartão ou painel, conforme a tela) e escolhe uma. */
async function chooseModality(page: Page, name: string) {
  await page.getByRole('button', { name: /^(Filtrar por modalidade|Modalidade: .+)$/ }).click();
  await page.getByRole('radio', { name, exact: true }).click();
}

test.describe('Mapa', () => {
  test('abre um pico pela busca sem acento, com detalhes e rota @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/');
    const search = page.getByRole('combobox', { name: 'Buscar picos, grupos e eventos' });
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
    await expect(page.getByRole('button', { name: 'Pico: Aterro do Flamengo' })).toHaveAttribute(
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
    const spot = page.getByRole('button', { name: 'Pico: Aterro do Flamengo' });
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
    const spot = page.getByRole('button', { name: /^Pico: Aterro do Flamengo, a \d+(,\d)? (m|km)$/ });
    await expect(spot).toBeVisible();
    await expect(spot).toContainText(/\d+(,\d)? (m|km)/);

    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Afastar' }).click();
    await expect(page.getByRole('button', { name: /itens aqui: .*pico/ }).first()).toBeVisible();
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
    await expect(page.getByRole('button', { name: /^Pico: Aterro do Flamengo/ })).toBeVisible();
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
      const stack = page.getByRole('button', { name: '2 itens no mesmo lugar: 2 picos. Ver a lista' });
      await stack.click();
      const list = page.getByRole('region', { name: '2 itens neste lugar' });
      await list.getByRole('button', { name: new RegExp(`Pista ${tag} B`) }).click();
      await expect(page.getByRole('region', { name: `Pista ${tag} B` })).toBeVisible();
      // O escolhido sai da bolha e aparece sozinho.
      await expect(page.getByRole('button', { name: new RegExp(`^Pico: Pista ${tag} A`) })).toBeVisible();
    } finally {
      await sql`delete from public.spots where name like ${`Pista ${tag} %`}`;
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
});
