import { afterEach, describe, expect, it, vi } from 'vitest';

import { cepDigits, CepError, formatCep, isCepComplete, locateCep, lookupCep } from './cep';

function respond(routes: Record<string, { status?: number; body?: unknown } | 'offline'>) {
  const fetch = vi.fn(async (input: string) => {
    const match = Object.entries(routes).find(([prefix]) => input.startsWith(prefix));
    if (!match || match[1] === 'offline') throw new TypeError('Failed to fetch');
    const { status = 200, body } = match[1];
    return new Response(JSON.stringify(body ?? null), { status });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

const VIACEP = 'https://viacep.com.br/ws/';
const BRASILAPI = 'https://brasilapi.com.br/api/cep/v1/';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

describe('formato', () => {
  it('aceita com ou sem traço e mascara enquanto se digita', () => {
    expect(cepDigits('22.250-040 ')).toBe('22250040');
    expect(formatCep('22250')).toBe('22250');
    expect(formatCep('222500')).toBe('22250-0');
    expect(formatCep('2225004099')).toBe('22250-040');
    expect(isCepComplete('22250-04')).toBe(false);
    expect(isCepComplete('22250-040')).toBe(true);
  });
});

describe('lookupCep', () => {
  it('usa o ViaCEP', async () => {
    respond({ [VIACEP]: { body: { localidade: 'Niterói', uf: 'RJ', bairro: 'Centro', logradouro: 'Rua X' } } });
    await expect(lookupCep('24020-005')).resolves.toEqual({
      cep: '24020005',
      city: 'Niterói',
      state: 'RJ',
      district: 'Centro',
      street: 'Rua X',
    });
  });

  it('CEP que não existe', async () => {
    respond({ [VIACEP]: { body: { erro: 'true' } } });
    await expect(lookupCep('99999999')).rejects.toEqual(new CepError('not-found'));
  });

  it('com o ViaCEP fora do ar, tenta a BrasilAPI', async () => {
    respond({ [VIACEP]: 'offline', [BRASILAPI]: { body: { city: 'Recife', state: 'PE', neighborhood: '', street: '' } } });
    await expect(lookupCep('50030230')).resolves.toMatchObject({ city: 'Recife', state: 'PE' });
  });

  it('com os dois fora do ar, avisa que está indisponível', async () => {
    respond({});
    await expect(lookupCep('50030230')).rejects.toMatchObject({ problem: 'unavailable' });
  });

  it('nem consulta um CEP incompleto', async () => {
    const fetch = respond({});
    await expect(lookupCep('5003')).rejects.toMatchObject({ problem: 'invalid' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('locateCep', () => {
  const address = { cep: '24020005', city: 'Niterói', state: 'RJ', district: 'Centro', street: 'Rua X' };

  it('procura pela rua primeiro', async () => {
    const fetch = respond({ [NOMINATIM]: { body: [{ lat: '-22.89', lon: '-43.12' }] } });
    await expect(locateCep(address)).resolves.toEqual({ latitude: -22.89, longitude: -43.12 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain('street=Rua+X');
  });

  it('sem serviço de mapas, devolve null (o CEP continua valendo)', async () => {
    respond({});
    await expect(locateCep(address)).resolves.toBeNull();
  });
});
