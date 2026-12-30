import { supabase } from '@/lib/supabase';

export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type ReviewKind = 'group' | 'spot' | 'event';

export type ReviewItem = {
  kind: ReviewKind;
  id: string;
  name: string;
  description: string | null;
  imagePath: string | null;
  latitude: number | null;
  longitude: number | null;
  author: string | null;
};

const client = () => supabase;

type Row = Omit<ReviewItem, 'kind' | 'imagePath' | 'author' | 'name'> & {
  name?: string;
  title?: string;
  logo_path?: string | null;
  photo_path?: string | null;
  author: unknown;
};

function toItem(kind: ReviewKind) {
  return ({ logo_path, photo_path, author, name, title, ...row }: Row): ReviewItem => ({
    ...row,
    kind,
    name: name ?? title ?? '',
    imagePath: logo_path ?? photo_path ?? null,
    author: (author as { username: string } | null)?.username ?? null,
  });
}

/** Só quem administra consegue ver os recusados: o banco garante isso. */
export async function fetchReviewItems(status: ReviewStatus): Promise<ReviewItem[]> {
  const [groups, spots, events] = await Promise.all([
    client()
      .from('groups')
      .select('id, name, description, logo_path, latitude, longitude, author:profiles!groups_created_by_fkey(username)')
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(100),
    client()
      .from('spots')
      .select('id, name, description, photo_path, latitude, longitude, author:profiles(username)')
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(100),
    client()
      .from('events')
      .select('id, title, description, latitude, longitude, author:profiles!events_created_by_fkey(username)')
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  if (groups.error) throw groups.error;
  if (spots.error) throw spots.error;
  if (events.error) throw events.error;

  return [
    ...(events.data as Row[]).map(toItem('event')),
    ...(groups.data as Row[]).map(toItem('group')),
    ...(spots.data as Row[]).map(toItem('spot')),
  ];
}

export async function setReviewStatus(kind: ReviewKind, id: string, status: ReviewStatus) {
  const { error } = await client().rpc('set_review_status', {
    p_kind: kind,
    p_id: id,
    p_status: status,
  });
  if (error) throw error;
}

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: 'Pendente',
  approved: 'Aprovado',
  rejected: 'Recusado',
};

export type ReviewDetail = {
  name: string;
  description: string | null;
  imagePath: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ReviewStatus;
  author: string | null;
  createdAt: string;
  city: string | null; // grupos e eventos
  modalities: string[]; // lugares e eventos
  attributes: string[]; // só lugares
  startsAt: string | null; // só eventos
  endsAt: string | null; // só eventos
  members: { id: string; username: string; name: string }[] | null; // só grupos
};

const COMMON = 'description, latitude, longitude, status, created_at';

const DETAIL = {
  group: {
    table: 'groups',
    fields: `name, ${COMMON}, city, logo_path, author:profiles!groups_created_by_fkey(username)`,
  },
  spot: {
    table: 'spots',
    fields: `name, ${COMMON}, modalities, attributes, photo_path, author:profiles(username)`,
  },
  event: {
    table: 'events',
    fields: `title, ${COMMON}, city, modalities, starts_at, ends_at, author:profiles!events_created_by_fkey(username)`,
  },
} as const;

export async function fetchReviewDetail(kind: ReviewKind, id: string): Promise<ReviewDetail> {
  const isGroup = kind === 'group';
  const { table, fields } = DETAIL[kind];
  const { data, error } = await client().from(table).select(fields).eq('id', id).single();
  if (error) throw error;

  let members: ReviewDetail['members'] = null;
  if (isGroup) {
    const result = await client()
      .from('group_members')
      .select('profiles(id, username, name)')
      .eq('group_id', id)
      .order('joined_at');
    if (result.error) throw result.error;
    members = result.data.map((row) => row.profiles as unknown as NonNullable<ReviewDetail['members']>[number]);
  }

  const row = data as unknown as Record<string, unknown>;
  return {
    name: (row.name ?? row.title) as string,
    description: row.description as string | null,
    imagePath: (row.logo_path ?? row.photo_path ?? null) as string | null,
    latitude: row.latitude as number | null,
    longitude: row.longitude as number | null,
    status: row.status as ReviewStatus,
    author: (row.author as { username: string } | null)?.username ?? null,
    createdAt: row.created_at as string,
    city: (row.city as string | undefined) ?? null,
    modalities: (row.modalities as string[] | undefined) ?? [],
    attributes: (row.attributes as string[] | undefined) ?? [],
    startsAt: (row.starts_at as string | undefined) ?? null,
    endsAt: (row.ends_at as string | undefined) ?? null,
    members,
  };
}

/**
 * Filtro do que aparece para quem pergunta: tudo menos o recusado; quem entrou vê também o que ela criou e foi
 * recusado (o banco confere do mesmo jeito). `userId` null: visitante.
 */
export function visibleFilter(userId: string | null) {
  return userId ? `status.neq.rejected,created_by.eq.${userId}` : 'status.neq.rejected';
}
