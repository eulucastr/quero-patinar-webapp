import { Marker } from 'react-map-gl/maplibre';

import { AppMap } from '@/components/map/app-map';
import { MapPin } from '@/components/map/map-pin';
import type { ContentKind } from '@/lib/kinds';
import type { View } from '@/lib/location';

type Props = {
  /** null enquanto o lugar ainda está sendo encontrado. */
  view: View | null;
  height?: number;
  pin?: ContentKind;
};

/**
 * Mapa parado, usado como capa de uma tela. É decorativo: o desenho fica escondido dos leitores de tela
 * (o lugar já aparece escrito na página); só o botão ⓘ dos créditos recebe foco, como no mapa principal.
 */
export function MapHeader({ view, height = 220, pin }: Props) {
  return (
    <div className="bg-accent" style={{ height }}>
      {view && (
        // A key recria o mapa quando o lugar muda (o mapa parado não se move sozinho).
        <AppMap key={`${view.latitude},${view.longitude}`} initialView={view} still className="h-full">
          {pin && (
            <Marker latitude={view.latitude} longitude={view.longitude} anchor="bottom">
              <MapPin kind={pin} />
            </Marker>
          )}
        </AppMap>
      )}
    </div>
  );
}
