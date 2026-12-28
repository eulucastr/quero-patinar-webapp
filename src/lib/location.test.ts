import { describe, expect, it } from 'vitest';

import { nearest } from './location';

const copacabana = { latitude: -22.9711, longitude: -43.1822 };

describe('nearest', () => {
  it('acha o item mais perto', () => {
    const items = [
      { id: 'sp', latitude: -23.5874, longitude: -46.6576 },
      { id: 'aterro', latitude: -22.929, longitude: -43.172 },
      { id: 'bh', latitude: -19.932, longitude: -43.938 },
    ];
    expect(nearest(items, copacabana)?.id).toBe('aterro');
  });

  it('considera que um grau de longitude encolhe longe do equador', () => {
    // Em -60° de latitude, 1° a leste vale metade de 1° ao norte.
    const from = { latitude: -60, longitude: 0 };
    const east = { id: 'leste', latitude: -60, longitude: 1.5 };
    const north = { id: 'norte', latitude: -59, longitude: 0 };
    expect(nearest([north, east], from)?.id).toBe('leste');
  });

  it('lista vazia não tem mais próximo', () => {
    expect(nearest([], copacabana)).toBeNull();
  });
});
