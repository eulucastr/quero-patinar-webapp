import { getPosition, LocationError, locationPermission, type Point } from '@/lib/location';

// Antes do pedido de localização do navegador, o app explica por que quer a localização (LocationConsent).
// Se a pessoa já permitiu ou bloqueou, nada aparece. "Agora não" fica guardado: o app não pergunta sozinho
// de novo; só quando a pessoa pede (o botão de localização do mapa, "Usar minha localização").

/** 'auto': o app quer a posição por conta própria (abrir o mapa, medir distâncias). 'user': a pessoa pediu. */
export type LocationReason = 'auto' | 'user';

const KEY = 'quero-patinar:localizacao';

function remembered(): 'aceitou' | 'agora-nao' | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'aceitou' || value === 'agora-nao' ? value : null;
  } catch {
    return null;
  }
}

function remember(value: 'aceitou' | 'agora-nao') {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Sem armazenamento: a explicação pode aparecer de novo na próxima visita. Tudo bem.
  }
}

// A explicação aberta (uma só, mesmo que várias partes do app peçam ao mesmo tempo).
let pending: { promise: Promise<boolean>; resolve: (ok: boolean) => void } | null = null;
const listeners = new Set<() => void>();

export function subscribeLocationConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isLocationConsentOpen() {
  return pending !== null;
}

/** Resposta da pessoa à explicação: true para seguir ao pedido do navegador. */
export function answerLocationConsent(ok: boolean) {
  if (!pending) return;
  remember(ok ? 'aceitou' : 'agora-nao');
  const { resolve } = pending;
  pending = null;
  listeners.forEach((listener) => listener());
  resolve(ok);
}

/** Pode pedir a localização ao navegador? Mostra a explicação antes, se for preciso. */
export async function askLocationConsent(reason: LocationReason) {
  const state = await locationPermission();
  if (state === 'granted') return true;
  // Bloqueada: o navegador nem mostraria o pedido. Quem chama trata como "negada".
  if (state === 'denied') return true;
  // Quem já aceitou a explicação não a vê de novo: daí em diante, só o pedido do navegador (se ele fechou o
  // pedido sem responder, ou se o navegador não informa a permissão).
  if (remembered() === 'aceitou') return true;
  if (reason === 'auto' && remembered() === 'agora-nao') return false;
  if (!pending) {
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((done) => (resolve = done));
    pending = { promise, resolve };
    listeners.forEach((listener) => listener());
  }
  return pending.promise;
}

/** A posição atual, passando pela explicação. "Agora não" vira LocationError('declined'). */
export async function requestPosition(reason: LocationReason, timeoutMs?: number): Promise<Point> {
  if (!(await askLocationConsent(reason))) throw new LocationError('declined');
  return getPosition(timeoutMs);
}
