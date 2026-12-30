import { expect, goToSection, test, toasts } from './fixtures';

test('edita o perfil e a escolha de tema continua depois de recarregar', async ({ page, member }) => {
  await page.goto('/');
  await goToSection(page, 'Perfil');
  await expect(page.getByText(`@${member.username}`)).toBeVisible();

  await page.getByRole('link', { name: 'Editar perfil' }).first().click();
  await page.getByLabel('Sobre você (opcional)').fill('Slalom e street no fim de semana.');
  // Idade e gênero nunca aparecem no perfil: nem há mais como escolher mostrar.
  await expect(page.getByRole('switch', { name: 'Mostrar minha idade' })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Mostrar meu gênero' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(toasts(page)).toContainText('Perfil atualizado.');
  await expect(page.getByText('Slalom e street no fim de semana.')).toBeVisible();

  await page.getByRole('radio', { name: 'Escuro' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.getByRole('radio', { name: 'Escuro' })).toHaveAttribute('aria-checked', 'true');
});

test('a capa do perfil não mostra os créditos do mapa por escrito; ficam no ⓘ', async ({ page, member }) => {
  void member;
  await page.goto('/perfil');
  // O texto muda conforme o mapa (online ou o de reserva); o que importa é o quadro dos créditos.
  const credits = page.locator('.maplibregl-ctrl-attrib-inner');
  const info = page.getByLabel('Mostrar créditos do mapa');
  await expect(info).toBeVisible();
  await expect(credits).toBeHidden();
  await info.click();
  await expect(credits).toBeVisible();
});
