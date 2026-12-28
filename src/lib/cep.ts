import type { Point } from '@/lib/location';

// CEP: endereço pelo ViaCEP (com a BrasilAPI de reserva) e ponto aproximado pelo Nominatim (OpenStreetMap).
// Todos aceitam pedidos direto do navegador. O Nominatim pede no máximo 1 pedido por segundo.

const TIMEOUT_MS = 8000;
const NOMINATIM = 'https://nominatim.openstreetmap.org';

export type CepAddress = {
  cep: string; // só os 8 dígitos
  city: string;
  state: string; // UF
  district: string;
  street: string;
};

export class CepError extends Error {
  constructor(public problem: 'invalid' | 'not-found' | 'unavailable') {
    super(problem);
  }
}

/** Só os dígitos, no máximo 8. */
export function cepDigits(text: string) {
  return text.replace(/\D/g, '').slice(0, 8);
}

/** "22250040" → "22250-040" (também serve para máscara enquanto se digita). */
export function formatCep(text: string) {
  const digits = cepDigits(text);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

export function isCepComplete(text: string) {
  return cepDigits(text).length === 8;
}

async function getJson(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return {
    status: response.status,
    ok: response.ok,
    body: response.ok ? await response.json() : null,
  };
}

async function fromViaCep(cep: string): Promise<CepAddress | null> {
  const { ok, body } = await getJson(`https://viacep.com.br/ws/${cep}/json/`);
  if (!ok) throw new CepError('unavailable');
  const data = body as {
    erro?: boolean | string;
    localidade?: string;
    uf?: string;
    bairro?: string;
    logradouro?: string;
  };
  if (data.erro || !data.localidade) return null;
  return {
    cep,
    city: data.localidade,
    state: data.uf ?? '',
    district: data.bairro ?? '',
    street: data.logradouro ?? '',
  };
}

async function fromBrasilApi(cep: string): Promise<CepAddress | null> {
  const { status, ok, body } = await getJson(`https://brasilapi.com.br/api/cep/v1/${cep}`);
  if (status === 404) return null;
  if (!ok) throw new CepError('unavailable');
  const data = body as {
    city?: string;
    state?: string;
    neighborhood?: string;
    street?: string;
  };
  if (!data.city) return null;
  return {
    cep,
    city: data.city,
    state: data.state ?? '',
    district: data.neighborhood ?? '',
    street: data.street ?? '',
  };
}

/** Endereço de um CEP. Lança CepError se não existir ou se os serviços estiverem fora do ar. */
export async function lookupCep(text: string): Promise<CepAddress> {
  const cep = cepDigits(text);
  if (cep.length !== 8) throw new CepError('invalid');
  let address: CepAddress | null;
  try {
    address = await fromViaCep(cep);
  } catch {
    try {
      address = await fromBrasilApi(cep);
    } catch {
      throw new CepError('unavailable');
    }
  }
  if (!address) throw new CepError('not-found');
  return { ...address, city: address.city.slice(0, 60) };
}

async function search(params: Record<string, string>): Promise<Point | null> {
  try {
    const query = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      countrycodes: 'br',
      ...params,
    });
    const { ok, body } = await getJson(`${NOMINATIM}/search?${query}`);
    const [place] = ok ? (body as { lat: string; lon: string }[]) : [];
    return place ? { latitude: Number(place.lat), longitude: Number(place.lon) } : null;
  } catch {
    return null;
  }
}

/**
 * Ponto aproximado do CEP: a rua, senão o bairro, senão o centro da cidade.
 * null se o serviço de mapas não responder (o CEP continua valendo; o ponto é buscado de novo depois).
 */
export async function locateCep(address: CepAddress): Promise<Point | null> {
  const { street, district, city, state } = address;
  const attempts: Record<string, string>[] = [];
  if (street) attempts.push({ street, city, state });
  if (district) attempts.push({ q: `${district}, ${city}, ${state}` });
  attempts.push({ city, state });
  for (const params of attempts) {
    const point = await search(params);
    if (point) return point;
  }
  return null;
}
