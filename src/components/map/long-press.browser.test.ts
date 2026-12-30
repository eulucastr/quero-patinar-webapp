import type { Map as MapLibre } from 'maplibre-gl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Point } from '@/lib/location';

import { listenLongPress, LONG_PRESS_MS } from './long-press';

// Um canvas de verdade no lugar do mapa: cada pixel vira uma "coordenada" (x = longitude, y = latitude).
let canvas: HTMLCanvasElement;
let onPress: ReturnType<typeof vi.fn<(point: Point) => void>>;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'fixed', left: '0px', top: '0px', width: '400px', height: '400px' });
  document.body.append(canvas);
  const map = { getCanvas: () => canvas, unproject: ([x, y]: [number, number]) => ({ lng: x, lat: y }) };
  onPress = vi.fn<(point: Point) => void>();
  stop = listenLongPress(map as unknown as MapLibre, onPress);
});

afterEach(() => {
  stop();
  canvas.remove();
  vi.useRealTimers();
});

const pointer = (type: string, x: number, y: number, init: PointerEventInit = {}) =>
  canvas.dispatchEvent(
    new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, bubbles: true, ...init }),
  );
const touch = { pointerType: 'touch' } as const;

describe('segurar no mapa', () => {
  it('segurar o dedo parado por meio segundo marca o ponto', () => {
    pointer('pointerdown', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ latitude: 50, longitude: 100 });
  });

  it('segurar o botão do mouse não marca: com o mouse, segurar é arrastar', () => {
    for (const pointerType of ['mouse', 'pen']) {
      pointer('pointerdown', 100, 50, { pointerType });
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      pointer('pointerup', 100, 50, { pointerType });
    }
    expect(onPress).not.toHaveBeenCalled();
  });

  it('um toque rápido não marca nada', () => {
    pointer('pointerdown', 100, 50, touch);
    pointer('pointerup', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('arrastar o mapa não marca; um tremidinho do dedo, sim (no ponto onde o dedo está)', () => {
    pointer('pointerdown', 100, 50, touch);
    pointer('pointermove', 120, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onPress).not.toHaveBeenCalled();
    pointer('pointerup', 120, 50, touch);

    pointer('pointerdown', 100, 50, touch);
    pointer('pointermove', 104, 53, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ latitude: 53, longitude: 104 });
  });

  it('pinça (segundo dedo) não marca', () => {
    pointer('pointerdown', 100, 50, touch);
    pointer('pointerdown', 200, 50, { ...touch, pointerId: 2, isPrimary: false });
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('soltar o dedo depois de marcar não vira um clique', () => {
    pointer('pointerdown', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    pointer('pointerup', 100, 50, touch);
    const end = new TouchEvent('touchend', { cancelable: true });
    canvas.dispatchEvent(end);
    expect(end.defaultPrevented).toBe(true);
  });

  it('botão direito marca na hora, sem menu do navegador', () => {
    const menu = new MouseEvent('contextmenu', { clientX: 30, clientY: 40, cancelable: true });
    canvas.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ latitude: 40, longitude: 30 });
  });

  it('no Android, o menu de contexto de segurar o dedo não marca duas vezes', () => {
    // Depois do nosso tempo...
    pointer('pointerdown', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    canvas.dispatchEvent(new MouseEvent('contextmenu', { clientX: 100, clientY: 50, cancelable: true }));
    expect(onPress).toHaveBeenCalledTimes(1);
    pointer('pointerup', 100, 50, touch);
    canvas.dispatchEvent(new TouchEvent('touchend', { cancelable: true }));

    // ...ou antes dele.
    onPress.mockClear();
    pointer('pointerdown', 100, 50, touch);
    canvas.dispatchEvent(new MouseEvent('contextmenu', { clientX: 100, clientY: 50, cancelable: true }));
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('depois de um "segurar", o próximo também funciona (mesmo se o touchend não vier)', () => {
    pointer('pointerdown', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    pointer('pointerup', 100, 50, touch);
    pointer('pointerdown', 10, 20, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onPress).toHaveBeenLastCalledWith({ latitude: 20, longitude: 10 });
  });

  it('desligado, não escuta mais nada', () => {
    stop();
    pointer('pointerdown', 100, 50, touch);
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    canvas.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
