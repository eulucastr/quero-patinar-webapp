import { PERSON_FIELDS, type Person } from '@/lib/people';
import type { Profile } from '@/lib/profile';
import { visibleFilter, type ReviewStatus } from '@/lib/review';
import { supabase } from '@/lib/supabase';

export type EventGroup = { id: string; name: string; logo_path: string | null };

export type AppEvent = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  place_name: string | null;
  city: string;
  latitude: number;
  longitude: number;
  modalities: Profile['modalities'];
  group_id: string | null;
  status: ReviewStatus;
  created_by: string | null;
  group: EventGroup | null;
  attendeeCount: number;
};

export type EventInput = {
  title: string;
  description: string | null;
  starts_at: string;
  /** null: o banco considera 3 horas de duração. */
  ends_at: string | null;
  place_name: string | null;
  city: string;
  latitude: number;
  longitude: number;
  modalities: Profile['modalities'];
  group_id: string | null;
};

export type Attendee = Person;

// Dica de chave nos embeds: no Supabase, eventos e perfis também se ligam pela tabela de presenças.
const EVENT_FIELDS =
  'id, title, description, starts_at, ends_at, place_name, city, latitude, longitude, modalities, group_id, status, created_by, group:groups!events_group_id_fkey(id, name, logo_path), event_attendees(count)' as const;

type Row = Omit<AppEvent, 'attendeeCount'> & { event_attendees: unknown };

function toEvent({ event_attendees, ...event }: Row): AppEvent {
  const [total] = event_attendees as { count: number }[];
  return { ...event, attendeeCount: total?.count ?? 0 };
}

/** Eventos pelos ids (os de uma pessoa, no perfil dela), do mais recente para o mais antigo. */
export async function fetchEventsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('events').select(EVENT_FIELDS).in('id', ids).order('starts_at', { ascending: false });
  if (error) throw error;
  return (data as unknown as Row[]).map(toEvent);
}

/** Eventos que ainda não acabaram, do mais próximo ao mais distante. Os recusados só aparecem para quem criou. */
export async function fetchUpcomingEvents(userId: string | null, groupId?: string) {
  let query = supabase
    .from('events')
    .select(EVENT_FIELDS)
    .gte('ends_at', new Date().toISOString())
    .or(visibleFilter(userId))
    .order('starts_at')
    .limit(200);
  if (groupId) query = query.eq('group_id', groupId);
  const { data, error } = await query;
  if (error) throw error;
  return (data as unknown as Row[]).map(toEvent);
}

/** Ids dos eventos em que a pessoa disse "Eu vou". */
export async function fetchMyAttendance(userId: string | null) {
  // Visitante não vai a nada (ainda).
  if (!userId) return new Set<string>();
  const { data, error } = await supabase.from('event_attendees').select('event_id').eq('user_id', userId);
  if (error) throw error;
  return new Set(data.map((row) => row.event_id as string));
}

export async function fetchEvent(id: string) {
  const [event, attendees] = await Promise.all([
    supabase.from('events').select(EVENT_FIELDS).eq('id', id).maybeSingle(),
    supabase.from('event_attendees').select(`profiles(${PERSON_FIELDS})`).eq('event_id', id).order('created_at'),
  ]);
  if (event.error) throw event.error;
  if (attendees.error) throw attendees.error;
  return {
    event: event.data ? toEvent(event.data as unknown as Row) : null,
    attendees: attendees.data.map((row) => row.profiles as unknown as Attendee),
  };
}

/** Grupos que a pessoa administra (criou): só esses podem ser ligados a um evento. */
export async function fetchGroupsIAdmin(userId: string) {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, logo_path')
    .eq('created_by', userId)
    .neq('status', 'rejected')
    .order('name');
  if (error) throw error;
  return data as EventGroup[];
}

export async function createEvent(input: EventInput) {
  const { data, error } = await supabase.from('events').insert(input).select('id').single();
  if (error) throw error;
  return data.id as string;
}

export async function updateEvent(id: string, input: EventInput) {
  const { error } = await supabase.from('events').update(input).eq('id', id);
  if (error) throw error;
}

export async function deleteEvent(id: string) {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw error;
}

export async function attendEvent(id: string) {
  const { error } = await supabase.from('event_attendees').insert({ event_id: id });
  if (error) throw error;
}

export async function leaveEvent(id: string, userId: string) {
  const { error } = await supabase.from('event_attendees').delete().eq('event_id', id).eq('user_id', userId);
  if (error) throw error;
}

/** Endereço para compartilhar o evento. */
export function eventUrl(id: string) {
  return `${window.location.origin}/evento/${id}`;
}
