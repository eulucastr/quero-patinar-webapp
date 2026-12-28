import { supabase } from '@/lib/supabase';

export type Bucket = 'group-logos' | 'spot-photos';

export function imageUrl(bucket: Bucket, path: string | null) {
  return path ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl : null;
}

/** Envia a imagem já preparada (lib/image.ts) para a pasta da pessoa e retorna o caminho salvo. */
export async function uploadImage(bucket: Bucket, userId: string, image: Blob) {
  const extension = image.type.split('/')[1] ?? 'jpeg';
  const path = `${userId}/${Date.now()}.${extension}`;
  const { error } = await supabase.storage.from(bucket).upload(path, image, { contentType: image.type });
  if (error) throw error;
  return path;
}

export async function removeImage(bucket: Bucket, path: string) {
  // Se falhar, sobra só um arquivo sem uso: não vale interromper a pessoa.
  await supabase.storage.from(bucket).remove([path]);
}
