import type { Point } from '@/lib/location';

// Cidade a partir de coordenadas e vice-versa, pelo Nominatim (OpenStreetMap).
// Regras de uso: no máximo 1 pedido por segundo. Para muito tráfego, troque por um serviço pago.
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const TIMEOUT_MS = 8000;

type Address = { city?: string; town?: string; village?: string; municipality?: string };

/** Nome da cidade de um ponto, ou null se não der para descobrir. */
export async function cityAt({ latitude, longitude }: Point): Promise<string | null> {
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      lat: String(latitude),
      lon: String(longitude),
      zoom: '10',
      'accept-language': 'pt-BR',
    });
    const response = await fetch(`${NOMINATIM}/reverse?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const { address } = (await response.json()) as { address?: Address };
    const city = address?.city ?? address?.town ?? address?.municipality ?? address?.village;
    return city ? city.slice(0, 60) : null;
  } catch {
    return null;
  }
}

/** Coordenadas de uma cidade brasileira, ou null se não der para achar. */
export async function findCity(city: string): Promise<Point | null> {
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      q: `${city}, Brasil`,
      limit: '1',
      'accept-language': 'pt-BR',
    });
    const response = await fetch(`${NOMINATIM}/search?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const [place] = (await response.json()) as { lat: string; lon: string }[];
    return place ? { latitude: Number(place.lat), longitude: Number(place.lon) } : null;
  } catch {
    return null;
  }
}

export type AddressResult = { label: string; point: Point };

/** "Rua X, 10, Botafogo, Rio de Janeiro, Região Sudeste, 22250-040, Brasil" → "Rua X, 10, Botafogo, Rio de Janeiro". */
function shortLabel(displayName: string) {
  return displayName
    .split(', ')
    .filter((part) => part !== 'Brasil' && !/^Região /.test(part) && !/^\d{5}-?\d{3}$/.test(part))
    .slice(0, 4)
    .join(', ');
}

/**
 * Endereços no Brasil para um texto (rua, número, bairro, lugar conhecido). Lança erro se o serviço falhar.
 * Pelas regras do Nominatim, só busca quando a pessoa pede (nada de buscar a cada letra).
 */
export async function searchAddress(query: string): Promise<AddressResult[]> {
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    countrycodes: 'br',
    limit: '5',
    'accept-language': 'pt-BR',
  });
  const response = await fetch(`${NOMINATIM}/search?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`nominatim ${response.status}`);
  const places = (await response.json()) as { lat: string; lon: string; display_name: string }[];
  return places.map((place) => ({
    label: shortLabel(place.display_name),
    point: { latitude: Number(place.lat), longitude: Number(place.lon) },
  }));
}
