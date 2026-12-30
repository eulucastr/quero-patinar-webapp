import { useMemo } from 'react';
import Supercluster from 'supercluster';

import type { ContentKind } from '@/lib/kinds';
import type { Point } from '@/lib/location';

// Agrupa os pinos próximos quando o mapa está afastado. De perto (zoom 13 ou mais) só se juntam os pinos que
// ficariam um por cima do outro, para que nenhum fique escondido e impossível de tocar.

/** Até este zoom os pinos se agrupam por proximidade; acima dele, só quando se sobrepõem. */
export const CLUSTER_MAX_ZOOM = 12;
/** Pinos a menos desta distância na tela (px) viram um grupo. */
const RADIUS_PX = 56;
/** De perto: a menos disto (px) um pino cobre o outro (o pino tem 48px de largura). */
const OVERLAP_PX = 40;
/** Até onde vale aproximar para separar pinos; se nem aí eles se separam, a bolha abre a lista. */
export const SEPARATE_MAX_ZOOM = 18;
/** Zoom máximo do mapa (o padrão do MapLibre). */
const MAP_MAX_ZOOM = 22;

export type KindCount = Record<ContentKind, number>;

export type Cluster = Point & { id: number; count: number; kinds: KindCount };

/** Itens que nenhum zoom razoável separa (mesmo ponto ou quase): viram uma lista. */
export type Stack<T> = Point & {
  id: string;
  items: T[];
  kinds: KindCount;
  /** Todos exatamente no mesmo ponto (senão, só muito perto). */
  samePoint: boolean;
};

export type Viewport = { zoom: number; bounds: [west: number, south: number, east: number, north: number] };

type Located = Point & { id: string; kind: ContentKind };

type Props = { item: number } & KindCount;
type Index = Supercluster<Props, KindCount>;

/** Mesmo ponto = até a 5ª casa decimal (cerca de 1 m). */
function spotKey({ latitude, longitude }: Point) {
  return `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}

function countKinds(items: Located[]): KindCount {
  const kinds: KindCount = { spot: 0, group: 0, event: 0 };
  for (const item of items) kinds[item.kind] += 1;
  return kinds;
}

/** Identidade da lista pelos itens, não pelo zoom: continua aberta enquanto o mapa se move. */
function stackOf<T extends Located>(items: T[], center: Point, samePoint: boolean): Stack<T> {
  const id = items
    .map((item) => `${item.kind}-${item.id}`)
    .sort()
    .join('|');
  return { id, latitude: center.latitude, longitude: center.longitude, items, kinds: countKinds(items), samePoint };
}

/** Separa os itens sozinhos dos que dividem o mesmo ponto. */
function stackUp<T extends Located>(items: T[]) {
  const byPoint = new Map<string, T[]>();
  for (const item of items) byPoint.set(spotKey(item), [...(byPoint.get(spotKey(item)) ?? []), item]);
  const singles: T[] = [];
  const stacks: Stack<T>[] = [];
  for (const group of byPoint.values()) {
    if (group.length === 1) singles.push(group[0]);
    else stacks.push(stackOf(group, group[0], true));
  }
  return { singles, stacks };
}

function buildIndex(items: Located[], radius: number, minZoom: number, maxZoom: number): Index {
  const index = new Supercluster<Props, KindCount>({
    radius,
    minZoom,
    maxZoom,
    // Quantos de cada tipo há no grupo (para o anel colorido).
    map: (props) => ({ spot: props.spot, group: props.group, event: props.event }),
    reduce: (total, props) => {
      total.spot += props.spot;
      total.group += props.group;
      total.event += props.event;
    },
  });
  index.load(
    items.map((item, position) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [item.longitude, item.latitude] },
      properties: {
        item: position,
        spot: item.kind === 'spot' ? 1 : 0,
        group: item.kind === 'group' ? 1 : 0,
        event: item.kind === 'event' ? 1 : 0,
      },
    })),
  );
  return index;
}

/** Os dois índices: o de longe (proximidade) e o de perto (só sobreposição). */
export function buildIndexes(items: Located[]) {
  return {
    far: buildIndex(items, RADIUS_PX, 0, CLUSTER_MAX_ZOOM),
    near: buildIndex(items, OVERLAP_PX, CLUSTER_MAX_ZOOM + 1, MAP_MAX_ZOOM),
  };
}

export type Indexes = ReturnType<typeof buildIndexes>;

/** O que desenhar neste zoom: bolhas que aproximam, listas e pinos sozinhos. */
export function groupPins<T extends Located>(indexes: Indexes, items: T[], viewport: Viewport | null) {
  // Antes do mapa informar onde está, mostra cada pino (como de perto).
  if (!viewport) return { clusters: [] as Cluster[], ...stackUp(items) };
  const zoom = Math.floor(viewport.zoom);
  const near = zoom > CLUSTER_MAX_ZOOM;
  const index = near ? indexes.near : indexes.far;
  const clusters: Cluster[] = [];
  const singles: T[] = [];
  const stacks: Stack<T>[] = [];
  for (const feature of index.getClusters(viewport.bounds, zoom)) {
    const [longitude, latitude] = feature.geometry.coordinates;
    const props = feature.properties;
    if (!('cluster' in props && props.cluster)) {
      singles.push(items[(props as Props).item]);
      continue;
    }
    const cluster: Cluster = {
      id: props.cluster_id,
      latitude,
      longitude,
      count: props.point_count,
      kinds: { spot: props.spot, group: props.group, event: props.event },
    };
    // De perto: se nem aproximando tudo eles se separam, aproximar não adianta. Vira a lista.
    if (near && index.getClusterExpansionZoom(cluster.id) > SEPARATE_MAX_ZOOM) {
      const leaves = index.getLeaves(cluster.id, Infinity).map((leaf) => items[leaf.properties.item]);
      const samePoint = leaves.every((item) => spotKey(item) === spotKey(leaves[0]));
      stacks.push(stackOf(leaves, { latitude, longitude }, samePoint));
    } else {
      clusters.push(cluster);
    }
  }
  const loose = stackUp(singles);
  return { clusters, singles: loose.singles, stacks: [...stacks, ...loose.stacks] };
}

export function useClusters<T extends Located>(items: T[], viewport: Viewport | null) {
  const indexes = useMemo(() => buildIndexes(items), [items]);
  const result = useMemo(() => groupPins(indexes, items, viewport), [indexes, items, viewport]);

  /** Zoom em que o grupo se desfaz (para aproximar ao tocar nele). */
  const expansionZoom = (cluster: Cluster) =>
    (viewport && Math.floor(viewport.zoom) > CLUSTER_MAX_ZOOM ? indexes.near : indexes.far).getClusterExpansionZoom(
      cluster.id,
    );

  return { ...result, expansionZoom };
}

/** "12 itens aqui: 5 lugares, 4 grupos e 3 eventos. Aproximar" (ou, no mesmo ponto, "... Ver a lista"). */
export function clusterLabel(count: number, kinds: KindCount, samePoint = false) {
  const parts = [
    kinds.spot && `${kinds.spot} ${kinds.spot === 1 ? 'lugar' : 'lugares'}`,
    kinds.group && `${kinds.group} ${kinds.group === 1 ? 'grupo' : 'grupos'}`,
    kinds.event && `${kinds.event} ${kinds.event === 1 ? 'evento' : 'eventos'}`,
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0];
  return samePoint ? `${count} itens no mesmo ponto: ${list}. Ver a lista` : `${count} itens aqui: ${list}. Aproximar`;
}
