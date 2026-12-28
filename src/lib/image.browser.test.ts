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
  it('logo: corta no centro em quadrado e reduz', async () => {
    const result = await prepareImage(await photo(1200, 800), { square: true, maxSize: 512 });
    expect(result.type).toBe('image/webp');
    expect(await size(result)).toEqual([512, 512]);
  });

  it('foto: mantém a proporção e não aumenta imagem pequena', async () => {
    expect(await size(await prepareImage(await photo(3000, 2000), { maxSize: 1600 }))).toEqual([1600, 1067]);
    expect(await size(await prepareImage(await photo(640, 480), { maxSize: 1600 }))).toEqual([640, 480]);
  });

  it('sempre cabe no limite de 2 MB dos buckets', async () => {
    const result = await prepareImage(await photo(4000, 3000, true), { maxSize: 1600 });
    expect(result.size).toBeLessThanOrEqual(2 * 1024 * 1024);
  });
});
