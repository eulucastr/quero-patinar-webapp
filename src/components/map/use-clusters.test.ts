import { describe, expect, it } from 'vitest';

import { clusterLabel } from './use-clusters';

describe('clusterLabel', () => {
  it('conta cada tipo, no singular e no plural', () => {
    expect(clusterLabel(6, { spot: 6, group: 0, event: 0 })).toBe('6 itens aqui: 6 picos. Aproximar');
    expect(clusterLabel(2, { spot: 1, group: 1, event: 0 })).toBe('2 itens aqui: 1 pico e 1 grupo. Aproximar');
    expect(clusterLabel(12, { spot: 5, group: 4, event: 3 })).toBe(
      '12 itens aqui: 5 picos, 4 grupos e 3 eventos. Aproximar',
    );
  });
});

describe('itens no mesmo ponto', () => {
  it('o nome do grupo diz que abre a lista, não que aproxima', () => {
    expect(clusterLabel(3, { spot: 3, group: 0, event: 0 }, true)).toBe('3 itens no mesmo lugar: 3 picos. Ver a lista');
  });
});
