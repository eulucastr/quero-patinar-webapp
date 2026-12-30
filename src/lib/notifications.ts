import type { Radius } from '@/lib/distance';
import type { ContentKind } from '@/lib/kinds';
import { supabase } from '@/lib/supabase';

// Avisos: criados pelo banco (recusa ou edição pela moderação, eventos novos dos grupos e perto do CEP).

export type NotificationType = 'rejected' | 'edited' | 'deleted' | 'group_event' | 'nearby_event' | 'photo_removed';

export type AppNotification = {
  id: string;
  type: NotificationType;
  /** 'profile': avisos sobre o próprio perfil (a moderação tirou a foto). */
  subject_kind: ContentKind | 'profile';
  subject_id: string;
  subject_name: string;
  latitude: number | null;
  longitude: number | null;
  starts_at: string | null;
  group_name: string | null;
  distance_km: number | null;
  created_at: string;
  read_at: string | null;
};

export type NotificationSettings = {
  notify_group_events: boolean;
  notify_nearby_km: Exclude<Radius, null> | null;
};

const FIELDS =
  'id, type, subject_kind, subject_id, subject_name, latitude, longitude, starts_at, group_name, distance_km, created_at, read_at';

export async function fetchNotifications(userId: string) {
  const { data, error } = await supabase
    .from('notifications')
    .select(FIELDS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as AppNotification[];
}

export async function fetchUnreadCount(userId: string) {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markAllRead(userId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

export async function deleteNotification(id: string) {
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchNotificationSettings(userId: string) {
  const { data, error } = await supabase
    .from('profiles_private')
    .select('notify_group_events, notify_nearby_km')
    .eq('id', userId)
    .single();
  if (error) throw error;
  return data as NotificationSettings;
}

export async function saveNotificationSettings(userId: string, settings: Partial<NotificationSettings>) {
  const { error } = await supabase.from('profiles_private').update(settings).eq('id', userId);
  if (error) throw error;
}
