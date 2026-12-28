import { confirmLocation, expect, goToSection, openCreateMenu, openOnMap, test, testImage, toasts } from './fixtures';

test('adiciona um pico com foto: validações, aviso e o pico no mapa @smoke', async ({ page, member }) => {
  void member;
  await page.goto('/');
  await (await openCreateMenu(page)).getByRole('button', { name: 'Novo pico' }).click();
  await expect(page).toHaveURL(/\/novo-pico$/);

  await page.getByRole('button', { name: 'Adicionar pico' }).click();
  await expect(page.getByText('Use pelo menos 3 letras.')).toBeVisible();
  await expect(page.getByText('Marque o pico no mapa.')).toBeVisible();
  await expect(page.getByText('Marque pelo menos uma.')).toBeVisible();

  const name = `Pista ${Date.now().toString().slice(-6)}`;
  await page.locator('input[type=file]').setInputFiles(testImage());
  await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
  await page.getByLabel('Nome do pico').fill(name);
  await confirmLocation(page);
  await page.getByRole('checkbox', { name: 'Park' }).click();
  await page.getByLabel('Descrição (opcional)').fill('Rampas novas.');
  await page.getByRole('button', { name: 'Adicionar pico' }).click();

  await expect(toasts(page)).toContainText('Pico adicionado!');
  const sheet = await openOnMap(page, name);
  await expect(sheet.getByText(/análise/i)).toHaveCount(0);
  await expect(sheet.getByText('Rampas novas.')).toBeVisible();
  // A foto enviada carrega de verdade.
  await expect
    .poll(() =>
      sheet.getByRole('img', { name: `Foto de ${name}` }).evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);

  await goToSection(page, 'Perfil');
  await expect(page.getByText('Picos').locator('..')).toContainText('1');
});

test('arquivo de imagem corrompido é recusado com uma explicação', async ({ page, member }) => {
  void member;
  await page.goto('/novo-pico');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'quebrada.png', mimeType: 'image/png', buffer: Buffer.from('não é uma imagem') });
  await expect(page.getByRole('dialog', { name: 'Não deu para usar essa imagem' })).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('button', { name: 'Adicionar foto (opcional)' })).toBeVisible();
});

test('no seletor de local, dá para buscar por endereço ou CEP', async ({ page, member }) => {
  void member;
  await page.goto('/novo-pico');
  await page.getByRole('button', { name: /Marcar no mapa/ }).click();
  const picker = page.getByRole('dialog', { name: 'Onde fica o pico' });
  const field = picker.getByLabel('Endereço ou CEP');

  // Enter busca (e não envia o formulário do pico por trás).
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
