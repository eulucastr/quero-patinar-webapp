// Prepara a foto escolhida antes do envio: reduz o tamanho e converte para WebP
// (ou JPEG, se o navegador não gerar WebP). Os buckets aceitam até 2 MB.

const MAX_BYTES = 2 * 1024 * 1024;

type Options = {
  /** Corta no centro em formato quadrado (logos). */
  square?: boolean;
  /** Maior lado, em pixels. */
  maxSize: number;
};

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webp) => {
        if (webp?.type === 'image/webp') return resolve(webp);
        canvas.toBlob((jpeg) => (jpeg ? resolve(jpeg) : reject(new Error('encode'))), 'image/jpeg', quality);
      },
      'image/webp',
      quality,
    );
  });
}

export async function prepareImage(file: File, { square = false, maxSize }: Options): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(bitmap.width, bitmap.height);
  const source = square
    ? { x: (bitmap.width - side) / 2, y: (bitmap.height - side) / 2, width: side, height: side }
    : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas
    .getContext('2d')!
    .drawImage(bitmap, source.x, source.y, source.width, source.height, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await encode(canvas, quality);
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('Imagem grande demais');
}
