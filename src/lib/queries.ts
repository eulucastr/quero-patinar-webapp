import { queryOptions } from '@tanstack/react-query';

import { fetchEvent, fetchGroupsIAdmin, fetchMyAttendance, fetchUpcomingEvents } from '@/lib/events';
import { findCity } from '@/lib/geocoding';
import { fetchNotifications, fetchNotificationSettings, fetchUnreadCount } from '@/lib/notifications';
import { fetchGroup, fetchMapGroups, fetchMyGroups } from '@/lib/groups';
import { RIO_DE_JANEIRO, type View } from '@/lib/location';
import { queryClient } from '@/lib/query';
import { fetchReviewDetail, fetchReviewItems, type ReviewKind, type ReviewStatus } from '@/lib/review';
import { DEFAULT_MODALITIES, fetchModalities } from '@/lib/modalities';
import { fetchActivity, fetchPublicProfile, fetchSpotFans } from '@/lib/people';
import { fetchSpotAttributes } from '@/lib/spot-attributes';
import { fetchFavoriteSpotIds, fetchMapSpots, fetchSpot } from '@/lib/spots';
import { fetchTeam } from '@/lib/team';
import { fetchProfileStats } from '@/lib/stats';

// Consultas do app, com as chaves do cache. Depois de salvar algo, `refreshAll` atualiza tudo.

export const mapDataQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['map', userId],
    queryFn: async () => {
      const [groups, spots, events] = await Promise.all([
        fetchMapGroups(userId),
        fetchMapSpots(userId),
        fetchUpcomingEvents(userId),
      ]);
      return { groups, spots, events };
    },
  });

export const myGroupsQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['my-groups', userId],
    queryFn: () => fetchMyGroups(userId),
  });

/** Todos os grupos com local (para achar grupos perto na Comunidade). */
export const allGroupsQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['groups-all', userId],
    queryFn: () => fetchMapGroups(userId),
  });

export const spotQuery = (id: string) => queryOptions({ queryKey: ['spot', id], queryFn: () => fetchSpot(id) });

/** Todos os lugares que a pessoa vê (a aba Lugares). Os recusados só para quem criou. */
export const spotsQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['spots', userId],
    queryFn: () => fetchMapSpots(userId),
  });

/** Lugares favoritos de quem está logado (ids). */
export const favoriteSpotsQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['spot-favorites', userId],
    queryFn: () => fetchFavoriteSpotIds(userId),
  });

/**
 * A lista de modalidades. Começa com a de sempre (nada de tela esperando) e busca a do banco logo em seguida;
 * depois, de 10 em 10 minutos, ou na hora depois que a superadmin edita (refreshAll).
 */
/** Os atributos dos lugares (mudam pouco: valem por 10 minutos; editar chama refreshAll). */
export const spotAttributesQuery = () =>
  queryOptions({ queryKey: ['spot-attributes'], queryFn: fetchSpotAttributes, staleTime: 10 * 60 * 1000 });

export const modalitiesQuery = () =>
  queryOptions({
    queryKey: ['modalities'],
    queryFn: fetchModalities,
    initialData: DEFAULT_MODALITIES,
    initialDataUpdatedAt: 0,
    staleTime: 10 * 60 * 1000,
  });

/** O perfil de alguém, pelo @usuário (o link que se compartilha). */
export const publicProfileQuery = (username: string, signedIn: boolean) =>
  queryOptions({
    queryKey: ['person', 'profile', username, signedIn],
    queryFn: () => fetchPublicProfile(username, signedIn),
  });

/** Grupos, lugares e eventos de uma pessoa. */
export const activityQuery = (userId: string) =>
  queryOptions({ queryKey: ['person', 'activity', userId], queryFn: () => fetchActivity(userId) });

/** Quem favoritou um lugar. */
export const spotFansQuery = (spotId: string) =>
  queryOptions({ queryKey: ['spot-fans', spotId], queryFn: () => fetchSpotFans(spotId) });

/** Equipe da moderação (só superadmin). */
export const teamQuery = () => queryOptions({ queryKey: ['team'], queryFn: fetchTeam });

export const groupQuery = (id: string) => queryOptions({ queryKey: ['group', id], queryFn: () => fetchGroup(id) });

export const statsQuery = (userId: string) =>
  queryOptions({
    queryKey: ['stats', userId],
    queryFn: () => fetchProfileStats(userId),
  });

export const reviewItemsQuery = (status: ReviewStatus) =>
  queryOptions({
    queryKey: ['review', status],
    queryFn: () => fetchReviewItems(status),
  });

export const reviewDetailQuery = (kind: ReviewKind, id: string) =>
  queryOptions({
    queryKey: ['review-detail', kind, id],
    queryFn: () => fetchReviewDetail(kind, id),
  });

/** Próximos eventos (todos ou de um grupo). */
export const upcomingEventsQuery = (userId: string | null, groupId?: string) =>
  queryOptions({
    queryKey: ['events', userId, groupId ?? 'all'],
    queryFn: () => fetchUpcomingEvents(userId, groupId),
  });

export const eventQuery = (id: string) => queryOptions({ queryKey: ['event', id], queryFn: () => fetchEvent(id) });

/** Eventos em que a pessoa disse "Eu vou". */
export const myAttendanceQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ['attendance', userId],
    queryFn: () => fetchMyAttendance(userId),
  });

/** Grupos que a pessoa administra: os únicos que ela pode ligar a um evento. */
export const groupsIAdminQuery = (userId: string) =>
  queryOptions({
    queryKey: ['groups-i-admin', userId],
    queryFn: () => fetchGroupsIAdmin(userId),
  });

// Avisos: sem tempo real e sem conferir de tempos em tempos (economiza pedidos). A contagem de novos é buscada ao
// abrir o app, ao trocar de aba (no app: ver AppNav) e ao voltar para a aba do navegador; a lista, ao abrir Avisos.
export const notificationsQuery = (userId: string) =>
  queryOptions({
    queryKey: ['notifications', userId],
    queryFn: () => fetchNotifications(userId),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

export const unreadCountQuery = (userId: string) =>
  queryOptions({
    queryKey: ['notifications-unread', userId],
    queryFn: () => fetchUnreadCount(userId),
    staleTime: 0,
  });

export const notificationSettingsQuery = (userId: string) =>
  queryOptions({ queryKey: ['notification-settings', userId], queryFn: () => fetchNotificationSettings(userId) });

/** Onde fica uma cidade (capa do perfil). Usa o Rio se não der para achar. */
export const cityViewQuery = (city: string) =>
  queryOptions({
    queryKey: ['city-view', city],
    queryFn: async (): Promise<View> => {
      const point = await findCity(city);
      return point ? { ...point, zoom: 11.5 } : RIO_DE_JANEIRO;
    },
    staleTime: Infinity,
  });

/** Depois de criar, editar ou apagar algo: as telas abertas buscam os dados de novo. */
export function refreshAll() {
  // O mapa da cidade e a posição de referência não mudam quando algo é salvo.
  return queryClient.invalidateQueries({
    predicate: (query) => !['city-view', 'reference'].includes(query.queryKey[0] as string),
  });
}
