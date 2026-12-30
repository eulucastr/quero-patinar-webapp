import { randomUUID } from 'node:crypto';

import { accessibilityViolations, expect, signIn, sql, test, toasts } from './fixtures';

// As modalidades valem para o app todo e os testes rodam em paralelo: estes só mexem nas que eles mesmos criam
// (nomes com um número único) e as apagam no fim.
// Aleatório, não a hora: os navegadores dos testes começam no mesmo milissegundo.
const tag = () => randomUUID().slice(0, 6);

test.describe('Modalidades (superadmin)', () => {
  test('adiciona, renomeia, reordena, arquiva e restaura; os formulários acompanham @smoke', async ({
    page,
    createUser,
  }) => {
    const boss = await createUser({ admin: 'superadmin', name: 'Chefe' });
    await signIn(page, boss);
    const id = tag();
    const first = `Rampa ${id}`;
    try {
      await page.goto('/moderacao');
      await page.getByRole('link', { name: 'Modalidades' }).first().click();
      await expect(page).toHaveURL(/\/modalidades$/);
      await expect(page.getByRole('button', { name: 'Renomear Passeio' })).toBeVisible();
      expect(await accessibilityViolations(page)).toEqual([]);
      const active = page.getByRole('region', { name: /Para escolher/ });
      const archived = page.getByRole('region', { name: /Arquivadas/ });
      // Ordem da lista ativa (outros testes somam as deles ao mesmo tempo: valem as posições relativas).
      const labels = async () => (await active.getByRole('listitem').allTextContents()).map((text) => text.trim());
      const at = async (label: string) => (await labels()).indexOf(label);

      // Adicionar: entra no fim da lista.
      await page.getByLabel('Nome', { exact: true }).fill(first);
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await expect(toasts(page)).toContainText(`${first} já aparece para escolher.`);
      await expect(active.getByText(first)).toBeVisible();
      expect(await at(first)).toBeGreaterThan(await at('Outra'));
      await page.getByLabel('Nome', { exact: true }).fill(first.toUpperCase());
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await expect(page.getByText('Já existe uma modalidade com esse nome.')).toBeVisible();

      // Renomear, no lugar.
      const renamed = `Bowl ${id}`;
      await page.getByRole('button', { name: `Renomear ${first}` }).click();
      await page.getByLabel(`Novo nome de ${first}`).fill(renamed);
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText(`Agora se chama ${renamed}.`);
      await expect(active.getByText(renamed)).toBeVisible();

      // Nos formulários, já dá para escolher.
      await page.goto('/novo-lugar');
      await expect(page.getByRole('checkbox', { name: renamed })).toBeVisible();

      // Arquivar (com confirmação): sai das escolhas; dá para desfazer e para restaurar.
      await page.goto('/modalidades');
      await page.getByRole('button', { name: `Arquivar ${renamed}` }).click();
      const dialog = page.getByRole('dialog', { name: `Arquivar “${renamed}”?` });
      await expect(dialog).toContainText('continuam com ela');
      await dialog.getByRole('button', { name: 'Arquivar' }).click();
      await expect(archived.getByText(renamed)).toBeVisible();
      await expect(active.getByText(renamed)).toHaveCount(0);
      await page.goto('/novo-lugar');
      await expect(page.getByRole('checkbox', { name: 'Passeio' })).toBeVisible();
      await expect(page.getByRole('checkbox', { name: renamed })).toHaveCount(0);

      await page.goto('/modalidades');
      await archived.getByRole('button', { name: `Restaurar ${renamed}` }).click();
      await expect(toasts(page)).toContainText(`${renamed} voltou para a lista.`);
      await expect(active.getByText(renamed)).toBeVisible();
      expect(await at(renamed)).toBeGreaterThan(await at('Outra'));
    } finally {
      await sql`delete from public.modalities where label in (${first}, ${`Bowl ${id}`})`;
    }
  });

  test('reordena: subir até o topo e descer uma', async ({ page, createUser, isMobile }) => {
    // Uma vez só (os testes de outros navegadores mexeriam na mesma lista ao mesmo tempo); as regras de troca
    // estão nos testes do banco.
    test.skip(isMobile, 'basta um navegador');
    const boss = await createUser({ admin: 'superadmin', name: 'Chefe' });
    await signIn(page, boss);
    const label = `Topo ${tag()}`;
    try {
      await page.goto('/modalidades');
      const active = page.getByRole('region', { name: /Para escolher/ });
      await page.getByLabel('Nome', { exact: true }).fill(label);
      await page.getByRole('button', { name: 'Adicionar' }).click();
      await expect(active.getByText(label)).toBeVisible();

      // Na última posição não dá para descer; subindo até o topo, não dá mais para subir.
      const up = page.getByRole('button', { name: `Subir ${label}` });
      while (await up.isEnabled()) {
        await up.click();
        // Espera a lista voltar (os botões ficam desativados durante a mudança).
        await expect(page.getByRole('button', { name: `Renomear ${label}` })).toBeEnabled();
      }
      await expect(active.getByRole('listitem').first()).toContainText(label);

      await page.getByRole('button', { name: `Descer ${label}` }).click();
      await expect(active.getByRole('listitem').nth(1)).toContainText(label);
      await expect(active.getByRole('listitem').first()).toContainText('Passeio');
    } finally {
      await sql`delete from public.modalities where label = ${label}`;
    }
  });

  test('um lugar com uma modalidade arquivada continua com ela, e dá para salvar a edição', async ({
    page,
    createUser,
  }) => {
    const boss = await createUser({ admin: 'superadmin', name: 'Chefe' });
    await signIn(page, boss);
    const id = tag();
    const label = `Pista oval ${id}`;
    const name = `Velódromo ${id}`;
    await sql`insert into public.modalities (value, label, position) values (${`oval_${id}`}, ${label}, 99)`;
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status)
      values (${name}, -22.91, -43.23, ${[`oval_${id}`, 'velocidade']}, ${boss.id}, 'approved') returning id`;
    try {
      await sql`update public.modalities set archived_at = now() where value = ${`oval_${id}`}`;

      // O nome continua aparecendo no lugar.
      await page.goto(`/lugar/${spot.id}`);
      await expect(page.getByRole('region', { name: 'Sobre o lugar' }).getByText(label)).toBeVisible();

      // Na edição, ela aparece marcada (para poder tirar) e salvar sem mexer funciona.
      await page.goto(`/editar-lugar/${spot.id}`);
      await expect(page.getByRole('checkbox', { name: label })).toHaveAttribute('aria-checked', 'true');
      await page.getByLabel('Descrição (opcional)').fill('Curvas inclinadas.');
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText(/salv/i);
      const [saved] = await sql<{ modalities: string[] }[]>`select modalities from public.spots where id = ${spot.id}`;
      expect(saved.modalities).toContain(`oval_${id}`);
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
      await sql`delete from public.modalities where value = ${`oval_${id}`}`;
    }
  });

  test('admin comum não vê nem abre a lista de modalidades', async ({ page, admin }) => {
    void admin;
    await page.goto('/moderacao');
    await expect(page.getByRole('heading', { name: 'Moderação' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Modalidades' })).toHaveCount(0);
    await page.goto('/modalidades');
    await expect(page).not.toHaveURL(/\/modalidades$/);
  });
});
