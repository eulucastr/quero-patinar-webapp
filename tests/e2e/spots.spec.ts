import { confirmLocation, expect, goToSection, openOnMap, pickImage, profileStat, sql, test, toasts } from './fixtures';

test('adiciona um lugar com foto: validações, aviso e o lugar no mapa @smoke', async ({ page, member }) => {
  void member;
  // Formulário em branco (o caminho pelo mapa, já com o ponto marcado, está em map.spec).
  await page.goto('/novo-lugar');

  await page.getByRole('button', { name: 'Adicionar lugar' }).click();
  await expect(page.getByText('Use pelo menos 3 letras.')).toBeVisible();
  await expect(page.getByText('Marque o lugar no mapa.')).toBeVisible();
  // Modalidades são opcionais.
  await expect(page.getByText('Marque pelo menos uma.')).toHaveCount(0);

  const name = `Pista ${Date.now().toString().slice(-6)}`;
  await pickImage(page);
  await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
  await page.getByLabel('Nome do lugar').fill(name);
  await confirmLocation(page);
  await page.getByRole('checkbox', { name: 'Park' }).click();
  await page.getByLabel('Descrição (opcional)').fill('Rampas novas.');
  await page.getByRole('button', { name: 'Adicionar lugar' }).click();

  await expect(toasts(page)).toContainText('Lugar adicionado!');
  const sheet = await openOnMap(page, name);
  await expect(sheet.getByText(/análise/i)).toHaveCount(0);
  await expect(sheet.getByText('Rampas novas.')).toBeVisible();
  // A foto enviada carrega de verdade.
  await expect
    .poll(() =>
      sheet
        .getByRole('button', { name: `Ampliar: Foto de ${name}` })
        .locator('img')
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);

  await goToSection(page, 'Perfil');
  await expect(profileStat(page, 'Lugares')).toContainText('(1)');
});

test('um lugar pode ser salvo sem modalidade (só nome e local)', async ({ page, member }) => {
  void member;
  const name = `Praça ${Date.now().toString().slice(-6)}`;
  await page.goto('/novo-lugar');
  await expect(page.getByText('Modalidades (opcional)')).toBeVisible();
  await page.getByLabel('Nome do lugar').fill(name);
  await confirmLocation(page);
  await page.getByRole('button', { name: 'Adicionar lugar' }).click();
  await expect(toasts(page)).toContainText('Lugar adicionado!');
  // Depois de salvar, o app sai do formulário sozinho: espera isso antes de abrir outra página (no Firefox,
  // uma navegação por cima da outra é cancelada).
  await expect(page).not.toHaveURL(/\/novo-lugar/);
  const [spot] = await sql<{ id: string; modalities: string[] }[]>`select id, modalities from public.spots where name = ${name}`;
  try {
    expect(spot.modalities).toEqual([]);
    await page.goto(`/lugar/${spot.id}`);
    await expect(page.getByRole('region', { name: 'Sobre o lugar' }).getByText('Sem descrição.')).toBeVisible();
  } finally {
    await sql`delete from public.spots where id = ${spot.id}`;
  }
});

test('arquivo de imagem corrompido é recusado com uma explicação', async ({ page, member }) => {
  void member;
  await page.goto('/novo-lugar');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'quebrada.png', mimeType: 'image/png', buffer: Buffer.from('não é uma imagem') });
  await expect(page.getByRole('dialog', { name: 'Não deu para usar essa imagem' })).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('button', { name: 'Adicionar foto (opcional)' })).toBeVisible();
});

