import { createClient } from '@supabase/supabase-js';

import { E2E_API } from '../../playwright.config';
import { expect, pickImage, profileActivity, signIn, sql, test, testImage, toasts } from './fixtures';

/** Os arquivos de uma pasta num bucket (cada imagem são dois: o inteiro e a miniatura). */
async function filesIn(bucket: string, folder: string) {
  const rows = await sql<{ name: string }[]>`
    select name from storage.objects where bucket_id = ${bucket} and name like ${`${folder}/%`} order by name`;
  return rows.map((row) => row.name);
}

const thumbOf = (path: string) => path.replace(/\.[^.]+$/, '.thumb.webp');

/** Um ponto só do teste, longe dos outros: lugares no mesmo ponto viram uma bolha no mapa de outros testes. */
const somewhere = () => ({ latitude: -23.2 - Math.random() * 0.1, longitude: -44.2 - Math.random() * 0.1 });

test.describe('Imagens', () => {
  test('foto de perfil: recorte, miniatura, tela cheia e tirar a foto @smoke', async ({ page, member }) => {
    await page.goto('/editar-perfil');

    // Cancelar o recorte não muda nada.
    await page.locator('input[type=file]').setInputFiles(testImage());
    const cropper = page.getByRole('dialog', { name: 'Foto de perfil' });
    await expect(cropper.getByRole('slider', { name: 'Zoom' })).toBeVisible();
    await cropper.getByRole('button', { name: 'Cancelar' }).click();
    await expect(cropper).toBeHidden();
    await expect(page.getByRole('button', { name: 'Adicionar foto (opcional)' })).toBeVisible();

    await pickImage(page);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Perfil atualizado.');

    const [saved] = await sql<{ avatar_path: string }[]>`select avatar_path from public.profiles where id = ${member.id}`;
    expect(saved.avatar_path).toMatch(new RegExp(`^${member.id}/.+\\.webp$`));
    expect(await filesIn('avatars', member.id)).toEqual([saved.avatar_path, thumbOf(saved.avatar_path)].sort());
    // As duas versões ficam em cache por um ano (nomes novos a cada envio: nada é regravado).
    for (const file of [saved.avatar_path, thumbOf(saved.avatar_path)]) {
      const response = await page.request.get(`${E2E_API}/storage/v1/object/public/avatars/${file}`);
      expect(response.headers()['cache-control']).toBe('max-age=31536000');
    }

    // A foto abre em tela cheia no perfil.
    await page.goto('/perfil');
    await page.getByRole('button', { name: `Ampliar a foto de ${member.name}` }).click();
    const viewer = page.getByRole('dialog', { name: 'Imagem em tela cheia' });
    await expect(viewer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();

    // Remover a foto apaga os dois arquivos.
    await page.goto('/editar-perfil');
    await page.getByRole('button', { name: 'Remover foto' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(toasts(page)).toContainText('Perfil atualizado.');
    await expect.poll(() => filesIn('avatars', member.id)).toEqual([]);
  });

  test('a moderação põe, recorta de novo e tira a foto de um lugar de outra pessoa', async ({
    page,
    admin,
    createUser,
  }) => {
    void admin;
    const owner = await createUser({ name: 'Dona do Lugar' });
    const name = `Pista ${owner.id.slice(0, 6)}`;
    const point = somewhere();
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status)
      values (${name}, ${point.latitude}, ${point.longitude}, '{street}', ${owner.id}, 'approved') returning id`;
    const photoPath = async () =>
      (await sql<{ photo_path: string | null }[]>`select photo_path from public.spots where id = ${spot.id}`)[0]
        .photo_path;
    try {
      // Pôr: o arquivo vai para a pasta de quem criou.
      await page.goto(`/editar-lugar/${spot.id}`);
      await pickImage(page);
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText('Alterações salvas.');
      const first = await photoPath();
      expect(first).toMatch(new RegExp(`^${owner.id}/`));
      expect(await filesIn('spot-photos', owner.id)).toEqual([first!, thumbOf(first!)].sort());

      // Na página do lugar, a foto ocupa a largura e abre em tela cheia.
      await page.goto(`/lugar/${spot.id}`);
      await page.getByRole('button', { name: `Ampliar: Foto de ${name}` }).click();
      await expect(page.getByRole('dialog', { name: 'Imagem em tela cheia' })).toBeVisible();
      await page.keyboard.press('Escape');

      // Recortar de novo: nova imagem, a antiga some.
      await page.goto(`/editar-lugar/${spot.id}`);
      await page.getByRole('button', { name: 'Recortar' }).click();
      const cropper = page.getByRole('dialog', { name: 'Foto do lugar' });
      await cropper.getByRole('slider', { name: 'Zoom' }).fill('2');
      await cropper.getByRole('button', { name: 'Usar foto' }).click();
      await expect(cropper).toBeHidden();
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText('Alterações salvas.');
      const second = await photoPath();
      expect(second).not.toBe(first);
      await expect.poll(() => filesIn('spot-photos', owner.id)).toEqual([second!, thumbOf(second!)].sort());

      // Remover.
      await page.goto(`/editar-lugar/${spot.id}`);
      await page.getByRole('button', { name: 'Remover foto' }).click();
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(toasts(page)).toContainText('Alterações salvas.');
      expect(await photoPath()).toBeNull();
      await expect.poll(() => filesIn('spot-photos', owner.id)).toEqual([]);
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
    }
  });

  test('a moderação só tira a foto de perfil de alguém, e a pessoa recebe um aviso', async ({
    page,
    admin,
    createUser,
    browser,
  }) => {
    void admin;
    const bia = await createUser({ name: 'Bia Foto' });
    await sql`update public.profiles set avatar_path = ${`${bia.id}/1.webp`} where id = ${bia.id}`;

    await page.goto(`/perfil/${bia.username}`);
    await page.getByRole('button', { name: 'Remover foto' }).click();
    const confirm = page.getByRole('dialog', { name: 'Remover a foto de Bia?' });
    await confirm.getByRole('button', { name: 'Remover foto' }).click();
    await expect(toasts(page)).toContainText('Foto removida. Bia recebeu um aviso.');
    await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
    const [after] = await sql<{ avatar_path: string | null }[]>`select avatar_path from public.profiles where id = ${bia.id}`;
    expect(after.avatar_path).toBeNull();

    // Bia vê o aviso; e quem não é da moderação não tem o botão.
    const other = await browser.newContext();
    const biaPage = await other.newPage();
    await signIn(biaPage, bia);
    await biaPage.goto('/avisos');
    await expect(biaPage.getByText('A moderação removeu sua foto de perfil.', { exact: false })).toBeVisible();
    await biaPage.goto(`/perfil/${admin.username}`);
    await expect(biaPage.getByRole('heading', { name: admin.name, level: 2 })).toBeVisible();
    await expect(biaPage.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
    await other.close();
  });

  test('imagens antigas, sem miniatura, aparecem pelo arquivo inteiro', async ({ page, member }) => {
    // Envia só o arquivo inteiro, como antes das miniaturas.
    const client = createClient(E2E_API, 'sb_publishable_local_dev', {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${member.session.access_token}` } },
    });
    const path = `${member.id}/antiga.png`;
    const { error } = await client.storage.from('spot-photos').upload(path, testImage().buffer, { contentType: 'image/png' });
    expect(error).toBeNull();
    const name = `Pista antiga ${member.id.slice(0, 6)}`;
    const point = somewhere();
    const [spot] = await sql<{ id: string }[]>`
      insert into public.spots (name, latitude, longitude, modalities, created_by, status, photo_path)
      values (${name}, ${point.latitude}, ${point.longitude}, '{street}', ${member.id}, 'approved', ${path}) returning id`;
    try {
      await page.goto('/perfil');
      await profileActivity(page).getByRole('tab', { name: /^Lugares/ }).click();
      const image = profileActivity(page).getByRole('link', { name: new RegExp(name) }).locator('img');
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await expect(image).toHaveAttribute('src', /antiga\.png$/);
    } finally {
      await sql`delete from public.spots where id = ${spot.id}`;
    }
  });
});
