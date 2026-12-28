import { afterEach, describe, expect, it, vi } from 'vitest';

import { searchAddress } from './geocoding';

afterEach(() => vi.unstubAllGlobals());

describe('searchAddress', () => {
  it('encurta o nome: sem país, região nem CEP, no máximo 4 partes', async () => {
    const fetch = vi.fn(async () =>
      Response.json([
        {
          lat: '-22.9691',
          lon: '-43.1805',
          display_name: 'Avenida Atlântica, 1702, Copacabana, Rio de Janeiro, Região Sudeste, 22021-001, Brasil',
        },
      ]),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(searchAddress('av atlantica 1702')).resolves.toEqual([
      {
        label: 'Avenida Atlântica, 1702, Copacabana, Rio de Janeiro',
        point: { latitude: -22.9691, longitude: -43.1805 },
      },
    ]);
    // Só no Brasil.
    expect(String(fetch.mock.calls[0])).toContain('countrycodes=br');
  });

  it('falha do serviço vira erro (o seletor mostra "não foi possível buscar")', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    await expect(searchAddress('qualquer')).rejects.toThrow();
  });
});
