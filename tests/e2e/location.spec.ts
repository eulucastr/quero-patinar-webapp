import { accessibilityViolations, browserAsks, expect, locationNotAskedYet, test } from './fixtures';

// Aqui o navegador ainda não deu nem negou a localização (nos outros testes ela já vem permitida).
test.beforeEach(({ context }) => locationNotAskedYet(context));

test.describe('explicação antes de pedir a localização', () => {
  test('aparece antes do pedido; "Agora não" é respeitado, e dá para usar depois @smoke', async ({
    page,
    member,
  }) => {
    void member;
    await page.goto('/');
    const explain = page.getByRole('dialog', { name: 'Usar sua localização?' });
    await expect(explain).toBeVisible();
    await expect(explain.getByText('Fica só no seu aparelho')).toBeVisible();
    // O navegador ainda não perguntou: primeiro a explicação.
    expect(await browserAsks(page)).toBe(0);
    expect(await accessibilityViolations(page)).toEqual([]);
    await explain.getByRole('button', { name: 'Agora não' }).click();
    await expect(explain).toBeHidden();
    await expect(page.getByRole('img', { name: 'Você está aqui' })).toHaveCount(0);

    // De volta depois: o app não pergunta sozinho de novo. As distâncias ficam pelo CEP, com o caminho para
    // usar a localização.
    await page.reload();
    await page.goto('/lugares');
    const note = page.getByRole('status').filter({ hasText: /Distâncias a partir do seu CEP/ });
    await expect(note).toBeVisible();
    await expect(explain).toHaveCount(0);
    expect(await browserAsks(page)).toBe(0);

    // A pessoa pede: explica de novo; aceitando, o navegador pergunta (aqui respondido com "permitir").
    await note.getByRole('button', { name: 'Usar minha localização' }).click();
    await expect(explain).toBeVisible();
    await explain.getByRole('button', { name: 'Usar minha localização' }).click();
    await expect(page.getByText('Distâncias a partir de onde você está agora.')).toBeVisible();
    expect(await browserAsks(page)).toBe(1);
  });

  test('no mapa, o botão de localização explica de novo depois de um "Agora não"', async ({
    page,
    member,
  }) => {
    void member;
    await page.goto('/');
    const explain = page.getByRole('dialog', { name: 'Usar sua localização?' });
    await explain.getByRole('button', { name: 'Agora não' }).click();
    await expect(explain).toBeHidden();

    await page.getByRole('button', { name: 'Ir para minha localização' }).click();
    await expect(explain).toBeVisible();
    await explain.getByRole('button', { name: 'Usar minha localização' }).click();
    await expect(explain).toBeHidden();
    await expect(page.getByRole('img', { name: 'Você está aqui' })).toBeVisible();
  });
});
