import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { add, closeCircle, heart, location, map } from 'ionicons/icons';
import { useState } from 'react';

import { DistanceFilter, DistanceTag } from '@/components/distance';
import { GatedLink } from '@/components/gated-link';
import { ReferenceNote } from '@/components/reference-note';
import { FavoriteButton } from '@/components/spot/favorite-button';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { StoredImage } from '@/components/ui/stored-image';
import { TabPage } from '@/components/ui/page';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { Tag } from '@/components/ui/tag';
import { useAuth } from '@/lib/auth';
import { distanceTo, radiusLabel, withinRadius, type Radius } from '@/lib/distance';
import { byFavoriteThenDistance } from '@/lib/place-order';
import { favoriteSpotsQuery, spotsQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';
import type { Spot } from '@/lib/spots';
import { imageSources } from '@/lib/storage';
import { useModalities } from '@/lib/use-modalities';

export const Route = createFileRoute('/_tabs/lugares')({
  component: LugaresScreen,
});

type View = 'favorites' | 'all';

function AddPlaceLink({ className = '' }: { className?: string }) {
  return (
    <GatedLink
      to="/novo-lugar"
      className={buttonClass('spot', className)}
      reason="Para adicionar um lugar para patinar, entre na sua conta.">
      <Icon icon={add} className="size-[18px]" />
      Adicionar lugar
    </GatedLink>
  );
}

/** Foto do lugar ou, sem foto, o ícone na cor dos lugares. */
function PlaceThumb({ spot }: { spot: Spot }) {
  const photo = imageSources('spot-photos', spot.photo_path);
  return photo ? (
    <StoredImage src={photo} alt="" className="size-16 shrink-0 rounded-md" />
  ) : (
    <span className="flex size-16 shrink-0 items-center justify-center rounded-md bg-spot text-on-spot">
      <Icon icon={location} className="size-7" />
    </span>
  );
}

function PlaceCard({ spot, distance }: { spot: Spot; distance: number | null }) {
  const { label: modalityName } = useModalities();
  return (
    // O coração fica fora do link (um botão dentro de um link não funciona direito), sobre o card.
    <div className="relative h-full">
      <Link to="/lugar/$id" params={{ id: spot.id }} className="block h-full rounded-lg">
        <Card interactive className="h-full flex-row! items-center gap-4! pr-16!">
          <PlaceThumb spot={spot} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate text-subtitle">{spot.name}</span>
            <span className="truncate text-label text-muted">
              {spot.modalities.map((modality) => modalityName(modality)).join(' · ')}
            </span>
            <div className="flex flex-wrap gap-1">
              <DistanceTag km={distance} />
              {spot.status === 'rejected' && <Tag icon={closeCircle} label="Recusado" />}
            </div>
          </div>
        </Card>
      </Link>
      <div className="absolute top-1/2 right-4 -translate-y-1/2">
        <FavoriteButton spot={spot} variant="icon" />
      </div>
    </div>
  );
}

function LugaresScreen() {
  // null para visitantes: veem todos os lugares, sem favoritos.
  const userId = useAuth().session?.user.id ?? null;
  const [view, setView] = useState<View>('all');
  const [radius, setRadius] = useState<Radius>(null);
  const reference = useReference();
  const spots = useQuery(spotsQuery(userId));
  const favorites = useQuery(favoriteSpotsQuery(userId));
  // A ordem (favoritos no topo) e a lista de Favoritos usam os favoritos de quando a pessoa abriu a aba (ou trocou
  // entre Todos e Favoritos): favoritar um lugar muda o coração na hora, mas o card não pula de lugar enquanto ela
  // usa a lista. Sair da aba e voltar, ou recarregar a página, reordena.
  const [sortedBy, setSortedBy] = useState<Set<string> | null>(null);
  if (sortedBy === null && favorites.data) setSortedBy(favorites.data);
  const listed = sortedBy ?? favorites.data;
  const ready = spots.data && listed;
  const shown = (spots.data ?? []).filter((spot) => view === 'all' || listed?.has(spot.id));
  const list = shown
    .map((spot) => ({
      spot,
      distance: distanceTo(reference.point, spot),
      favorite: listed?.has(spot.id) ?? false,
    }))
    .filter(({ distance }) => withinRadius(distance, radius))
    .sort(byFavoriteThenDistance);
  const failed = spots.isError || favorites.isError;

  function show(next: View) {
    setView(next);
    // Trocar de vista é uma escolha da pessoa: aí vale reordenar com os favoritos de agora.
    setSortedBy(favorites.data ?? null);
  }

  return (
    <TabPage title="Lugares" width="wide" actions={<AddPlaceLink />}>
      <div className="mb-2 flex flex-col lg:hidden">
        <AddPlaceLink />
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {userId && (
          <div role="group" aria-label="Mostrar" className="flex gap-2">
            <Chip label="Todos" tone="spot" selected={view === 'all'} onClick={() => show('all')} />
            <Chip label="Favoritos" tone="spot" selected={view === 'favorites'} onClick={() => show('favorites')} />
          </div>
        )}
        <DistanceFilter value={radius} onChange={setRadius} tone="spot" disabled={!reference.point} />
      </div>
      <div className="mb-4">
        <ReferenceNote reference={reference} />
      </div>

      {failed ? (
        <div className="flex flex-col gap-4">
          <p className="text-danger">Não foi possível carregar os lugares.</p>
          <Button
            label="Tentar de novo"
            variant="accent"
            onClick={() => {
              spots.refetch();
              favorites.refetch();
            }}
            className="sm:self-start"
          />
        </div>
      ) : !ready ? (
        <CardListSkeleton count={4} />
      ) : list.length === 0 ? (
        radius !== null && shown.length > 0 ? (
          <EmptyState
            icon={location}
            tone="spot"
            title={`Nenhum lugar ${radiusLabel(radius).toLowerCase()}`}
            description="Aumente a distância para ver lugares um pouco mais longe.">
            <Button label="Ver qualquer distância" variant="accent" onClick={() => setRadius(null)} />
          </EmptyState>
        ) : view === 'favorites' ? (
          <EmptyState
            icon={heart}
            title="Nenhum lugar favorito ainda"
            description="Favorite os lugares onde você gosta de patinar para achá-los rápido. Eles também contam no seu perfil.">
            <Button label="Ver lugares perto de mim" variant="spot" onClick={() => show('all')} />
            <Link to="/" className={buttonClass('accent')}>
              <Icon icon={map} className="size-[18px]" />
              Encontrar no mapa
            </Link>
          </EmptyState>
        ) : (
          <EmptyState
            icon={location}
            tone="spot"
            title="Nenhum lugar ainda"
            description="Adicione o primeiro lugar para patinar e marque onde ele fica.">
            <AddPlaceLink />
          </EmptyState>
        )
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map(({ spot, distance }) => (
            <li key={spot.id}>
              <PlaceCard spot={spot} distance={distance} />
            </li>
          ))}
        </ul>
      )}
    </TabPage>
  );
}
