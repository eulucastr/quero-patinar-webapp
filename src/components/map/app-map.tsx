import { setWorkerUrl, type Map as MapLibre } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useEffectEvent, useState, type ReactNode, type Ref } from 'react';
import MapGL, {
  AttributionControl,
  NavigationControl,
  type MapLayerMouseEvent,
  type MapRef,
  type ViewStateChangeEvent,
} from 'react-map-gl/maplibre';

import { listenLongPress } from '@/components/map/long-press';
import { useMapStyle } from '@/components/map/map-style';
import type { Point, View } from '@/lib/location';
import { useIsDark } from '@/lib/theme';

// O MapLibre monta o endereço do worker em tempo de execução, e o Vite não o incluiria no build:
// importado com ?url, o arquivo vai junto e o mapa sabe onde achá-lo.
setWorkerUrl(workerUrl);

const LOCALE = {
  'Map.Title': 'Mapa',
  'NavigationControl.ZoomIn': 'Aproximar',
  'NavigationControl.ZoomOut': 'Afastar',
  'NavigationControl.ResetBearing': 'Apontar para o norte',
  'AttributionControl.ToggleAttribution': 'Mostrar créditos do mapa',
  'AttributionControl.MapFeedback': 'Sugerir correção no mapa',
  'Marker.Title': 'Marcador',
  'Popup.Close': 'Fechar',
  'ScaleControl.Meters': 'm',
  'ScaleControl.Kilometers': 'km',
  'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + rolagem para aproximar o mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Use ⌘ + rolagem para aproximar o mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa',
};

type Props = {
  ref?: Ref<MapRef>;
  initialView: View;
  children?: ReactNode;
  /** Mapa parado, usado como capa (sem arrastar nem zoom). */
  still?: boolean;
  className?: string;
  /** Botões de zoom (só aparecem com mouse; no toque fica a pinça). */
  zoomControls?: boolean;
  onClick?: (event: MapLayerMouseEvent) => void;
  /** A cada quadro enquanto o mapa se move (arrastar, zoom). */
  onMove?: (event: ViewStateChangeEvent) => void;
  onMoveEnd?: (event: ViewStateChangeEvent) => void;
  /** O mapa terminou de carregar o estilo. */
  onReady?: (map: MapRef) => void;
  /** Segurou num ponto vazio do mapa (dedo ou mouse), ou clicou com o botão direito. */
  onLongPress?: (point: Point) => void;
};

/** Mapa base do app (MapLibre), no tema claro ou escuro. */
export function AppMap({
  ref,
  initialView,
  children,
  still = false,
  className = '',
  zoomControls = false,
  onClick,
  onMove,
  onMoveEnd,
  onReady,
  onLongPress,
}: Props) {
  const dark = useIsDark();
  const style = useMapStyle(dark);
  const [loaded, setLoaded] = useState<MapLibre | null>(null);

  const longPress = useEffectEvent((point: Point) => onLongPress?.(point));
  const listening = !!onLongPress && !still;
  useEffect(() => {
    if (!loaded || !listening) return;
    return listenLongPress(loaded, longPress);
  }, [loaded, listening]);

  return (
    <div className={`relative bg-accent ${className}`}>
      {style && (
        <MapGL
          ref={ref}
          initialViewState={{
            latitude: initialView.latitude,
            longitude: initialView.longitude,
            zoom: initialView.zoom,
          }}
          mapStyle={style}
          interactive={!still}
          attributionControl={false}
          locale={LOCALE}
          dragRotate={false}
          touchPitch={false}
          pitchWithRotate={false}
          style={{ position: 'absolute', inset: 0 }}
          onLoad={({ target }) => {
            // Os créditos começam recolhidos (ícone ⓘ), para não cobrir o conteúdo.
            target
              .getContainer()
              .querySelector('.maplibregl-compact-show')
              ?.classList.remove('maplibregl-compact-show');
            // Mapa parado é só ilustração: o desenho some para leitores de tela; o botão ⓘ continua acessível.
            if (still) target.getCanvasContainer().setAttribute('aria-hidden', 'true');
            setLoaded(target);
            onReady?.(target as unknown as MapRef);
          }}
          onClick={onClick}
          onMove={onMove}
          onMoveEnd={onMoveEnd}>
          {/* Na capa (mapa parado), o ⓘ fica no alto, longe da foto ou do logo que sobe sobre o mapa. */}
          <AttributionControl compact position={still ? 'top-right' : 'bottom-right'} />
          {zoomControls && <NavigationControl position="bottom-right" showCompass={false} />}
          {children}
        </MapGL>
      )}
    </div>
  );
}
