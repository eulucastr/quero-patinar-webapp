import type { Map as MapLibre } from 'maplibre-gl';

import type { Point } from '@/lib/location';

/** Quanto tempo segurar (ms) para contar como "segurar" e não como toque. */
export const LONG_PRESS_MS = 500;
/** Quanto o dedo pode escorregar (px) sem virar um arrasto do mapa. */
const TOLERANCE_PX = 8;

/**
 * Marcar um ponto vazio do mapa: com o dedo, segurando parado por meio segundo; com o mouse, pelo botão
 * direito. Segurar o botão do mouse não conta: com o mouse, segurar é arrastar o mapa (a mãozinha).
 * Só vale no próprio mapa: segurar um pino não dispara. Devolve a função que desliga tudo.
 */
export function listenLongPress(map: MapLibre, onPress: (point: Point) => void) {
  const canvas = map.getCanvas();
  let press: {
    id: number;
    /** Onde o dedo começou e onde está agora (o mapa pode escorregar um pouco junto com ele). */
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    timer: number;
    fired: boolean;
  } | null = null;

  function fire(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    const { lat, lng } = map.unproject([clientX - rect.left, clientY - rect.top]);
    onPress({ latitude: lat, longitude: lng });
  }

  function reset() {
    if (press) window.clearTimeout(press.timer);
    press = null;
  }

  function onPointerDown(event: PointerEvent) {
    // Sobra de um "segurar" anterior que já foi atendido.
    if (press?.fired) press = null;
    if (event.pointerType !== 'touch') return;
    // Segundo dedo (pinça): não é um "segurar".
    if (press || !event.isPrimary) return reset();
    const { pointerId: id, clientX: x, clientY: y } = event;
    const timer = window.setTimeout(() => {
      if (!press) return;
      press.fired = true;
      // Um toquezinho de vibração confirma (onde houver).
      navigator.vibrate?.(15);
      fire(press.lastX, press.lastY);
    }, LONG_PRESS_MS);
    press = { id, x, y, lastX: x, lastY: y, timer, fired: false };
  }

  function onPointerMove(event: PointerEvent) {
    if (!press || press.fired || event.pointerId !== press.id) return;
    press.lastX = event.clientX;
    press.lastY = event.clientY;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TOLERANCE_PX) reset();
  }

  function onPointerEnd(event: PointerEvent) {
    if (!press || event.pointerId !== press.id) return;
    window.clearTimeout(press.timer);
    // Se já disparou, o "touchend" ainda vem depois e precisa saber disso.
    if (!press.fired) press = null;
  }

  function onTouchEnd(event: TouchEvent) {
    // Depois de segurar, soltar o dedo não pode virar um clique (fecharia o que acabou de abrir).
    if (press?.fired) {
      event.preventDefault();
      press = null;
    }
  }

  function onContextMenu(event: MouseEvent) {
    event.preventDefault();
    // No Android, segurar o dedo também abre o menu de contexto: é o mesmo "segurar".
    if (press?.fired) return;
    if (press) {
      window.clearTimeout(press.timer);
      press.fired = true;
      fire(press.lastX, press.lastY);
      return;
    }
    // Botão direito do mouse.
    fire(event.clientX, event.clientY);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  return () => {
    reset();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerEnd);
    canvas.removeEventListener('pointercancel', onPointerEnd);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('contextmenu', onContextMenu);
  };
}
