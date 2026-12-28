import { describe, expect, it } from 'vitest';

import { distanceKm, distanceTo, formatDistance, radiusLabel, withinRadius } from './distance';

const copacabana = { latitude: -22.9711, longitude: -43.1822 };
const ibirapuera = { latitude: -23.5874, longitude: -46.6576 };

describe('distanceKm', () => {
  it('mede em linha reta pela superfície da Terra', () => {
    // Rio → São Paulo em linha reta: por volta de 360 km.
    expect(distanceKm(copacabana, ibirapuera)).toBeGreaterThan(350);
    expect(distanceKm(copacabana, ibirapuera)).toBeLessThan(370);
  });

  it('é zero no mesmo ponto e igual nos dois sentidos', () => {
    expect(distanceKm(copacabana, copacabana)).toBe(0);
    expect(distanceKm(copacabana, ibirapuera)).toBeCloseTo(distanceKm(ibirapuera, copacabana), 9);
  });
});

describe('formatDistance', () => {
  it('metros abaixo de 1 km, de 50 em 50, nunca zero', () => {
    expect(formatDistance(0)).toBe('50 m');
    expect(formatDistance(0.412)).toBe('400 m');
    expect(formatDistance(0.98)).toBe('1 km');
  });

  it('uma casa decimal até 10 km e número inteiro depois, no formato brasileiro', () => {
    expect(formatDistance(2.44)).toBe('2,4 km');
    expect(formatDistance(3)).toBe('3 km');
    expect(formatDistance(38.6)).toBe('39 km');
    expect(formatDistance(1250)).toBe('1.250 km');
  });
});

describe('filtro por raio', () => {
  it('sem referência ou sem local no item, não há distância', () => {
    expect(distanceTo(null, copacabana)).toBeNull();
    expect(distanceTo(copacabana, { latitude: null, longitude: null })).toBeNull();
  });

  it('qualquer distância mostra tudo; com raio, só o que tem distância e está dentro', () => {
    expect(withinRadius(null, null)).toBe(true);
    expect(withinRadius(500, null)).toBe(true);
    expect(withinRadius(4.9, 5)).toBe(true);
    expect(withinRadius(5, 5)).toBe(true);
    expect(withinRadius(5.1, 5)).toBe(false);
    expect(withinRadius(null, 5)).toBe(false);
  });

  it('rótulos do filtro', () => {
    expect(radiusLabel(null)).toBe('Qualquer distância');
    expect(radiusLabel(10)).toBe('Até 10 km');
  });
});
