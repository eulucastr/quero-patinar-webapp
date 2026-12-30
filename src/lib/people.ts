import { fetchEventsByIds, type AppEvent } from '@/lib/events';
import { fetchMyGroups } from '@/lib/groups';
import type { Profile } from '@/lib/profile';
import { SPOT_FIELDS, type Spot } from '@/lib/spots';
import { imageSources, removeImage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

// Outras pessoas: o perfil que qualquer pessoa logada pode abrir (/perfil/:username) e as listas de gente
// (participantes de um grupo, quem vai a um evento, quem favoritou um lugar).

/** O mínimo para mostrar alguém numa lista: foto (ou iniciais), nome e @usuário. */
export type Person = { id: string; username: string; name: string; avatar_path: string | null };

export const PERSON_FIELDS = 'id, username, name, avatar_path' as const;

/** A foto de perfil (miniatura e inteiro). */
export function avatarImage(path: string | null | undefined) {
  return imageSources('avatars', path);
}

/** O que aparece no perfil de alguém (sem os dados privados: data de nascimento, CEP, ponto de casa). */
export type PublicProfile = Person &
  Pick<Profile, 'city' | 'skates' | 'modalities' | 'level' | 'bio'> & {
    /** Só se a pessoa escolheu mostrar, e só para quem está logado. Idade e gênero nunca aparecem. */
    whatsapp: string | null;
  };

/** `signedIn`: visitantes não pedem o WhatsApp (nem poderiam: a função é só para quem entrou). */
export async function fetchPublicProfile(username: string, signedIn: boolean): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(`${PERSON_FIELDS}, city, skates, modalities, level, bio`)
    .eq('username', username)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!signedIn) return { ...(data as Omit<PublicProfile, 'whatsapp'>), whatsapp: null };
  const details = await supabase.rpc('get_profile_details', { p_user_id: data.id });
  if (details.error) throw details.error;
  const [shared] = (details.data ?? []) as { whatsapp: string | null }[];
  return { ...(data as Omit<PublicProfile, 'whatsapp'>), whatsapp: shared?.whatsapp ?? null };
}

export type Activity = {
  groups: Awaited<ReturnType<typeof fetchMyGroups>>;
  /** Os lugares que a pessoa favoritou ou adicionou (cada um uma vez), com o que ela fez em cada. */
  places: (Spot & { favorite: boolean; added: boolean })[];
  /** Eventos que ainda vão acontecer, do mais próximo ao mais distante. */
  going: AppEvent[];
  /** Eventos que já acabaram, do mais recente ao mais antigo. */
  went: AppEvent[];
};

/** Grupos, lugares e eventos de uma pessoa (o banco só mostra o que quem pergunta pode ver). */
export async function fetchActivity(userId: string): Promise<Activity> {
  const [groups, favorites, added, attendance] = await Promise.all([
    fetchMyGroups(userId),
    supabase.from('spot_favorites').select('spot_id').eq('user_id', userId),
    supabase.from('spots').select(SPOT_FIELDS).eq('created_by', userId).neq('status', 'rejected'),
    supabase.from('event_attendees').select('event_id').eq('user_id', userId),
  ]);
  if (favorites.error) throw favorites.error;
  if (added.error) throw added.error;
  if (attendance.error) throw attendance.error;

  const favoriteIds = new Set(favorites.data.map((row) => row.spot_id as string));
  const addedSpots = added.data as Spot[];
  const missing = [...favoriteIds].filter((id) => !addedSpots.some((spot) => spot.id === id));
  const favoriteSpots = missing.length
    ? await supabase.from('spots').select(SPOT_FIELDS).in('id', missing)
    : { data: [] as Spot[], error: null };
  if (favoriteSpots.error) throw favoriteSpots.error;
  const places = [...addedSpots, ...(favoriteSpots.data as Spot[])]
    .map((spot) => ({ ...spot, favorite: favoriteIds.has(spot.id), added: addedSpots.some((own) => own.id === spot.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const events = await fetchEventsByIds(attendance.data.map((row) => row.event_id as string));
  const now = Date.now();
  const going = events.filter((event) => new Date(event.ends_at).getTime() >= now).reverse();
  const went = events.filter((event) => new Date(event.ends_at).getTime() < now);
  return { groups, places, going, went };
}

/** Quem favoritou um lugar, na ordem em que favoritou. */
export async function fetchSpotFans(spotId: string): Promise<Person[]> {
  const { data, error } = await supabase
    .from('spot_favorites')
    .select(`profiles(${PERSON_FIELDS})`)
    .eq('spot_id', spotId)
    .order('created_at');
  if (error) throw error;
  return data.map((row) => row.profiles as unknown as Person);
}

/** Link para compartilhar um perfil. */
export function profileUrl(username: string) {
  return `${window.location.origin}/perfil/${username}`;
}

// WhatsApp: guardado só com dígitos, como o wa.me usa: 55 + DDD + número.

/** "(21) 98765-4321" (ou já com +55) → "5521987654321"; null se não for um celular/fixo brasileiro. */
export function parseWhatsapp(text: string) {
  let digits = text.replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('55')) digits = digits.slice(2);
  return /^[1-9][1-9]\d{8,9}$/.test(digits) ? `55${digits}` : null;
}

/** "5521987654321" → "(21) 98765-4321" */
export function formatWhatsapp(stored: string) {
  const local = stored.replace(/^55/, '');
  const ddd = local.slice(0, 2);
  const number = local.slice(2);
  const split = number.length - 4;
  return `(${ddd}) ${number.slice(0, split)}-${number.slice(split)}`;
}

/** Máscara enquanto a pessoa digita: "21987654321" → "(21) 98765-4321". */
export function maskWhatsapp(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  const ddd = digits.slice(0, 2);
  const number = digits.slice(2);
  if (number.length <= 4) return `(${ddd}) ${number}`;
  const split = number.length === 9 ? 5 : 4;
  return `(${ddd}) ${number.slice(0, split)}-${number.slice(split)}`;
}

export function whatsappUrl(stored: string) {
  return `https://wa.me/${stored}`;
}

/**
 * A moderação tira a foto de perfil de alguém (só isso: não põe nem troca). A pessoa recebe um aviso; os dois
 * arquivos da foto (inteiro e miniatura) são apagados.
 */
export async function removeProfilePhoto(userId: string) {
  const { data, error } = await supabase.rpc('remove_profile_photo', { p_user_id: userId });
  if (error) throw error;
  if (data) await removeImage('avatars', data as string);
}
