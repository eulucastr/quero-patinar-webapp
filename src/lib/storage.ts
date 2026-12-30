import type { PreparedImage } from '@/lib/image';
import { supabase } from '@/lib/supabase';

export type Bucket = 'avatars' | 'group-logos' | 'spot-photos';

/** As duas versões de uma imagem guardada: a miniatura (coisas pequenas) e o inteiro (grande e tela cheia). */
export type ImageSources = { thumb: string; full: string };

/** "<pasta>/123.webp" → "<pasta>/123.thumb.webp". O banco guarda só o caminho do inteiro. */
export function thumbPath(path: string) {
  return /\.[a-z0-9]+$/i.test(path) ? path.replace(/(\.[a-z0-9]+)$/i, '.thumb$1') : `${path}.thumb`;
}

function publicUrl(bucket: Bucket, path: string) {
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Endereço do arquivo inteiro. */
export function imageUrl(bucket: Bucket, path: string | null) {
  return path ? publicUrl(bucket, path) : null;
}

/** As duas versões. Imagens antigas (de antes das miniaturas) não têm a miniatura: quem mostra cai no inteiro. */
export function imageSources(bucket: Bucket, path: string | null | undefined): ImageSources | null {
  return path ? { thumb: publicUrl(bucket, thumbPath(path)), full: publicUrl(bucket, path) } : null;
}

/**
 * Envia as duas versões para a pasta `folder` (a da própria pessoa; a moderação envia para a de quem criou) e
 * retorna o caminho do inteiro.
 */
/**
 * Cada envio ganha um nome novo e nenhum arquivo é regravado: dá para o navegador e a CDN guardarem por um ano.
 * Quem volta a ver a mesma imagem não gasta banda (o plano gratuito do Supabase tem pouca).
 */
const CACHE_FOR_A_YEAR = '31536000';

export async function uploadImage(bucket: Bucket, folder: string, image: Pick<PreparedImage, 'full' | 'thumb'>) {
  const extension = image.full.type.split('/')[1] ?? 'jpeg';
  const path = `${folder}/${Date.now()}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, image.full, {
    contentType: image.full.type,
    cacheControl: CACHE_FOR_A_YEAR,
  });
  if (error) throw error;
  const thumb = await supabase.storage
    .from(bucket)
    .upload(thumbPath(path), image.thumb, { contentType: image.thumb.type, cacheControl: CACHE_FOR_A_YEAR });
  if (thumb.error) {
    await removeImage(bucket, path);
    throw thumb.error;
  }
  return path;
}

/** Apaga as duas versões. */
export async function removeImage(bucket: Bucket, path: string) {
  // Se falhar, sobra só um arquivo sem uso: não vale interromper a pessoa.
  await supabase.storage.from(bucket).remove([path, thumbPath(path)]);
}
