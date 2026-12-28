import { useMemo } from 'react';
import Supercluster from 'supercluster';

import type { ContentKind } from '@/lib/kinds';
import type { Point } from '@/lib/location';

// Agrupa os pinos próximos quando o mapa está afastado. De perto (zoom 13 ou mais) cada pino aparece sozinho.

/** Até este zoom os pinos se agrupam; acima dele, nunca. */
export const CLUSTER_MAX_ZOOM = 12;
/** Pinos a menos desta distância na tela (px) viram um grupo. */
const RADIUS_PX = 56;

export type KindCount = Record<ContentKind, number>;

export type Cluster = Point & { id: number; count: number; kinds: KindCount };

/** Vários itens no mesmo ponto: nenhum zoom os separa, então viram uma lista. */
export type Stack<T> = Point & { id: string; items: T[]; kinds: KindCount };

export type Viewport = { zoom: number; bounds: [west: number, south: number, east: number, north: number] };

type Located = Point & { kind: ContentKind };

/** Mesmo ponto = até a 5ª casa decimal (cerca de 1 m). */
function spotKey({ latitude, longitude }: Point) {
  return `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}

/** Separa os itens sozinhos dos que dividem o mesmo ponto. */
function stackUp<T extends Located>(items: T[]) {
  const byPoint = new Map<string, T[]>();
  for (const item of items) byPoint.set(spotKey(item), [...(byPoint.get(spotKey(item)) ?? []), item]);
  const singles: T[] = [];
  const stacks: Stack<T>[] = [];
  for (const [id, group] of byPoint) {
    if (group.length === 1) {
      singles.push(group[0]);
      continue;
    }
    const kinds: KindCount = { spot: 0, group: 0, event: 0 };
    for (const item of group) kinds[item.kind] += 1;
    stacks.push({ id, latitude: group[0].latitude, longitude: group[0].longitude, items: group, kinds });
  }
  return { singles, stacks };
}

export function useClusters<T extends Located>(items: T[], viewport: Viewport | null) {
  const index = useMemo(() => {
    const index = new Supercluster<{ item: number } & KindCount, KindCount>({
      radius: RADIUS_PX,
      maxZoom: CLUSTER_MAX_ZOOM,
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
  }, [items]);

  const result = useMemo(() => {
    // Antes do mapa informar onde está, mostra cada pino (como de perto).
    if (!viewport) return { clusters: [] as Cluster[], ...stackUp(items) };
    const clusters: Cluster[] = [];
    const singles: T[] = [];
    for (const feature of index.getClusters(viewport.bounds, Math.floor(viewport.zoom))) {
      const [longitude, latitude] = feature.geometry.coordinates;
      const props = feature.properties;
      if ('cluster' in props && props.cluster) {
        clusters.push({
          id: props.cluster_id,
          latitude,
          longitude,
          count: props.point_count,
          kinds: { spot: props.spot, group: props.group, event: props.event },
        });
      } else {
        singles.push(items[(props as { item: number }).item]);
      }
    }
    return { clusters, ...stackUp(singles) };
  }, [index, items, viewport]);

  /** Zoom em que o grupo se desfaz (para aproximar ao tocar nele). */
  const expansionZoom = (cluster: Cluster) => index.getClusterExpansionZoom(cluster.id);

  return { ...result, expansionZoom };
}

/** "12 itens aqui: 5 picos, 4 grupos e 3 eventos. Aproximar" (ou, no mesmo ponto, "... Ver a lista"). */
export function clusterLabel(count: number, kinds: KindCount, samePoint = false) {
  const parts = [
    kinds.spot && `${kinds.spot} ${kinds.spot === 1 ? 'pico' : 'picos'}`,
    kinds.group && `${kinds.group} ${kinds.group === 1 ? 'grupo' : 'grupos'}`,
    kinds.event && `${kinds.event} ${kinds.event === 1 ? 'evento' : 'eventos'}`,
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0];
  return samePoint ? `${count} itens no mesmo lugar: ${list}. Ver a lista` : `${count} itens aqui: ${list}. Aproximar`;
}
