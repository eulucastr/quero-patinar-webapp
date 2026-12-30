// Prepara a imagem escolhida antes do envio. Fotos de perfil e logos são quadradas; fotos de lugar, 4:3 (o
// banner da página do lugar). A pessoa recorta no formato certo (ImageCropper) e
// aqui saem dois arquivos: o inteiro (para ver em tela cheia e nos lugares grandes) e a miniatura (listas,
// pinos, fotos pequenas). Os dois em WebP de boa qualidade (JPEG se o navegador não gerar WebP), sem os dados
// EXIF da foto original (que podem trazer até a localização de onde ela foi tirada). Os buckets aceitam até 2 MB.

const MAX_BYTES = 2 * 1024 * 1024;

/** Formato (largura / altura) de cada tipo. */
export const ASPECT = { avatar: 1, logo: 1, place: 4 / 3 } as const;
/**
 * Largura do arquivo inteiro de cada tipo: o bastante para a tela cheia. Lugares: 1280x960, que cobre a largura de
 * um celular em alta densidade e pesa cerca de um terço menos que 1600 (a banda do plano gratuito é pouca).
 */
export const FULL_WIDTH = { avatar: 1024, logo: 1024, place: 1280 } as const;
/** Altura da miniatura (listas, pinos, fotos pequenas): 256x256 nas quadradas, 341x256 nas de lugar. */
export const THUMB_HEIGHT = 256;

export type ImageKind = keyof typeof ASPECT;

/** O pedaço escolhido no recorte, em pixels da imagem original (já na orientação certa). */
export type Area = { x: number; y: number; width: number; height: number };

export type PreparedImage = { full: Blob; thumb: Blob; preview: string };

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

/**
 * Desenha o pedaço escolhido com `width` pixels de largura (a altura segue o formato do pedaço), sem nunca aumentar,
 * e comprime (menos qualidade só se passar de 2 MB).
 */
async function render(bitmap: ImageBitmap, area: Area, width: number) {
  const scale = Math.min(1, width / area.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const blob = await encode(canvas, quality);
    if (blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('Imagem grande demais');
}

/** Sem recorte escolhido: o maior pedaço no formato `aspect`, no centro. */
export function centerCrop(width: number, height: number, aspect: number): Area {
  const cropWidth = Math.min(width, height * aspect);
  const cropHeight = cropWidth / aspect;
  return { x: (width - cropWidth) / 2, y: (height - cropHeight) / 2, width: cropWidth, height: cropHeight };
}

/**
 * O arquivo inteiro e a miniatura do pedaço escolhido. Nunca aumenta: uma foto pequena fica do tamanho que tem.
 * `area` ausente: o pedaço do centro, no formato do tipo.
 */
export async function prepareImage(source: Blob, kind: ImageKind, area?: Area): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  try {
    const crop = area ?? centerCrop(bitmap.width, bitmap.height, ASPECT[kind]);
    const full = await render(bitmap, crop, FULL_WIDTH[kind]);
    const thumb = await render(bitmap, crop, Math.round(THUMB_HEIGHT * ASPECT[kind]));
    return { full, thumb, preview: URL.createObjectURL(full) };
  } finally {
    bitmap.close();
  }
}
