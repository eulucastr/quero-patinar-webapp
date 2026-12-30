import { describe, expect, it } from 'vitest';

import { byFavoriteThenDistance } from './place-order';

const row = (name: string, distance: number | null, favorite = false) => ({ spot: { name }, distance, favorite });
const order = (rows: ReturnType<typeof row>[]) => [...rows].sort(byFavoriteThenDistance).map((r) => r.spot.name);

describe('ordem da aba Lugares', () => {
  it('favoritos no topo, mesmo mais longe; depois o mais perto primeiro', () => {
    expect(order([row('Perto', 1), row('Longe favorito', 300, true), row('Médio', 20), row('Favorito perto', 5, true)])).toEqual(
      ['Favorito perto', 'Longe favorito', 'Perto', 'Médio'],
    );
  });

  it('sem como medir a distância, vão para o fim de cada parte, por nome', () => {
    expect(order([row('Zona', null), row('Beira', null), row('Aqui', 2), row('Fav sem local', null, true), row('Fav', 9, true)])).toEqual(
      ['Fav', 'Fav sem local', 'Aqui', 'Beira', 'Zona'],
    );
  });
});
