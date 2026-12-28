import type { Profile } from '@/lib/profile';
import type { ReviewStatus } from '@/lib/review';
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
  status: ReviewStatus;
  created_by: string | null;
};

export type SpotInput = Pick<Spot, 'name' | 'description' | 'latitude' | 'longitude' | 'modalities' | 'photo_path'>;

const SPOT_FIELDS = 'id, name, description, latitude, longitude, modalities, photo_path, status, created_by' as const;

/** Picos do mapa. Os recusados só aparecem para quem criou. */
export async function fetchMapSpots(userId: string) {
  const { data, error } = await supabase
    .from('spots')
    .select(SPOT_FIELDS)
    .or(`status.neq.rejected,created_by.eq.${userId}`)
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

/** Só a moderação edita picos (o banco confere). */
export async function updateSpot(id: string, input: SpotInput) {
  const { error } = await supabase.from('spots').update(input).eq('id', id);
  if (error) throw error;
}

/** Só a moderação apaga picos (o banco confere). A foto sai junto. */
export async function deleteSpot(spot: Pick<Spot, 'id' | 'photo_path'>) {
  const { error } = await supabase.from('spots').delete().eq('id', spot.id);
  if (error) throw error;
  if (spot.photo_path) await removeImage('spot-photos', spot.photo_path);
}
