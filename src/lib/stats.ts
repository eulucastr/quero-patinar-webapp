import { supabase } from '@/lib/supabase';

/** Quantos lugares diferentes há entre os favoritos e os adicionados (um lugar que está nos dois conta uma vez). */
export function countPlaces(favorites: Iterable<string>, added: Iterable<string>) {
  return new Set([...favorites, ...added]).size;
}

/** Números do perfil: grupos de que participa e lugares (os que favoritou e os que adicionou). */
export async function fetchProfileStats(userId: string) {
  const [groups, favorites, added] = await Promise.all([
    supabase
      .from('group_members')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId),
    // O banco já deixa de fora os favoritos de lugares recusados.
    supabase.from('spot_favorites').select('spot_id').eq('user_id', userId),
    supabase.from('spots').select('id').eq('created_by', userId).neq('status', 'rejected'),
  ]);
  if (groups.error) throw groups.error;
  if (favorites.error) throw favorites.error;
  if (added.error) throw added.error;

  return {
    groups: groups.count ?? 0,
    places: countPlaces(
      favorites.data.map((row) => row.spot_id as string),
      added.data.map((row) => row.id as string),
    ),
  };
}
