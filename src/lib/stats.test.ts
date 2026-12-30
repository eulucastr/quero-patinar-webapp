import { describe, expect, it } from 'vitest';

import { countPlaces } from './stats';

describe('lugares do perfil', () => {
  it('soma os favoritos e os adicionados', () => {
    expect(countPlaces(['a', 'b'], ['c'])).toBe(3);
  });

  it('um lugar favoritado por quem o adicionou conta uma vez', () => {
    expect(countPlaces(['a', 'b'], ['b', 'c'])).toBe(3);
  });

  it('sem nenhum, zero', () => {
    expect(countPlaces([], [])).toBe(0);
  });
});
