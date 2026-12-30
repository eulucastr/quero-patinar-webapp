import type { Profile } from '@/lib/profile';
import { visibleFilter, type ReviewStatus } from '@/lib/review';
import { removeImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

export type Spot = {
  id: string;
  name: string;
  description: string | null;
  latitude: number;
  longitude: number;
  modalities: Profile['modalities'];
  photo_path: string | null;
  /** Ids do que o lugar tem (ver spot-attributes.ts). */
  attributes: string[];
  status: ReviewStatus;
  created_by: string | null;
};

export type SpotInput = Pick<
  Spot,
  'name' | 'description' | 'latitude' | 'longitude' | 'modalities' | 'photo_path' | 'attributes'
>;

export const SPOT_FIELDS =
  'id, name, description, latitude, longitude, modalities, photo_path, attributes, status, created_by' as const;

/** Lugares do mapa. Os recusados só aparecem para quem criou. */
export async function fetchMapSpots(userId: string | null) {
  const { data, error } = await supabase
    .from('spots')
    .select(SPOT_FIELDS)
    .or(visibleFilter(userId))
    .limit(500);
  if (error) throw error;
  return data as Spot[];
}

export async function createSpot(input: SpotInput) {
  const { error } = await supabase.from('spots').insert(input);
  if (error) throw error;
}

export async function fetchSpot(id: string) {
  const { data, error } = await supabase.from('spots').select(SPOT_FIELDS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Spot | null;
}

/** Só a moderação edita lugares (o banco confere). */
export async function updateSpot(id: string, input: SpotInput) {
  const { error } = await supabase.from('spots').update(input).eq('id', id);
  if (error) throw error;
}

/** Só a moderação apaga lugares (o banco confere). A foto sai junto. */
export async function deleteSpot(spot: Pick<Spot, 'id' | 'photo_path'>) {
  const { error } = await supabase.from('spots').delete().eq('id', spot.id);
  if (error) throw error;
  if (spot.photo_path) await removeImage('spot-photos', spot.photo_path);
}

/**
 * Lugares favoritos de quem está logado (ids). O banco só mostra os próprios, e só de lugares que a pessoa vê:
 * o favorito de um lugar recusado some até ele voltar.
 */
export async function fetchFavoriteSpotIds(userId: string | null) {
  // Visitante não tem favoritos.
  if (!userId) return new Set<string>();
  const { data, error } = await supabase.from('spot_favorites').select('spot_id').eq('user_id', userId);
  if (error) throw error;
  return new Set(data.map((row) => row.spot_id as string));
}

export async function favoriteSpot(spotId: string) {
  const { error } = await supabase.from('spot_favorites').insert({ spot_id: spotId });
  // Já era favorito (dois toques rápidos, outra aba): o resultado é o mesmo.
  if (error && error.code !== '23505') throw error;
}

export async function unfavoriteSpot(spotId: string, userId: string) {
  const { error } = await supabase.from('spot_favorites').delete().eq('spot_id', spotId).eq('user_id', userId);
  if (error) throw error;
}
