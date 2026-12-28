import { useEffect, useEffectEvent, useRef } from 'react';
import type { MapRef } from 'react-map-gl/maplibre';

import { AddressSearch } from '@/components/map/address-search';
import { AppMap } from '@/components/map/app-map';
import { MapPin } from '@/components/map/map-pin';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { ContentKind } from '@/lib/kinds';
import { CLOSE_ZOOM, getPosition, hasLocationPermission, RIO_DE_JANEIRO, type Point } from '@/lib/location';

/** Zoom de rua: perto o bastante para acertar a calçada certa. */
const ADDRESS_ZOOM = 17;

type Props = {
  open: boolean;
  initial: Point | null;
  kind: ContentKind;
  title: string;
  hint: string;
  onConfirm: (point: Point) => void;
  onCancel: () => void;
};

export function LocationPicker({ open, ...props }: Props) {
  if (!open) return null;
  return <Picker {...props} />;
}

/** O pino fica parado no centro e a pessoa arrasta o mapa por baixo dele. */
function Picker({ initial, kind, title, hint, onConfirm, onCancel }: Omit<Props, 'open'>) {
  const mapRef = useRef<MapRef>(null);
  const start = initial ? { ...initial, zoom: CLOSE_ZOOM } : RIO_DE_JANEIRO;
  // O centro atual, mesmo antes de o mapa carregar (aí vale o ponto de partida).
  const center = useRef<Point>({ latitude: start.latitude, longitude: start.longitude });

  const cancel = useEffectEvent(() => onCancel());

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Esc num campo com texto só limpa o campo (comportamento do navegador); senão, fecha o seletor.
      const typing = event.target instanceof HTMLInputElement && event.target.value !== '';
      if (event.key === 'Escape' && !typing) cancel();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    // Sem pino anterior, aproxima de onde a pessoa está, se ela já permitiu a localização.
    if (!initial) {
      hasLocationPermission().then(async (granted) => {
        if (!granted) return;
        try {
          const { latitude, longitude } = await getPosition(6000);
          center.current = { latitude, longitude };
          mapRef.current?.flyTo({ center: [longitude, latitude], zoom: CLOSE_ZOOM });
        } catch {
          // Sem localização, o mapa fica no Rio.
        }
      });
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [initial]);

  return (
    <div role="dialog" aria-modal aria-label={title} className="fixed inset-0 z-50 bg-background">
      <AppMap
        ref={mapRef}
        initialView={start}
        zoomControls
        className="map-above-picker-buttons absolute! inset-0"
        onMoveEnd={({ viewState }) => {
          center.current = { latitude: viewState.latitude, longitude: viewState.longitude };
        }}
      />

      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        {/* O espaço embaixo deixa a ponta do pino exatamente no centro. */}
        <div className="mb-14">
          <MapPin kind={kind} />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-4 top-[max(env(safe-area-inset-top),8px)] z-10 mx-auto max-w-xl pt-2">
        <Card className="pointer-events-auto">
          <h2 className="text-subtitle">{title}</h2>
          <p className="text-label text-muted">{hint}</p>
          <AddressSearch
            onFound={(point) => {
              center.current = point;
              mapRef.current?.flyTo({ center: [point.longitude, point.latitude], zoom: ADDRESS_ZOOM, duration: 900 });
            }}
          />
        </Card>
      </div>

      <div className="absolute inset-x-4 bottom-safe z-10 mx-auto flex max-w-xl flex-col gap-2">
        <Button
          label="Confirmar local"
          variant={kind}
          onClick={() => {
            const live = mapRef.current?.getCenter();
            onConfirm(live ? { latitude: live.lat, longitude: live.lng } : center.current);
          }}
        />
        <Button label="Cancelar" variant="accent" onClick={onCancel} />
      </div>
    </div>
  );
}
