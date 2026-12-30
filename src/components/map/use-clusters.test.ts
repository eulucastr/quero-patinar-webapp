import { describe, expect, it } from 'vitest';

import type { ContentKind } from '@/lib/kinds';

import { buildIndexes, clusterLabel, groupPins, SEPARATE_MAX_ZOOM, type Viewport } from './use-clusters';

describe('clusterLabel', () => {
  it('conta cada tipo, no singular e no plural', () => {
    expect(clusterLabel(6, { spot: 6, group: 0, event: 0 })).toBe('6 itens aqui: 6 lugares. Aproximar');
    expect(clusterLabel(2, { spot: 1, group: 1, event: 0 })).toBe('2 itens aqui: 1 lugar e 1 grupo. Aproximar');
    expect(clusterLabel(12, { spot: 5, group: 4, event: 3 })).toBe(
      '12 itens aqui: 5 lugares, 4 grupos e 3 eventos. Aproximar',
    );
  });
});

describe('itens no mesmo ponto', () => {
  it('o nome do grupo diz que abre a lista, não que aproxima', () => {
    expect(clusterLabel(3, { spot: 3, group: 0, event: 0 }, true)).toBe('3 itens no mesmo ponto: 3 lugares. Ver a lista');
  });
});

describe('pinos muito perto, de perto', () => {
  // Em torno do Aterro. 0,0001° de latitude ≈ 11 m.
  const base = { latitude: -22.93, longitude: -43.172 };
  const at = (id: string, metersNorth: number, kind: ContentKind = 'spot') => ({
    id,
    kind,
    latitude: base.latitude + metersNorth / 111_320,
    longitude: base.longitude,
  });
  const viewport = (zoom: number): Viewport => ({ zoom, bounds: [-43.3, -23, -43, -22.8] });
  const group = (items: ReturnType<typeof at>[], zoom: number) => groupPins(buildIndexes(items), items, viewport(zoom));

  it('longe o bastante para não se cobrirem, ficam sozinhos', () => {
    const items = [at('a', 0), at('b', 500)];
    const { clusters, stacks, singles } = group(items, 15);
    expect(clusters).toHaveLength(0);
    expect(stacks).toHaveLength(0);
    expect(singles.map((item) => item.id).sort()).toEqual(['a', 'b']);
  });

  it('um sobre o outro, mas separáveis aproximando: viram uma bolha que aproxima', () => {
    const items = [at('a', 0), at('b', 40, 'event')];
    const { clusters, stacks, singles } = group(items, 14);
    expect(singles).toHaveLength(0);
    expect(stacks).toHaveLength(0);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toMatchObject({ count: 2, kinds: { spot: 1, group: 0, event: 1 } });
    // Aproximando o bastante, cada um volta a ter seu pino.
    expect(group(items, SEPARATE_MAX_ZOOM).singles).toHaveLength(2);
  });

  it('tão perto que nem aproximando se separam: viram a lista', () => {
    const items = [at('a', 0), at('b', 4, 'group'), at('c', 500)];
    for (const zoom of [13, 16, SEPARATE_MAX_ZOOM]) {
      const { clusters, stacks, singles } = group(items, zoom);
      expect(clusters).toHaveLength(0);
      expect(singles.map((item) => item.id)).toEqual(['c']);
      expect(stacks).toHaveLength(1);
      expect(stacks[0].items.map((item) => item.id).sort()).toEqual(['a', 'b']);
      expect(stacks[0]).toMatchObject({ samePoint: false, kinds: { spot: 1, group: 1, event: 0 } });
    }
    // Além do limite, quem aproxima à mão ainda vê os dois separados.
    expect(group(items, 20).singles).toHaveLength(3);
  });

  it('a lista tem a mesma identidade em qualquer zoom (continua aberta ao mover o mapa)', () => {
    const items = [at('a', 0), at('b', 4)];
    expect(group(items, 14).stacks[0].id).toBe(group(items, 19).stacks[0].id);
  });

  it('no mesmo ponto exato, a lista diz isso', () => {
    const items = [at('a', 0), at('b', 0)];
    for (const zoom of [13, 16, 22]) expect(group(items, zoom).stacks[0].samePoint).toBe(true);
  });
});