test('no seletor de local, dá para buscar por endereço ou CEP', async ({ page, member }) => {
  void member;
  await page.goto('/novo-lugar');
  await page.getByRole('button', { name: /Marcar no mapa/ }).click();
  const picker = page.getByRole('dialog', { name: 'Onde fica o lugar' });
  const field = picker.getByLabel('Endereço ou CEP');

  // Enter busca (e não envia o formulário do lugar por trás).
  await field.fill('Av. Atlântica');
  await field.press('Enter');
  const results = picker.getByRole('list', { name: 'Endereços encontrados' });
  await expect(results.getByRole('button')).toHaveText([
    'Avenida Atlântica, 1702, Copacabana, Rio de Janeiro',
    'Avenida Atlântica, Centro, Balneário Camboriú',
  ]);
  await results.getByRole('button', { name: /1702/ }).click();
  await expect(picker.getByText(/Mostrando Avenida Atlântica, 1702/)).toBeVisible();

  // CEP sozinho vai direto para a rua.
  await field.fill('22250-040');
  await picker.getByRole('button', { name: 'Buscar endereço' }).click();
  await expect(
    picker.getByText('Mostrando Praia de Botafogo, Botafogo, Rio de Janeiro – RJ', { exact: false }),
  ).toBeVisible();

  await field.fill('lugar que não existe');
  await field.press('Enter');
  await expect(picker.getByText(/Nada encontrado/)).toBeVisible();

  // Esc com texto no campo só limpa o campo.
  await field.press('Escape');
  await expect(picker).toBeVisible();

  await picker.getByRole('button', { name: 'Confirmar local' }).click();
  await expect(page.getByText('Local marcado')).toBeVisible();
});

