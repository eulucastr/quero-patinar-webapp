import { denyLocation, expect, goToSection, test } from './fixtures';

// A localização dos testes é Copacabana (playwright.config). O CEP das contas de teste é de Botafogo.

test.describe('Distâncias na Comunidade e em Eventos', () => {
  test('com a localização: mostra a distância e filtra pelo raio @smoke', async ({ page, member }) => {
    void member;
    await page.goto('/eventos');
    await expect(page.getByText('Distâncias a partir de onde você está agora.')).toBeVisible();

    const rio = page.getByRole('link', { name: /Rolê noturno na orla/ });
    const sp = page.getByRole('link', { name: /Aula aberta de patins/ });
    await expect(rio).toContainText(/\d+ m|\d+(,\d)? km/);
    await expect(sp).toContainText(/3\d\d km/);

    await page.getByRole('button', { name: 'Filtrar por distância' }).click();
    await page.getByRole('radio', { name: 'Até 10 km' }).click();
    await expect(page.getByRole('button', { name: 'Distância: Até 10 km' })).toBeVisible();
    await expect(rio).toBeVisible();
    await expect(sp).toHaveCount(0);

    await page.getByRole('button', { name: 'Distância: Até 10 km' }).click();
    await page.getByRole('radio', { name: 'Qualquer distância' }).click();
    await expect(sp).toBeVisible();
  });

  test('Comunidade lista todos os grupos do mais perto ao mais longe', async ({ page, member }) => {
    void member;
    await page.goto('/');
    await goToSection(page, 'Comunidade');
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    // Outros testes criam grupos ao mesmo tempo: confere a ordem relativa dos grupos do seed.
    const cards = page.getByRole('main').getByRole('listitem');
    await expect(cards.filter({ hasText: 'Patins no Ibirapuera' })).toBeVisible();
    const names = await cards.allTextContents();
    const position = (name: string) => names.findIndex((text) => text.includes(name));
    expect(position('Slalom Aterro')).toBeLessThan(position('Iniciantes BH'));
    expect(position('Iniciantes BH')).toBeLessThan(position('Patins no Ibirapuera'));

    await page.getByRole('button', { name: 'Filtrar por distância' }).click();
    await page.getByRole('radio', { name: 'Até 50 km' }).click();
    await expect(page.getByRole('link', { name: /Slalom Aterro/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Patins no Ibirapuera/ })).toHaveCount(0);
  });

  test('sem permitir a localização, mede a partir do CEP do perfil', async ({ page, member, context }) => {
    void member;
    await denyLocation(context);
    await page.goto('/comunidade');
    await expect(page.getByText(/Distâncias a partir do seu CEP 22250-040\. Para usar onde você está/)).toBeVisible();
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    // Botafogo → Aterro do Flamengo: poucos km.
    await expect(page.getByRole('link', { name: /Slalom Aterro/ })).toContainText(/\d(,\d)? km/);
    await expect(page.getByRole('button', { name: 'Filtrar por distância' })).toBeEnabled();
  });
});
