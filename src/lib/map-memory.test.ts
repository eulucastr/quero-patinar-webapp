import { describe, expect, it } from 'vitest';

import { rememberedMapView, rememberMapView } from './map-memory';

describe('posição do mapa entre as abas', () => {
  it('devolve a última posição guardada, só para a mesma conta', () => {
    expect(rememberedMapView('ana')).toBeNull();
    rememberMapView('ana', { latitude: -22.9, longitude: -43.2, zoom: 14 });
    rememberMapView('ana', { latitude: -22.95, longitude: -43.18, zoom: 15.5 });
    expect(rememberedMapView('ana')).toEqual({ latitude: -22.95, longitude: -43.18, zoom: 15.5 });
    expect(rememberedMapView('bruno')).toBeNull();
  });
});