test.describe('aba Lugares e favoritos', () => {
  test('abre em Todos; um favorito, mesmo longe, sobe para o topo ao voltar à aba e conta no perfil @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/');
    await goToSection(page, 'Lugares');
    await expect(page).toHaveURL(/\/lugares$/);
    const cards = page.getByRole('main').getByRole('listitem');
    // Posição de cada lugar na lista (outros testes criam lugares ao mesmo tempo: vale a ordem entre estes dois).
    const order = async () => {
      const texts = await cards.allTextContents();
      const at = (name: string) => texts.findIndex((text) => text.includes(name));
      return { aterro: at('Aterro do Flamengo'), marquise: at('Marquise do Ibirapuera') };
    };

    // Todos, do mais perto ao mais longe (sem favoritos ainda): o Aterro (Rio) antes da Marquise (São Paulo).
    await expect(page.getByRole('button', { name: 'Todos', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('link', { name: /Marquise do Ibirapuera/ })).toBeVisible();
    await expect.poll(async () => { const { aterro, marquise } = await order(); return aterro >= 0 && aterro < marquise; }).toBe(true);

    // Favoritar a Marquise, bem mais longe: o coração muda na hora, mas o card fica onde está (a lista não pula
    // enquanto a pessoa a usa).
    const before = await order();
    await page.getByRole('button', { name: 'Favoritar Marquise do Ibirapuera' }).click();
    await expect(toasts(page)).toContainText('Marquise do Ibirapuera está nos seus favoritos.');
    await expect(page.getByRole('button', { name: 'Tirar Marquise do Ibirapuera dos favoritos' })).toBeVisible();
    expect(await order()).toEqual(before);

    // Saindo da aba e voltando, ela vai para o topo, antes de tudo que está mais perto.
    await goToSection(page, 'Mapa');
    await goToSection(page, 'Lugares');
    await expect(cards.first()).toContainText('Marquise do Ibirapuera');
    await expect.poll(async () => (await order()).aterro).toBeGreaterThan(0);

    // Em Favoritos, só ela. Tirar dos favoritos ali também não faz o card sumir na hora.
    await page.getByRole('button', { name: 'Favoritos', exact: true }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Marquise do Ibirapuera');
    await page.getByRole('button', { name: 'Tirar Marquise do Ibirapuera dos favoritos' }).click();
    await expect(page.getByRole('button', { name: 'Favoritar Marquise do Ibirapuera' })).toBeVisible();
    await expect(cards).toHaveCount(1);

    // Recarregando, a lista acompanha: Favoritos de novo vazio (e o perfil conta zero).
    await page.reload();
    await page.getByRole('button', { name: 'Favoritos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Nenhum lugar favorito ainda' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver lugares perto de mim' }).click();
    await page.getByRole('button', { name: 'Favoritar Marquise do Ibirapuera' }).click();
    await expect(page.getByRole('button', { name: 'Tirar Marquise do Ibirapuera dos favoritos' })).toBeVisible();
    await goToSection(page, 'Perfil');
    await expect(profileStat(page, 'Lugares')).toContainText('(1)');
  });

  test('Favoritos vazio explica e leva de volta a Todos', async ({ page, member }) => {
    void member;
    await page.goto('/lugares');
    await page.getByRole('button', { name: 'Favoritos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Nenhum lugar favorito ainda' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver lugares perto de mim' }).click();
    await expect(page.getByRole('button', { name: 'Todos', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('link', { name: /Aterro do Flamengo/ })).toBeVisible();
  });

  test('a página do lugar: detalhes, rota, mapa e tirar dos favoritos com Desfazer', async ({ page, member }) => {
    const [aterro] = await sql<{ id: string }[]>`select id from public.spots where name = 'Aterro do Flamengo'`;
    await sql`insert into public.spot_favorites (spot_id, user_id) values (${aterro.id}, ${member.id})`;

    await page.goto('/lugares');
    await page.getByRole('link', { name: /Aterro do Flamengo/ }).click();
    await expect(page).toHaveURL(new RegExp(`/lugar/${aterro.id}$`));
    await expect(page.getByRole('heading', { name: 'Aterro do Flamengo', level: 2 })).toBeVisible();
    await expect(page.getByText('Ciclovia longa à beira-mar.')).toBeVisible();
    await expect(page.getByText('Velocidade')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Como chegar' })).toHaveAttribute(
      'href',
      /google\.com\/maps\/dir\/\?api=1&destination=-22\.929,-43\.172/,
    );
    await expect(page.getByRole('link', { name: 'Ver no mapa' })).toHaveAttribute('href', /lat=-22\.929&lng=-43\.172/);

    // Já é favorito: tirar, desfazer, e tirar de vez.
    await page.getByRole('button', { name: 'Nos seus favoritos' }).click();
    await expect(page.getByRole('button', { name: 'Favoritar', exact: true })).toBeVisible();
    await toasts(page).getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByRole('button', { name: 'Nos seus favoritos' })).toBeVisible();
    await page.getByRole('button', { name: 'Nos seus favoritos' }).click();
    await expect(page.getByRole('button', { name: 'Favoritar', exact: true })).toBeVisible();
    await expect
      .poll(async () => (await sql`select 1 from public.spot_favorites where user_id = ${member.id}`).length)
      .toBe(0);
  });

  test('no perfil, um lugar adicionado e favoritado conta uma vez só', async ({ page, member }) => {
    const name = `Orla ${Date.now().toString().slice(-6)}`;
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status)
      values (${name}, -22.97, -43.18, '{passeio}', ${member.id}, 'approved') returning id`;
    try {
      await page.goto('/perfil');
      await expect(profileStat(page, 'Lugares')).toContainText('(1)');
      await page.goto(`/lugar/${spot.id}`);
      await page.getByRole('button', { name: 'Favoritar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Nos seus favoritos' })).toBeVisible();
      // (No celular, as páginas internas não têm a barra de abas.)
      await page.goto('/perfil');
      await expect(profileStat(page, 'Lugares')).toContainText('(1)');
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
    }
  });

  test('no mapa, o painel do lugar favorita e leva à página dele', async ({ page, member }) => {
    void member;
    await page.goto('/');
    const sheet = await openOnMap(page, 'Aterro do Flamengo');
    await sheet.getByRole('button', { name: 'Favoritar', exact: true }).click();
    await expect(sheet.getByRole('button', { name: 'Nos seus favoritos' })).toBeVisible();
    await sheet.getByRole('link', { name: 'Ver lugar' }).click();
    await expect(page).toHaveURL(/\/lugar\//);
    await expect(page.getByRole('button', { name: 'Nos seus favoritos' })).toBeVisible();
  });

  test('lugar que não existe: aviso e caminho para outros', async ({ page, member }) => {
    void member;
    await page.goto('/lugar/00000000-0000-4000-8000-0000000000ff');
    await expect(page.getByRole('heading', { name: 'Lugar não encontrado' })).toBeVisible();
    await page.getByRole('link', { name: 'Ver outros lugares' }).click();
    await expect(page).toHaveURL(/\/lugares$/);
  });
});
