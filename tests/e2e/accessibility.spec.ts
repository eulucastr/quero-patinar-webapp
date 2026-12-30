import { accessibilityViolations, expect, sql, test } from './fixtures';

// As telas principais, nos dois temas: nenhuma violação de WCAG 2.1 A/AA encontrada pelo axe.
const PAGES = [
  { path: '/', ready: 'Buscar lugares, grupos e eventos', role: 'combobox' },
  { path: '/lugares', ready: 'Adicionar lugar', role: 'link' },
  { path: '/comunidade', ready: 'Criar grupo', role: 'link' },
  { path: '/perfil', ready: 'Aparência', role: 'heading' },
  { path: '/novo-lugar', ready: 'Adicionar lugar', role: 'button' },
  { path: '/grupo/10000000-0000-4000-8000-000000000001', ready: 'Participar', role: 'button' },
  { path: '/moderacao', ready: 'Pendentes', role: 'button' },
] as const;

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`acessibilidade (${colorScheme === 'light' ? 'claro' : 'escuro'})`, () => {
    // Sem animações: o axe vê as telas já no estado final (o app respeita "reduzir movimento").
    test.use({ colorScheme, reducedMotion: 'reduce' });

    test('tela de entrar', async ({ page }) => {
      await page.goto('/entrar');
      await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
      expect(await accessibilityViolations(page)).toEqual([]);
    });

    for (const { path, ready, role } of PAGES) {
      test(`tela ${path}`, async ({ page, admin }) => {
        void admin;
        await page.goto(path);
        await expect(page.getByRole(role, { name: ready }).first()).toBeVisible();
        expect(await accessibilityViolations(page)).toEqual([]);
      });
    }

    // A página de um lugar (o id vem do banco: os lugares de exemplo não têm id fixo).
    test('tela /lugar/$id', async ({ page, admin }) => {
      void admin;
      const [aterro] = await sql<{ id: string }[]>`select id from public.spots where name = 'Aterro do Flamengo'`;
      await page.goto(`/lugar/${aterro.id}`);
      await expect(page.getByRole('button', { name: 'Favoritar', exact: true })).toBeEnabled();
      expect(await accessibilityViolations(page)).toEqual([]);
    });
  });
}
