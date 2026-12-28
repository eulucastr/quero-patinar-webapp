import type { Point } from '@/lib/location';

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Distância em linha reta, em km (fórmula de haversine). */
export function distanceKm(a: Point, b: Point) {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const ONE_DECIMAL = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
});
const WHOLE = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** "350 m", "2,4 km", "38 km", "1.250 km". */
export function formatDistance(km: number) {
  const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
  if (meters < 1000) return `${meters} m`;
  if (km < 1) return '1 km';
  return `${(km < 10 ? ONE_DECIMAL : WHOLE).format(km)} km`;
}

/** Raios do filtro de distância (km). null = qualquer distância. */
export const RADII = [2, 5, 10, 25, 50] as const;
export type Radius = (typeof RADII)[number] | null;

export function radiusLabel(radius: Radius) {
  return radius === null ? 'Qualquer distância' : `Até ${radius} km`;
}

type Located = { latitude: number | null; longitude: number | null };

/** Distância de um item com local, ou null se o item ou a referência não tiverem ponto. */
export function distanceTo(from: Point | null, item: Located) {
  if (!from || item.latitude === null || item.longitude === null) return null;
  return distanceKm(from, {
    latitude: item.latitude,
    longitude: item.longitude,
  });
}

/** Com raio, fica só o que está dentro dele (itens sem distância saem). */
export function withinRadius(distance: number | null, radius: Radius) {
  return radius === null || (distance !== null && distance <= radius);
}
