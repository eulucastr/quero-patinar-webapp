import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  answerLocationConsent,
  askLocationConsent,
  isLocationConsentOpen,
  subscribeLocationConsent,
} from './location-consent';

function permission(state: PermissionState | 'unknown') {
  vi.spyOn(navigator.permissions, 'query').mockImplementation(() =>
    state === 'unknown' ? Promise.reject(new Error('sem suporte')) : Promise.resolve({ state } as PermissionStatus),
  );
}

/** Espera a explicação abrir (a consulta da permissão é assíncrona). */
async function opened() {
  await vi.waitUntil(isLocationConsentOpen);
}

beforeEach(() => localStorage.removeItem('quero-patinar:localizacao'));
afterEach(() => {
  if (isLocationConsentOpen()) answerLocationConsent(false);
  vi.restoreAllMocks();
});

describe('explicação antes do pedido de localização', () => {
  it('já permitida ou bloqueada: segue sem explicar (o navegador nem perguntaria)', async () => {
    permission('granted');
    expect(await askLocationConsent('auto')).toBe(true);
    permission('denied');
    expect(await askLocationConsent('auto')).toBe(true);
    expect(isLocationConsentOpen()).toBe(false);
  });

  it('ainda sem resposta: explica; vários pedidos juntos dividem a mesma explicação', async () => {
    permission('prompt');
    const changes = vi.fn();
    const stop = subscribeLocationConsent(changes);
    const map = askLocationConsent('auto');
    const distances = askLocationConsent('auto');
    await opened();
    answerLocationConsent(true);
    expect(await map).toBe(true);
    expect(await distances).toBe(true);
    expect(changes).toHaveBeenCalledTimes(2); // abriu uma vez, fechou uma vez
    stop();
  });

  it('"Agora não": o app não pergunta sozinho de novo, mas a pessoa ainda pode pedir', async () => {
    permission('prompt');
    const first = askLocationConsent('auto');
    await opened();
    answerLocationConsent(false);
    expect(await first).toBe(false);

    expect(await askLocationConsent('auto')).toBe(false);
    expect(isLocationConsentOpen()).toBe(false);

    const asked = askLocationConsent('user');
    await opened();
    answerLocationConsent(true);
    expect(await asked).toBe(true);
  });

  it('depois de aceitar uma vez, não explica de novo (só o pedido do navegador)', async () => {
    permission('prompt');
    const first = askLocationConsent('auto');
    await opened();
    answerLocationConsent(true);
    await first;
    expect(await askLocationConsent('auto')).toBe(true);
    permission('unknown');
    expect(await askLocationConsent('auto')).toBe(true);
    expect(isLocationConsentOpen()).toBe(false);
  });
});
