import { expect, goToSection, signIn, sql, test } from './fixtures';

test('no cadastro, o usuário vem do nome (com número se já existir), e dá para editar e apagar', async ({
  page,
  createUser,
}) => {
  await signIn(page, await createUser({ profile: false }));
  await page.goto('/completar-perfil');
  const name = page.getByLabel('Nome', { exact: true });
  const username = page.getByLabel('Nome de usuário', { exact: true });

  // Acompanha o nome: sem acentos, minúsculas, palavras com _.
  const tag = Date.now().toString().slice(-6);
  await name.fill(`Rita Patins ${tag}`);
  await expect(username).toHaveValue(`rita_patins_${tag}`);
  await expect(page.getByText('✓ Disponível')).toBeVisible();

  // "admin" já existe (conta de exemplo): ganha um número no fim.
  await name.fill('Admin');
  await expect(username).toHaveValue('admin2');

  // Depois que a pessoa mexe no usuário, o nome não o muda mais.
  await username.fill(`minha_vez_${tag}`);
  await name.fill(`Outro Nome ${tag}`);
  await expect(page.getByText('✓ Disponível')).toBeVisible();
  await expect(username).toHaveValue(`minha_vez_${tag}`);

  // Apagar tudo (só o usuário): o campo fica vazio e pronto para digitar; o nome continua.
  await page.getByRole('button', { name: 'Apagar nome de usuário' }).click();
  await expect(username).toHaveValue('');
  await expect(username).toBeFocused();
  await expect(name).toHaveValue(`Outro Nome ${tag}`);
  await expect(page.getByRole('button', { name: 'Apagar nome de usuário' })).toHaveCount(0);
  await username.pressSequentially('rita');
  await expect(username).toHaveValue('rita');
});

test('completa o perfil em 4 etapas, com as validações de cada uma @smoke', async ({ page, createUser }) => {
  await signIn(page, await createUser({ profile: false }));
  await page.goto('/');
  await expect(page).toHaveURL(/\/completar-perfil$/);
  const next = page.getByRole('button', { name: 'Continuar' });

  // 1. Você
  await expect(page.getByRole('heading', { name: 'Você' })).toBeVisible();
  await next.click();
  await expect(page.getByText('Escreva seu nome.')).toBeVisible();
  await page.getByLabel('Nome', { exact: true }).fill('Júlia Rodas');
  await page.getByLabel('Nome de usuário', { exact: true }).fill('Ana.Patina!'); // vira minúsculas, sem símbolos
  await expect(page.getByLabel('Nome de usuário', { exact: true })).toHaveValue('ana.patina');
  await expect(page.getByText('✗ Já em uso')).toBeVisible();
  const username = `julia_${Date.now().toString().slice(-6)}`;
  await page.getByLabel('Nome de usuário', { exact: true }).fill(username);
  await expect(page.getByText('✓ Disponível')).toBeVisible();
  await page.getByLabel('Data de nascimento').fill('01012015');
  await expect(page.getByLabel('Data de nascimento')).toHaveValue('01/01/2015');
  await next.click();
  await expect(page.getByText('É preciso ter 18 anos ou mais.')).toBeVisible();
  await page.getByLabel('Data de nascimento').fill('15/03/1996');
  await next.click();

  // 2. Onde você patina: CEP obrigatório; a cidade vem dele e não dá para editar.
  await expect(page.getByRole('heading', { name: 'Onde você patina' })).toBeVisible();
  await next.click();
  await expect(page.getByText('Digite os 8 números do CEP.')).toBeVisible();
  await expect(page.getByLabel('CEP')).toBeFocused();
  await page.getByLabel('CEP').fill('99999999');
  await expect(page.getByLabel('CEP')).toHaveValue('99999-999');
  await expect(page.getByText('CEP não encontrado. Confira os números.')).toBeVisible();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Onde você patina' })).toBeVisible();
  await page.getByLabel('CEP').fill('24020-005');
  const city = page.getByLabel('Cidade');
  await expect(city).toHaveValue('Niterói');
  await expect(city).toHaveAttribute('readonly', '');
  await next.click();

  // 3. Seu estilo
  await expect(page.getByRole('heading', { name: 'Seu estilo' })).toBeVisible();
  await next.click();
  await expect(page.getByText('Marque pelo menos um.')).toBeVisible();
  await expect(page.getByText('Escolha seu nível.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Quad' }).click();
  await page.getByRole('checkbox', { name: 'Dança' }).click();
  await page.getByRole('radio', { name: 'Iniciante' }).click();
  await next.click();

  // 4. Extras, e Voltar preserva o que foi preenchido
  await expect(page.getByRole('heading', { name: 'Extras' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('checkbox', { name: 'Dança' })).toHaveAttribute('aria-checked', 'true');
  await next.click();
  await page.getByLabel('Sobre você (opcional)').fill('Patinando há 1 ano.');
  await page.getByRole('button', { name: 'Concluir' }).click();

  await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();
  await goToSection(page, 'Perfil');
  await expect(page.getByText('Júlia Rodas')).toBeVisible();
  await expect(page.getByText(`@${username}`)).toBeVisible();
  await expect(page.getByText('Niterói')).toBeVisible();
  await expect(page.getByText('Patinando há 1 ano.')).toBeVisible();
});

test('perfil antigo sem CEP precisa completar, com o resto já preenchido', async ({ page, createUser }) => {
  const user = await createUser({ name: 'Perfil Antigo' });
  await sql`update public.profiles_private set cep = null, home_latitude = null, home_longitude = null where id = ${user.id}`;
  await signIn(page, user);
  await page.goto('/eventos');
  await expect(page).toHaveURL(/\/completar-perfil$/);
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Perfil Antigo');
  await page.getByRole('button', { name: 'Continuar' }).click();

  await expect(page.getByLabel('Cidade')).toHaveValue('');
  await page.getByLabel('CEP').fill('22250040');
  await expect(page.getByLabel('Cidade')).toHaveValue('Rio de Janeiro');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByRole('combobox', { name: 'Buscar lugares, grupos e eventos' })).toBeVisible();

  const [saved] = await sql`select cep, home_latitude from public.profiles_private where id = ${user.id}`;
  expect(saved).toEqual({ cep: '22250040', home_latitude: -22.947 });
});
