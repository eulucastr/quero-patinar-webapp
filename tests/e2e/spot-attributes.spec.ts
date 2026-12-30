import { randomUUID } from 'node:crypto';

import { accessibilityViolations, confirmLocation, expect, sql, test, toasts } from './fixtures';

// Os atributos valem para o app todo e os testes rodam em paralelo: estes só mexem nos que eles mesmos criam
// (nomes com um número único) e os apagam no fim.
const tag = () => randomUUID().slice(0, 6);

test.describe('Atributos dos lugares', () => {
  test('quem cria um lugar marca o que ele tem; a página mostra tudo como etiquetas @smoke', async ({
    page,
    member,
  }) => {
    void member;
    const name = `Pista ${tag()}`;
    await page.goto('/novo-lugar');
    await page.getByLabel('Nome do lugar').fill(name);
    await confirmLocation(page);
    await page.getByRole('checkbox', { name: 'Street' }).click();
    // Nas listas, mais de uma opção.
    const floor = page.getByRole('group', { name: 'Tipo de piso (opcional)' }).first();
    await floor.getByRole('checkbox', { name: 'Asfalto' }).click();
    await floor.getByRole('checkbox', { name: 'Granito' }).click();
    await page.getByRole('group', { name: 'O lugar tem (opcional)' }).first().getByRole('checkbox', { name: 'Bebedouro' }).click();
    await page.getByLabel('Descrição (opcional)').fill('Pista lisa.');
    await page.getByRole('button', { name: 'Adicionar lugar' }).click();
    await expect(toasts(page)).toContainText('Lugar adicionado!');
    // Depois de salvar, o app sai do formulário sozinho: espera isso antes de abrir outra página (no Firefox,
    // uma navegação por cima da outra é cancelada).
    await expect(page).not.toHaveURL(/\/novo-lugar/);

    const [spot] = await sql<{ id: string }[]>`select id from public.spots where name = ${name}`;
    try {
      await page.goto(`/lugar/${spot.id}`);
      // A descrição em cima e, embaixo, as modalidades e o que o lugar tem, lado a lado (sem o título "Modalidades").
      const about = page.getByRole('region', { name: 'Sobre o lugar' });
      await expect(about.getByText('Pista lisa.')).toBeVisible();
      await expect(about.getByRole('listitem')).toHaveText(['Street', 'Asfalto', 'Granito', 'Bebedouro']);
      await expect(page.getByRole('heading', { name: 'Modalidades' })).toHaveCount(0);
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
    }
  });

  test('a moderação adiciona, renomeia, reordena e remove atributos e opções', async ({ page, admin }) => {
    void admin;
    const id = tag();
    const flag = `Bicicletário ${id}`;
    const list = `Sombra ${id}`;
    try {
      await page.goto('/moderacao');
      await page.getByRole('link', { name: 'Atributos dos lugares' }).first().click();
      await expect(page).toHaveURL(/\/atributos$/);
      await expect(page.getByRole('button', { name: 'Renomear Tipo de piso' })).toBeVisible();
      expect(await accessibilityViolations(page)).toEqual([]);

      // Sim ou não.
      await page.getByLabel('Nome', { exact: true }).fill(flag);
      await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await expect(toasts(page)).toContainText(`${flag} já aparece nos lugares.`);
      // Nome repetido, não.
      await page.getByLabel('Nome', { exact: true }).fill(flag.toUpperCase());
      await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await expect(page.getByText('Já existe um atributo com esse nome.')).toBeVisible();

      // Lista, com as opções separadas por vírgula.
      await page.getByLabel('Nome', { exact: true }).fill(list);
      await page.getByRole('radio', { name: 'Lista de opções' }).click();
      await page.getByLabel('Opções, separadas por vírgula').fill('Muita sombra, Sol');
      await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await expect(toasts(page)).toContainText(`${list} já aparece nos lugares.`);
      const options = page.getByRole('list', { name: `Opções de ${list}` });
      await expect(options.getByRole('listitem')).toHaveText(['Muita sombra', 'Sol']);

      // Opções: adicionar, renomear, reordenar.
      await page.getByLabel(`Nova opção em ${list}`).fill('Pouca sombra');
      await page.getByLabel(`Nova opção em ${list}`).press('Enter');
      await expect(options.getByRole('listitem')).toHaveText(['Muita sombra', 'Sol', 'Pouca sombra']);
      await page.getByRole('button', { name: 'Renomear Sol' }).click();
      await page.getByLabel('Novo nome de Sol').fill('Sem sombra');
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText('Agora se chama Sem sombra.');
      await page.getByRole('button', { name: 'Descer Sem sombra' }).click();
      await expect(options.getByRole('listitem')).toHaveText(['Muita sombra', 'Pouca sombra', 'Sem sombra']);

      // Os dois aparecem no formulário.
      await page.goto('/novo-lugar');
      await expect(page.getByRole('group', { name: 'O lugar tem (opcional)' }).first().getByRole('checkbox', { name: flag })).toBeVisible();
      await expect(
        page.getByRole('group', { name: `${list} (opcional)` }).first().getByRole('checkbox'),
      ).toHaveText(['Muita sombra', 'Pouca sombra', 'Sem sombra']);

      // Remover, com confirmação: some do formulário.
      await page.goto('/atributos');
      await page.getByRole('button', { name: `Remover atributo ${flag}` }).click();
      const dialog = page.getByRole('dialog', { name: `Remover “${flag}”?` });
      await expect(dialog).toContainText('todos os lugares');
      await dialog.getByRole('button', { name: 'Remover' }).click();
      await expect(toasts(page)).toContainText(`${flag} foi removido.`);
      await page.goto('/novo-lugar');
      await expect(page.getByRole('checkbox', { name: flag })).toHaveCount(0);
    } finally {
      await sql`delete from public.spot_attributes where name in (${flag}, ${list})`;
    }
  });

  test('um atributo removido some da página do lugar', async ({ page, admin }) => {
    const id = tag();
    const flag = `Quiosque ${id}`;
    const [attribute] = await sql<{ id: string }[]>`
      insert into public.spot_attributes (name, kind, position) values (${flag}, 'bool', 900) returning id`;
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status, attributes)
      values (${`Praça ${id}`}, -22.99, -43.4, '{passeio}', ${admin.id}, 'approved', ${[attribute.id]}) returning id`;
    try {
      await page.goto(`/lugar/${spot.id}`);
      const about = page.getByRole('region', { name: 'Sobre o lugar' });
      await expect(about.getByText(flag)).toBeVisible();
      await sql`delete from public.spot_attributes where id = ${attribute.id}`;
      await page.reload();
      await expect(about.getByText('Passeio')).toBeVisible();
      await expect(about.getByText(flag)).toHaveCount(0);
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
      await sql`delete from public.spot_attributes where id = ${attribute.id}`;
    }
  });

  test('quem não é da moderação não abre a página de atributos', async ({ page, member }) => {
    void member;
    await page.goto('/atributos');
    await expect(page).not.toHaveURL(/\/atributos$/);
  });
});
