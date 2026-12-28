import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { close } from 'ionicons/icons';
import { Marker, type MapRef } from 'react-map-gl/maplibre';

import { GroupLogo } from '@/components/group/group-logo';
import { AppMap } from '@/components/map/app-map';
import { ClusterPin } from '@/components/map/cluster-pin';
import { MapPin } from '@/components/map/map-pin';
import { MapSheet } from '@/components/map/map-sheet';
import { MapTopBar } from '@/components/map/map-top-bar';
import { clusterLabel, useClusters, type Cluster, type Stack, type Viewport } from '@/components/map/use-clusters';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { useDialogs } from '@/components/ui/dialogs';
import { usePageTitle } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { useAuth } from '@/lib/auth';
import { dayLabel, isHappeningNow, timeRange } from '@/lib/dates';
import { distanceTo, formatDistance } from '@/lib/distance';
import { logoUrl } from '@/lib/groups';
import { KIND, type ContentKind } from '@/lib/kinds';
import {
  CLOSE_ZOOM,
  getPosition,
  hasLocationPermission,
  LocationError,
  nearest,
  RIO_DE_JANEIRO,
  type Point,
  type View,
} from '@/lib/location';
import { matchesFilter, type Filter, type SearchItem } from '@/lib/map-filter';
import { useIsDesktop } from '@/lib/media';
import { labelFor, MODALITIES } from '@/lib/profile';
import { mapDataQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';
import type { ReviewStatus } from '@/lib/review';
import { imageUrl } from '@/lib/storage';

type Search = { lat?: number; lng?: number };

function coordinate(value: unknown) {
  const number = Number(value);
  return value !== undefined && Number.isFinite(number) ? number : undefined;
}

export const Route = createFileRoute('/_tabs/')({
  // Preenchidos quando a moderação pede para ver um local.
  validateSearch: (search): Search => ({
    lat: coordinate(search.lat),
    lng: coordinate(search.lng),
  }),
  component: MapaScreen,
});

const NEAR_ZOOM = 13.5;

type Item = Point & {
  id: string;
  kind: ContentKind;
  name: string;
  status: ReviewStatus;
  image: string | null;
};

/**
 * Onde o mapa abre: a posição atual, se a pessoa já tiver permitido; senão o Rio,
 * e o mapa vai até ela quando a permissão for dada.
 */
function useInitialView(onLater: (point: Point) => void) {
  const [view, setView] = useState<View | null>(null);
  const found = useEffectEvent(onLater);

  useEffect(() => {
    let active = true;
    (async () => {
      if (await hasLocationPermission()) {
        try {
          const point = await getPosition(6000);
          if (active) setView({ ...point, zoom: NEAR_ZOOM });
          found(point);
          return;
        } catch {
          // Fica no Rio.
        }
      }
      if (!active) return;
      setView(RIO_DE_JANEIRO);
      getPosition().then(
        (point) => active && found(point),
        () => {},
      );
    })();
    return () => {
      active = false;
    };
  }, []);

  return view;
}

function MapaScreen() {
  usePageTitle('Mapa');
  const { lat, lng } = Route.useSearch();
  const mapRef = useRef<MapRef>(null);
  const desktop = useIsDesktop();
  const { session, isAdmin } = useAuth();
  const userId = session!.user.id;
  const { alert } = useDialogs();
  const { data, isError, refetch } = useQuery(mapDataQuery(userId));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>({ kind: 'all', modality: null });
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  // Distâncias iguais às das listas: da localização atual ou, sem ela, do CEP.
  const reference = useReference();

  const spots = (data?.spots ?? []).filter((item) => matchesFilter(filter, 'spot', item.modalities));
  const groups = (data?.groups ?? []).filter(() => matchesFilter(filter, 'group'));
  const events = (data?.events ?? []).filter((item) => matchesFilter(filter, 'event', item.modalities));
  const items: Item[] = [
    ...spots.map((spot) => ({
      ...spot,
      kind: 'spot' as const,
      image: imageUrl('spot-photos', spot.photo_path),
    })),
    ...groups.map((group) => ({
      ...group,
      latitude: group.latitude!,
      longitude: group.longitude!,
      kind: 'group' as const,
      image: logoUrl(group.logo_path),
    })),
    ...events.map((event) => ({
      ...event,
      name: event.title,
      kind: 'event' as const,
      image: null,
    })),
  ];
  const distanceOf = (point: Point) => {
    const km = distanceTo(reference.point, point);
    return km === null ? null : formatDistance(km);
  };
  // O pino escolhido nunca entra num grupo: fica à vista enquanto os detalhes estão abertos.
  const selectedItem = items.find((item) => item.id === selectedId);
  const { clusters, singles, stacks, expansionZoom } = useClusters(
    items.filter((item) => item.id !== selectedId),
    viewport,
  );
  const pins = selectedItem ? [...singles, selectedItem] : singles;
  // Lista aberta de um ponto com vários itens (nenhum zoom os separa).
  const [stackId, setStackId] = useState<string | null>(null);
  const openStack = stacks.find((stack) => stack.id === stackId) ?? null;

  function clearSelection() {
    setSelectedId(null);
    setStackId(null);
  }

  const spot = spots.find((item) => item.id === selectedId);
  const group = groups.find((item) => item.id === selectedId);
  const event = events.find((item) => item.id === selectedId);
  const photo = spot ? imageUrl('spot-photos', spot.photo_path) : null;

  /** Área do mapa coberta pelos painéis: o que a pessoa escolhe deve ficar fora dela. */
  function overlayPadding() {
    return desktop
      ? { top: 48, bottom: 48, left: 232 + 420 + 24, right: 72 }
      : { top: 150, bottom: 360, left: 32, right: 32 };
  }

  function flyTo({ latitude, longitude }: Point, zoom?: number) {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [longitude, latitude],
      zoom: zoom ?? Math.max(map.getZoom(), CLOSE_ZOOM),
      padding: overlayPadding(),
      duration: 800,
    });
  }

  // Quando a posição chega depois (permissão dada agora), o mapa vai até ela.
  const initialView = useInitialView((point) => {
    setMe(point);
    if (lat === undefined) flyTo(point, NEAR_ZOOM);
  });

  /** Só move o mapa se o ponto estiver escondido atrás de um painel. */
  function reveal(point: Point) {
    const map = mapRef.current;
    if (!map) return;
    const { x, y } = map.project([point.longitude, point.latitude]);
    const { width, height } = map.getContainer().getBoundingClientRect();
    const pad = overlayPadding();
    const hidden = x < pad.left || x > width - pad.right || y < pad.top || y > height - pad.bottom;
    if (hidden)
      map.easeTo({
        center: [point.longitude, point.latitude],
        padding: pad,
        duration: 500,
      });
  }

  function select(item: Item) {
    setSelectedId(item.id);
    reveal(item);
  }

  /** Onde o mapa está (para agrupar os pinos), atualizado no máximo uma vez por quadro. */
  const frame = useRef(0);
  function trackViewport() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      // A área inteira do mapa na tela, pelos cantos. (getBounds desconta o "padding" dos painéis, que fica
      // gravado no mapa depois de um flyTo, e deixaria de fora pinos que aparecem ao lado do painel.)
      // Uma margem de 60px evita que pinos na borda sumam e voltem ao arrastar.
      const { width, height } = map.getContainer().getBoundingClientRect();
      const margin = 60;
      const corners = [
        map.unproject([-margin, -margin]),
        map.unproject([width + margin, -margin]),
        map.unproject([-margin, height + margin]),
        map.unproject([width + margin, height + margin]),
      ];
      const lngs = corners.map((corner) => corner.lng);
      const lats = corners.map((corner) => corner.lat);
      setViewport({
        zoom: map.getZoom(),
        bounds: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
      });
    });
  }

  function showStack(stack: Stack<Item>) {
    setSelectedId(null);
    setStackId(stack.id);
    reveal(stack);
  }

  function openCluster(cluster: Cluster) {
    clearSelection();
    mapRef.current?.easeTo({
      center: [cluster.longitude, cluster.latitude],
      zoom: Math.min(expansionZoom(cluster), 18),
      duration: 600,
    });
  }

  function countVisible() {
    const bounds = mapRef.current?.getBounds();
    if (bounds) setVisibleCount(items.filter((item) => bounds.contains([item.longitude, item.latitude])).length);
  }

  // Filtro ou dados novos mudam o que está à vista.
  const recount = useEffectEvent(countVisible);
  useEffect(() => recount(), [data, filter]);

  const fromModeration = useEffectEvent((point: Point) => flyTo(point));
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) fromModeration({ latitude: lat, longitude: lng });
  }, [lat, lng]);

  // Esc fecha os detalhes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setSelectedId(null);
      setStackId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A busca olha tudo, mesmo o que o filtro esconde.
  const searchItems: SearchItem[] = [
    ...(data?.spots ?? []).map(({ id, name }) => ({
      id,
      name,
      kind: 'spot' as const,
    })),
    ...(data?.groups ?? []).map(({ id, name }) => ({
      id,
      name,
      kind: 'group' as const,
    })),
    ...(data?.events ?? []).map(({ id, title }) => ({
      id,
      name: title,
      kind: 'event' as const,
    })),
  ];

  function pick({ id, kind }: SearchItem) {
    const pool = { spot: data?.spots, group: data?.groups, event: data?.events }[kind] ?? [];
    const found = pool.find((item) => item.id === id);
    if (!found) return;
    setFilter({ kind: 'all', modality: null });
    setSelectedId(id);
    flyTo({ latitude: found.latitude!, longitude: found.longitude! }, CLOSE_ZOOM);
  }

  function showNearest() {
    const center = mapRef.current?.getCenter();
    const closest = center && nearest(items, { latitude: center.lat, longitude: center.lng });
    if (!closest) return;
    setSelectedId(closest.id);
    flyTo(closest, CLOSE_ZOOM);
  }

  async function locate() {
    setLocating(true);
    try {
      const point = await getPosition();
      setMe(point);
      flyTo(point);
    } catch (cause) {
      if (cause instanceof LocationError && cause.problem === 'denied') {
        alert(
          'Localização bloqueada',
          'Permita o acesso à localização nas configurações do navegador para ver onde você está.',
        );
      } else {
        alert('Não achamos você', 'Confira se a localização do aparelho está ligada e tente de novo.');
      }
    } finally {
      setLocating(false);
    }
  }

  if (!initialView) {
    return (
      <div className="flex h-dvh">
        <LoadingArea />
      </div>
    );
  }

  const sheet = group ? (
    <MapSheet
      key={group.id}
      kind="group"
      title={group.name}
      subtitle={`${group.city} · ${group.memberCount} ${group.memberCount === 1 ? 'participante' : 'participantes'}`}
      image={<GroupLogo uri={logoUrl(group.logo_path)} />}
      status={group.status}
      point={{ latitude: group.latitude!, longitude: group.longitude! }}
      distance={distanceOf({ latitude: group.latitude!, longitude: group.longitude! })}
      onClose={() => setSelectedId(null)}>
      <Link to="/grupo/$id" params={{ id: group.id }} className={buttonClass('group')}>
        Ver grupo
      </Link>
    </MapSheet>
  ) : event ? (
    <MapSheet
      key={event.id}
      kind="event"
      title={event.title}
      subtitle={
        isHappeningNow(new Date(event.starts_at), new Date(event.ends_at))
          ? `Acontecendo agora · ${event.place_name ?? event.city}`
          : `${dayLabel(new Date(event.starts_at))} · ${timeRange(new Date(event.starts_at), new Date(event.ends_at))}`
      }
      status={event.status}
      point={event}
      distance={distanceOf(event)}
      onClose={() => setSelectedId(null)}>
      <p className="text-label text-muted">
        {[event.place_name, event.city].filter(Boolean).join(' · ')}
        {event.group ? ` · ${event.group.name}` : ''} · {event.attendeeCount}{' '}
        {event.attendeeCount === 1 ? 'vai' : 'vão'}
      </p>
      <div className="flex flex-wrap gap-2">
        {event.modalities.map((modality) => (
          <Chip key={modality} label={labelFor(MODALITIES, modality)} />
        ))}
      </div>
      <Link to="/evento/$id" params={{ id: event.id }} className={buttonClass('event')}>
        Ver evento
      </Link>
    </MapSheet>
  ) : spot ? (
    <MapSheet
      key={spot.id}
      kind="spot"
      title={spot.name}
      status={spot.status}
      point={spot}
      distance={distanceOf(spot)}
      onClose={() => setSelectedId(null)}>
      {photo && (
        <img
          src={photo}
          alt={`Foto de ${spot.name}`}
          className="h-[140px] w-full rounded-md object-cover lg:h-[200px]"
        />
      )}
      {!!spot.description && <p className="line-clamp-4 whitespace-pre-line">{spot.description}</p>}
      <div className="flex flex-wrap gap-2">
        {spot.modalities.map((modality) => (
          <Chip key={modality} label={labelFor(MODALITIES, modality)} />
        ))}
      </div>
      {/* Picos só a moderação edita (quem criou recebe um aviso). */}
      {isAdmin && (
        <Link to="/editar-pico/$id" params={{ id: spot.id }} className={buttonClass('spot')}>
          {spot.created_by === userId ? 'Editar pico' : 'Editar como moderação'}
        </Link>
      )}
    </MapSheet>
  ) : openStack ? (
    <Card
      className="animate-slide-up shadow-lift"
      role="region"
      aria-label={`${openStack.items.length} itens neste lugar`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-subtitle">{openStack.items.length} itens neste lugar</h2>
          <p className="text-label text-muted">Estão no mesmo ponto do mapa. Escolha um para ver.</p>
        </div>
        <button
          type="button"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={() => setStackId(null)}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-colors hover:bg-border">
          <Icon icon={close} className="size-[18px]" />
        </button>
      </div>
      <ul className="-mx-2 flex max-h-72 flex-col overflow-y-auto">
        {openStack.items.map((item) => (
          <li key={`${item.kind}-${item.id}`}>
            <button
              type="button"
              onClick={() => {
                setStackId(null);
                select(item);
              }}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-accent">
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${KIND[item.kind].fill}`}>
                <Icon icon={KIND[item.kind].icon} className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="text-label text-muted">{KIND[item.kind].label}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  ) : null;

  // Quando não há nada à vista: em vez de um mapa vazio, um caminho até o conteúdo.
  let hint: ReactNode = null;
  if (isError) {
    hint = (
      <Card>
        <p className="text-danger">Não foi possível carregar o mapa.</p>
        <Button label="Tentar de novo" onClick={() => refetch()} />
      </Card>
    );
  } else if (data && !sheet && items.length === 0 && (filter.kind !== 'all' || filter.modality)) {
    hint = (
      <HintBar text="Nada com esse filtro ainda.">
        <Button
          size="sm"
          variant="accent"
          label="Ver tudo"
          onClick={() => setFilter({ kind: 'all', modality: null })}
        />
      </HintBar>
    );
  } else if (data && !sheet && items.length > 0 && visibleCount === 0) {
    hint = (
      <HintBar text="Nada por aqui ainda.">
        <Button size="sm" label="Ver o mais próximo" onClick={showNearest} />
      </HintBar>
    );
  }

  return (
    <div className="fixed inset-0">
      <AppMap
        ref={mapRef}
        className="map-above-tab-bar h-full"
        zoomControls
        initialView={
          lat !== undefined && lng !== undefined ? { latitude: lat, longitude: lng, zoom: CLOSE_ZOOM } : initialView
        }
        onClick={clearSelection}
        onReady={() => {
          countVisible();
          trackViewport();
        }}
        onMove={trackViewport}
        onMoveEnd={countVisible}>
        {me && (
          <Marker latitude={me.latitude} longitude={me.longitude}>
            <span
              role="img"
              aria-label="Você está aqui"
              className="block size-4 rounded-full border-2 border-white bg-[#0a84ff] shadow-[0_0_0_6px_rgba(10,132,255,0.2)]"
            />
          </Marker>
        )}
        {clusters.map((cluster) => (
          <Marker
            key={`cluster-${cluster.id}`}
            latitude={cluster.latitude}
            longitude={cluster.longitude}
            onClick={(event) => {
              event.originalEvent.stopPropagation();
              openCluster(cluster);
            }}>
            <button
              type="button"
              aria-label={clusterLabel(cluster.count, cluster.kinds)}
              className="block cursor-pointer rounded-full transition-transform hover:scale-110 focus-visible:scale-110">
              <ClusterPin count={cluster.count} kinds={cluster.kinds} />
            </button>
          </Marker>
        ))}
        {stacks.map((stack) => (
          <Marker
            key={`stack-${stack.id}`}
            latitude={stack.latitude}
            longitude={stack.longitude}
            style={{ zIndex: stack.id === stackId ? 2 : 1 }}
            onClick={(event) => {
              event.originalEvent.stopPropagation();
              showStack(stack);
            }}>
            <button
              type="button"
              aria-label={clusterLabel(stack.items.length, stack.kinds, true)}
              aria-pressed={stack.id === stackId}
              className="block cursor-pointer rounded-full transition-transform hover:scale-110 focus-visible:scale-110">
              <ClusterPin count={stack.items.length} kinds={stack.kinds} />
            </button>
          </Marker>
        ))}
        {pins.map((item) => (
          <Marker
            key={`${item.kind}-${item.id}`}
            latitude={item.latitude}
            longitude={item.longitude}
            anchor="bottom"
            style={{ zIndex: item.id === selectedId ? 2 : 1 }}
            onClick={(event) => {
              event.originalEvent.stopPropagation();
              select(item);
            }}>
            <button
              type="button"
              aria-label={`${KIND[item.kind].label}: ${item.name}${distanceOf(item) ? `, a ${distanceOf(item)}` : ''}`}
              aria-pressed={item.id === selectedId}
              title={item.name}
              className="block origin-bottom cursor-pointer rounded-full transition-transform hover:scale-110 focus-visible:scale-110">
              <MapPin kind={item.kind} uri={item.image} selected={item.id === selectedId} distance={distanceOf(item)} />
            </button>
          </Marker>
        ))}
      </AppMap>

      {/* Topo no celular; painel lateral (busca, filtros e detalhes) no computador. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto flex max-h-dvh max-w-xl flex-col gap-3 pt-[max(env(safe-area-inset-top),8px)] lg:inset-x-auto lg:left-rail lg:mx-0 lg:w-panel lg:max-w-none lg:pt-4 lg:pb-4">
        <h1 className="sr-only">Mapa</h1>
        <MapTopBar
          filter={filter}
          onFilter={(next) => {
            setFilter(next);
            setSelectedId(null);
          }}
          items={searchItems}
          onPick={pick}
          locating={locating}
          onLocate={locate}
        />
        {desktop && (sheet || hint) && (
          <div className="pointer-events-auto flex min-h-0 flex-col gap-2 overflow-y-auto px-4 pb-2">
            {hint}
            {sheet}
          </div>
        )}
      </div>

      {!desktop && (sheet || hint) && (
        <div className="absolute inset-x-4 bottom-tab z-10 mx-auto flex max-w-xl flex-col gap-2">
          {hint}
          {sheet}
        </div>
      )}
    </div>
  );
}

function HintBar({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex animate-slide-up items-center justify-between gap-3 rounded-full bg-surface py-1.5 pr-1.5 pl-5 shadow-float">
      <p className="text-label text-muted">{text}</p>
      {children}
    </div>
  );
}
