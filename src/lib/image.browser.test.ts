import { describe, expect, it } from 'vitest';

import { prepareImage } from './image';

/** Uma imagem de verdade, desenhada num canvas. `noise` deixa o arquivo difícil de comprimir. */
async function photo(width: number, height: number, noise = false) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  if (noise) {
    const pixels = context.createImageData(width, height);
    crypto.getRandomValues(pixels.data.subarray(0, Math.min(pixels.data.length, 65536)));
    for (let i = 65536; i < pixels.data.length; i += 65536) {
      crypto.getRandomValues(pixels.data.subarray(i, Math.min(i + 65536, pixels.data.length)));
    }
    for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255;
    context.putImageData(pixels, 0, 0);
  } else {
    context.fillStyle = '#0a9396';
    context.fillRect(0, 0, width, height);
  }
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new File([blob], 'foto.png', { type: 'image/png' });
}

async function size(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  return [bitmap.width, bitmap.height];
}

describe('prepareImage', () => {
  it('foto de lugar: 4:3, inteiro de 1280x960 e miniatura de 341x256, em WebP', async () => {
    const result = await prepareImage(await photo(4000, 3000), 'place');
    expect(result.full.type).toBe('image/webp');
    expect(await size(result.full)).toEqual([1280, 960]);
    expect(await size(result.thumb)).toEqual([341, 256]);
    // Foto em pé, sem recorte escolhido: o pedaço 4:3 do centro.
    expect(await size((await prepareImage(await photo(3000, 4000), 'place')).full)).toEqual([1280, 960]);
  });

  it('foto de perfil e logo: quadradas, inteiro de 1024 e miniatura de 256', async () => {
    expect(await size((await prepareImage(await photo(3000, 2000), 'avatar')).thumb)).toEqual([256, 256]);
    expect(await size((await prepareImage(await photo(3000, 2000), 'avatar')).full)).toEqual([1024, 1024]);
    expect(await size((await prepareImage(await photo(3000, 2000), 'logo')).full)).toEqual([1024, 1024]);
  });

  it('usa o pedaço recortado, e nunca aumenta uma imagem pequena', async () => {
    const cropped = await prepareImage(await photo(3000, 2000), 'place', { x: 100, y: 100, width: 800, height: 600 });
    expect(await size(cropped.full)).toEqual([800, 600]);
    expect(await size(cropped.thumb)).toEqual([341, 256]);
    const small = await prepareImage(await photo(200, 150), 'place');
    expect(await size(small.full)).toEqual([200, 150]);
    expect(await size(small.thumb)).toEqual([200, 150]);
  });

  it('comprime bem: a miniatura é bem menor que o inteiro, e tudo cabe nos 2 MB', async () => {
    const result = await prepareImage(await photo(4000, 3000, true), 'place');
    expect(result.full.size).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(result.thumb.size).toBeLessThan(result.full.size / 5);
  });
});
