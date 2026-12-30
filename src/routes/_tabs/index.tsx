import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { add, bulb, close } from 'ionicons/icons';
import { Marker, type MapLayerMouseEvent, type MapRef } from 'react-map-gl/maplibre';

import { CreateDialog, CreatePopover } from '@/components/create-dialog';
import { GroupLogo } from '@/components/group/group-logo';
import { AppMap } from '@/components/map/app-map';
import { ClusterPin } from '@/components/map/cluster-pin';
import { MapPin } from '@/components/map/map-pin';
import { MapSheet } from '@/components/map/map-sheet';
import { MapTopBar } from '@/components/map/map-top-bar';
import { FavoriteButton } from '@/components/spot/favorite-button';
import {
  clusterLabel,
  SEPARATE_MAX_ZOOM,
  useClusters,
  type Cluster,
  type Stack,
  type Viewport,
} from '@/components/map/use-clusters';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { ViewableImage } from '@/components/ui/stored-image';
import { useDialogs } from '@/components/ui/dialogs';
import { usePageTitle } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { useAuth } from '@/lib/auth';
import { dayLabel, isHappeningNow, timeRange } from '@/lib/dates';
import { distanceTo, formatDistance } from '@/lib/distance';
import { logoImage } from '@/lib/groups';
import { KIND, type ContentKind } from '@/lib/kinds';
import {
  CLOSE_ZOOM,
  getPosition,
  hasLocationPermission,
  LocationError,
  nearest,
  pointSearch,
  RIO_DE_JANEIRO,
  type PointSearch,
  type Point,
  type View,
} from '@/lib/location';
import { matchesFilter, type Filter, type SearchItem } from '@/lib/map-filter';
import { createTipSeen, markCreateTipSeen } from '@/lib/create-tip';
import { requestPosition } from '@/lib/location-consent';
import { useSignInGate } from '@/lib/sign-in-gate';
import { rememberedMapView, rememberMapView } from '@/lib/map-memory';
import { useFinePointer, useIsDesktop, useIsWide } from '@/lib/media';
import { mapDataQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';
import type { ReviewStatus } from '@/lib/review';
import { imageSources, type ImageSources } from '@/lib/storage';
import { useModalities } from '@/lib/use-modalities';

type Search = PointSearch & {
  /** Modo de marcar o ponto para criar algo (o Criar da barra lateral): clicar no mapa escolhe onde. */
  criar?: true;
  /**
   * O pino aberto (lugar, grupo ou evento). Fica no endereço para que dê para voltar a ele: quem entra depois de
   * tentar favoritar volta para o mesmo pino, e o link com o pino aberto pode ser compartilhado.
   */
  item?: string;
};

export const Route = createFileRoute('/_tabs/')({
  // lat e lng: preenchidos quando a moderação pede para ver um local.
  validateSearch: (search): Search => ({
    ...pointSearch(search),
    criar: search.criar === true || search.criar === 'true' ? true : undefined,
    item: typeof search.item === 'string' && search.item ? search.item : undefined,
  }),
  component: MapaScreen,
});

const NEAR_ZOOM = 13.5;

/** A dica de como criar no mapa, até a pessoa tocar em "Entendi" ou criar algo marcado no mapa. */
function useCreateTip(userId: string | null) {
  // Visitantes não veem a dica: criar pede para entrar.
  const [seen, setSeen] = useState(() => !userId || createTipSeen(userId));
  function dismiss() {
    if (userId) markCreateTipSeen(userId);
    setSeen(true);
  }
  return { show: !seen, dismiss };
}

type Item = Point & {
  id: string;
  kind: ContentKind;
  name: string;
  status: ReviewStatus;
  image: ImageSources | null;
};

/**
 * Onde o mapa abre: a posição atual, se a pessoa já tiver permitido; senão o Rio,
 * e o mapa vai até ela quando a permissão for dada.
 */
function useInitialView(memoryKey: string, onLater: (point: Point, move: boolean) => void) {
  // Voltando de outra aba: o mapa abre onde estava, sem voar de novo até a pessoa.
  const [restored] = useState(() => rememberedMapView(memoryKey));
  const [view, setView] = useState<View | null>(restored);
  const found = useEffectEvent(onLater);

  useEffect(() => {
    let active = true;
    (async () => {
      if (restored) {
        // Só atualiza o ponto azul ("você está aqui"), e só se a localização já estiver permitida.
        if (await hasLocationPermission())
          getPosition(6000).then(
            (point) => active && found(point, false),
            () => {},
          );
        return;
      }
      if (await hasLocationPermission()) {
        try {
          const point = await getPosition(6000);
          if (active) setView({ ...point, zoom: NEAR_ZOOM });
          found(point, true);
          return;
        } catch {
          // Fica no Rio.
        }
      }
      if (!active) return;
      setView(RIO_DE_JANEIRO);
      // Sem permissão ainda: o app explica antes de o navegador pedir (e não insiste depois de um "Agora não").
      requestPosition('auto').then(
        (point) => active && found(point, true),
        () => {},
      );
    })();
    return () => {
      active = false;
    };
  }, [restored]);

  return view;
}

function MapaScreen() {
  const { label: modalityName } = useModalities();
  usePageTitle('Mapa');
  const { lat, lng, criar, item: linkedItem } = Route.useSearch();
  const navigate = useNavigate();
  const mapRef = useRef<MapRef>(null);
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const finePointer = useFinePointer();
  const placing = !!criar;
  // Marcando um ponto, os pinos não pegam o clique: ele vai para o mapa (dá para marcar colado num lugar).
  const passThrough = placing ? { pointerEvents: 'none' as const } : undefined;
  const { session, isAdmin } = useAuth();
  // null para visitantes (quem não entrou): veem o mapa, mas criar pede para entrar.
  const userId = session?.user.id ?? null;
  const { requireSignIn } = useSignInGate();
  // A posição do mapa fica guardada por conta (visitantes dividem uma).
  const memoryKey = userId ?? 'visitante';
  const { alert } = useDialogs();
  const { data, isError, refetch } = useQuery(mapDataQuery(userId));
  // Aberto pelo endereço (?item=…): o pino já começa escolhido.
  const [selectedId, setSelectedId] = useState<string | null>(linkedItem ?? null);
  const [filter, setFilter] = useState<Filter>({ kind: 'all', modality: null });
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  // Ponto marcado no mapa (dedo segurado, botão direito ou modo Criar), enquanto a pessoa escolhe o que criar.
  const [draft, setDraft] = useState<Point | null>(null);
  // "Criar sem marcar" (do modo Criar): o painel de escolha sem ponto.
  const [choosingWithoutPoint, setChoosingWithoutPoint] = useState(false);
  const createTip = useCreateTip(userId);
  // Distâncias iguais às das listas: da localização atual ou, sem ela, do CEP.
  const reference = useReference();

  const spots = (data?.spots ?? []).filter((item) => matchesFilter(filter, 'spot', item.modalities));
  const groups = (data?.groups ?? []).filter(() => matchesFilter(filter, 'group'));
  const events = (data?.events ?? []).filter((item) => matchesFilter(filter, 'event', item.modalities));
  const items: Item[] = [
    ...spots.map((spot) => ({
      ...spot,
      kind: 'spot' as const,
      image: imageSources('spot-photos', spot.photo_path),
    })),
    ...groups.map((group) => ({
      ...group,
      latitude: group.latitude!,
      longitude: group.longitude!,
      kind: 'group' as const,
      image: logoImage(group.logo_path),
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
  const photo = spot ? imageSources('spot-photos', spot.photo_path) : null;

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
  const initialView = useInitialView(memoryKey, (point, move) => {
    setMe(point);
    // Com um pino no endereço, o mapa vai até ele (e não até a pessoa).
    if (move && lat === undefined && !linkedItem) flyTo(point, NEAR_ZOOM);
  });

  /**
   * Guarda onde o mapa está, para voltar ao mesmo lugar depois de passar por outra aba. O centro é o da tela
   * inteira (o do MapLibre desconta o espaço dos painéis, que pode mudar até a volta).
   */
  function rememberView() {
    const map = mapRef.current;
    if (!map) return;
    const { width, height } = map.getContainer().getBoundingClientRect();
    const center = map.unproject([width / 2, height / 2]);
    rememberMapView(memoryKey, { latitude: center.lat, longitude: center.lng, zoom: map.getZoom() });
  }

  /**
   * Só move o mapa se o ponto estiver escondido atrás de um painel. `room`: espaço a mais em volta dele
   * (para a caixinha de criar caber ao lado sem ir parar embaixo do painel).
   */
  function reveal(point: Point, room = 0) {
    const map = mapRef.current;
    if (!map) return;
    const { x, y } = map.project([point.longitude, point.latitude]);
    const { width, height } = map.getContainer().getBoundingClientRect();
    const base = overlayPadding();
    const pad = {
      top: base.top + room,
      bottom: base.bottom,
      left: base.left + room,
      right: base.right + room,
    };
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

  /** Marcou um ponto vazio do mapa: o pino vai ali e a escolha abre sem cobri-lo. */
  function createAt(point: Point) {
    clearSelection();
    if (placing) stopPlacing();
    if (!requireSignIn('Para adicionar um lugar, grupo ou evento no mapa, entre na sua conta.')) return;
    setDraft(point);
    // No celular o painel sobe da base (o espaço de baixo já conta com ele); em telas largas a caixinha fica
    // ao lado do pino. Nos dois, o pino fica à vista.
    reveal(point, wide ? 160 : 0);
  }

  function stopPlacing() {
    navigate({ to: '/', search: (previous: Search) => ({ ...previous, criar: undefined }), replace: true });
  }

  function onMapClick(event: MapLayerMouseEvent) {
    if (placing) return createAt({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
    clearSelection();
    setDraft(null);
  }

  function openCluster(cluster: Cluster) {
    clearSelection();
    mapRef.current?.easeTo({
      center: [cluster.longitude, cluster.latitude],
      zoom: Math.min(expansionZoom(cluster), SEPARATE_MAX_ZOOM),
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

  // O pino aberto vai para o endereço (sem criar uma entrada nova no histórico a cada toque).
  const syncItem = useEffectEvent((id: string | null) => {
    if ((linkedItem ?? null) === id) return;
    navigate({ to: '/', search: (previous: Search) => ({ ...previous, item: id ?? undefined }), replace: true });
  });
  useEffect(() => syncItem(selectedId), [selectedId]);

  // Aberto pelo endereço: quando os dados chegam, o mapa vai até o pino (uma vez só).
  const flewToLinked = useRef(false);
  const goToLinked = useEffectEvent(() => {
    const found = items.find((candidate) => candidate.id === linkedItem);
    if (found) flyTo(found, CLOSE_ZOOM);
  });
  useEffect(() => {
    if (!data || !linkedItem || flewToLinked.current) return;
    flewToLinked.current = true;
    goToLinked();
  }, [data, linkedItem]);

  const fromModeration = useEffectEvent((point: Point) => flyTo(point));
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) fromModeration({ latitude: lat, longitude: lng });
  }, [lat, lng]);

  // Esc fecha os detalhes, a escolha do que criar e o modo de marcar.
  const onEscape = useEffectEvent(() => {
    setSelectedId(null);
    setStackId(null);
    setDraft(null);
    if (placing) stopPlacing();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscape();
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
      const point = await requestPosition('user');
      setMe(point);
      flyTo(point);
    } catch (cause) {
      // "Agora não" na explicação: foi a escolha da pessoa, nada a avisar.
      if (cause instanceof LocationError && cause.problem === 'declined') return;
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

  // Marcando um ponto, os detalhes saem da frente.
  const sheet = placing ? null : group ? (
    <MapSheet
      key={group.id}
      kind="group"
      title={group.name}
      subtitle={`${group.city} · ${group.memberCount} ${group.memberCount === 1 ? 'participante' : 'participantes'}`}
      image={<GroupLogo image={logoImage(group.logo_path)} viewable />}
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
          <Chip key={modality} label={modalityName(modality)} />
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
      {/* A foto num banner largo (o recorte 4:3 aparece inteiro na página do lugar e em tela cheia). */}
      {photo && (
        <ViewableImage src={photo} alt={`Foto de ${spot.name}`} className="h-[140px] w-full rounded-md lg:h-[200px]" />
      )}
      {!!spot.description && <p className="line-clamp-4 whitespace-pre-line">{spot.description}</p>}
      {spot.modalities.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {spot.modalities.map((modality) => (
            <Chip key={modality} label={modalityName(modality)} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row [&>*]:flex-1">
        <Link to="/lugar/$id" params={{ id: spot.id }} className={buttonClass('spot')}>
          Ver lugar
        </Link>
        <FavoriteButton spot={spot} />
      </div>
      {/* Lugares só a moderação edita (quem criou recebe um aviso). */}
      {isAdmin && (
        <Link to="/editar-lugar/$id" params={{ id: spot.id }} className={buttonClass('accent')}>
          {spot.created_by === userId ? 'Editar lugar' : 'Editar como moderação'}
        </Link>
      )}
    </MapSheet>
  ) : openStack ? (
    <Card
      className="animate-slide-up shadow-lift"
      role="region"
      aria-label={`${openStack.items.length} itens neste ponto`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-subtitle">{openStack.items.length} itens neste ponto</h2>
          <p className="text-label text-muted">
            {openStack.samePoint ? 'Estão no mesmo ponto do mapa.' : 'Estão muito perto uns dos outros no mapa.'}{' '}
            Escolha um para ver.
          </p>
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
  // Marcando um ponto, só o que importa para isso (e um erro, se houver).
  if (placing && !isError) hint = null;

  const placeBar = placing && (
    <HintBar text="Clique no mapa onde fica.">
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="accent"
          label="Pular"
          title="Criar sem marcar no mapa agora"
          onClick={() => {
            stopPlacing();
            setChoosingWithoutPoint(true);
          }}
        />
        <Button size="sm" label="Cancelar" title="Cancelar (Esc)" onClick={stopPlacing} />
      </div>
    </HintBar>
  );

  // Como criar direto no mapa. Aparece junto com os outros avisos: onde não há "nada por aqui" é bem onde
  // alguém pode querer criar algo.
  const tipText = !finePointer
    ? 'Toque e segure no mapa para adicionar.'
    : desktop
      ? 'Clique com o botão direito no mapa, ou em Criar, para adicionar.'
      : 'Clique com o botão direito no mapa para adicionar.';
  const tip = data && !sheet && !draft && !placing && !choosingWithoutPoint && createTip.show && (
    <TipBar text={tipText} onDismiss={createTip.dismiss} />
  );

  const notices = (placeBar || hint || tip) && (
    <>
      {placeBar}
      {hint}
      {tip}
    </>
  );

  function closeChooser() {
    setDraft(null);
    setChoosingWithoutPoint(false);
  }

  return (
    <div className="fixed inset-0">
      <AppMap
        ref={mapRef}
        className={`map-above-tab-bar h-full ${placing ? 'map-placing' : ''}`}
        zoomControls
        initialView={
          lat !== undefined && lng !== undefined ? { latitude: lat, longitude: lng, zoom: CLOSE_ZOOM } : initialView
        }
        onClick={onMapClick}
        onReady={() => {
          countVisible();
          trackViewport();
          rememberView();
        }}
        onMove={trackViewport}
        onMoveEnd={() => {
          countVisible();
          rememberView();
        }}
        onLongPress={createAt}>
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
            style={passThrough}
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
            style={{ zIndex: stack.id === stackId ? 2 : 1, ...passThrough }}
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
        {draft && !placing && (
          <Marker latitude={draft.latitude} longitude={draft.longitude} anchor="bottom" style={{ zIndex: 3 }}>
            <span role="img" aria-label="Ponto marcado" className="flex flex-col items-center">
              <span className="flex size-12 items-center justify-center rounded-full border-4 border-surface bg-primary text-on-primary shadow-chip">
                <Icon icon={add} className="size-6" />
              </span>
              <span className="h-0 w-0 border-x-[6px] border-t-8 border-x-transparent border-t-primary" />
            </span>
          </Marker>
        )}
        {pins.map((item) => (
          <Marker
            key={`${item.kind}-${item.id}`}
            latitude={item.latitude}
            longitude={item.longitude}
            anchor="bottom"
            style={{ zIndex: item.id === selectedId ? 2 : 1, ...passThrough }}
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
              <MapPin kind={item.kind} image={item.image} selected={item.id === selectedId} distance={distanceOf(item)} />
            </button>
          </Marker>
        ))}
        {/* Em telas largas, a escolha fica ao lado do pino marcado (um painel no centro o cobriria). */}
        {draft && !placing && wide && <CreatePopover point={draft} onClose={closeChooser} />}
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
        {desktop && (sheet || notices) && (
          <div className="pointer-events-auto flex min-h-0 flex-col gap-2 overflow-y-auto px-4 pb-2">
            {notices}
            {sheet}
          </div>
        )}
      </div>

      {/* No celular, a escolha sobe da base (o mapa já deixou o pino acima dela). */}
      <CreateDialog
        open={(!!draft && !placing && !wide) || choosingWithoutPoint}
        point={choosingWithoutPoint ? null : draft}
        onClose={closeChooser}
      />

      {!desktop && (sheet || notices) && (
        <div
          ref={trackBottomStack}
          className="absolute inset-x-4 bottom-tab z-10 mx-auto flex max-w-xl flex-col gap-2">
          {notices}
          {sheet}
        </div>
      )}
    </div>
  );
}

/** Espaço entre os avisos da base e os controles do mapa (créditos ⓘ, zoom) que sobem acima deles. */
const BOTTOM_STACK_GAP = 8;

/**
 * No celular, avisos e detalhes ficam na base, onde também estão os créditos do mapa (ⓘ) e o zoom.
 * Mede a altura deles e a passa ao mapa (--map-bottom-stack), para os controles subirem e continuarem à vista.
 * Fora do componente: a mesma função a cada render, então só mede de novo quando a área aparece ou some.
 */
function trackBottomStack(element: HTMLDivElement) {
  const root = element.parentElement!;
  const update = () =>
    root.style.setProperty(
      '--map-bottom-stack',
      `${element.offsetHeight ? element.offsetHeight + BOTTOM_STACK_GAP : 0}px`,
    );
  const observer = new ResizeObserver(update);
  observer.observe(element);
  update();
  return () => {
    observer.disconnect();
    root.style.removeProperty('--map-bottom-stack');
  };
}

/** Dica que some de vez com "Entendi". Pode quebrar em duas linhas, por isso não é uma pílula. */
function TipBar({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div
      role="note"
      className="flex animate-slide-up items-center gap-3 rounded-lg bg-surface py-2 pr-2 pl-4 shadow-float">
      <Icon icon={bulb} className="size-5 shrink-0 text-muted" />
      <p className="flex-1 text-label">{text}</p>
      <Button size="sm" variant="accent" label="Entendi" onClick={onDismiss} />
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
