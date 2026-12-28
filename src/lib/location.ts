// Localização pelo navegador. A posição é usada só na tela: nunca é enviada ao servidor.

export type Point = { latitude: number; longitude: number };

/** Ponto no mapa com o zoom desejado (equivale à "região" do react-native-maps). */
export type View = Point & { zoom: number };

// Região inicial: Rio de Janeiro. O mapa continua livre para todo o Brasil.
export const RIO_DE_JANEIRO: View = {
  latitude: -22.945,
  longitude: -43.2,
  zoom: 11,
};

/** Zoom de quem quer ver um pico ou grupo de perto. */
export const CLOSE_ZOOM = 15;

export type LocationProblem = 'denied' | 'unavailable' | 'failed';

export class LocationError extends Error {
  constructor(public problem: LocationProblem) {
    super(problem);
  }
}

/** Posição atual. Pede permissão ao navegador se ainda não tiver. */
export function getPosition(timeoutMs = 10000): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new LocationError('unavailable'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) =>
        reject(
          new LocationError(
            error.code === error.PERMISSION_DENIED
              ? 'denied'
              : error.code === error.POSITION_UNAVAILABLE
                ? 'unavailable'
                : 'failed',
          ),
        ),
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 5 * 60 * 1000,
      },
    );
  });
}

/** Situação da permissão de localização, sem abrir o pedido. 'unknown' onde o navegador não informa. */
export async function locationPermission(): Promise<PermissionState | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'unknown';
  }
}

/** true se a pessoa já permitiu a localização (sem abrir o pedido de permissão). */
export async function hasLocationPermission() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
}

/** Distância aproximada, só para comparar (graus ajustados pela latitude). */
export function roughDistance(a: Point, b: Point) {
  const x = (a.longitude - b.longitude) * Math.cos((((a.latitude + b.latitude) / 2) * Math.PI) / 180);
  const y = a.latitude - b.latitude;
  return x * x + y * y;
}

/** O item mais perto de `from`, ou null se a lista estiver vazia. */
export function nearest<T extends Point>(items: T[], from: Point): T | null {
  return items.reduce<T | null>(
    (best, item) => (!best || roughDistance(item, from) < roughDistance(best, from) ? item : best),
    null,
  );
}
