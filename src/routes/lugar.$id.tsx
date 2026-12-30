import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { closeCircle, cloudOffline, createOutline, location, map, navigate } from 'ionicons/icons';

import { MapHeader } from '@/components/map/map-header';
import { FavoriteButton } from '@/components/spot/favorite-button';
import { SpotFans } from '@/components/spot/spot-fans';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { StackPage } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { ViewableImage } from '@/components/ui/stored-image';
import { Tag } from '@/components/ui/tag';
import { useAuth } from '@/lib/auth';
import { distanceTo, formatDistance } from '@/lib/distance';
import { CLOSE_ZOOM, directionsUrl } from '@/lib/location';
import { spotAttributesQuery, spotQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';
import { attributeTags } from '@/lib/spot-attributes';
import { imageSources } from '@/lib/storage';
import { useModalities } from '@/lib/use-modalities';

export const Route = createFileRoute('/lugar/$id')({ component: LugarScreen });

function PlaceSkeleton() {
  return (
    <div role="status" aria-label="Carregando">
      <Skeleton className="h-[220px] rounded-none" />
      <div className="mx-auto flex max-w-xl flex-col gap-3 p-4">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-5 w-24" />
        <Skeleton className="mt-2 aspect-4/3 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-full" />
      </div>
    </div>
  );
}

function LugarScreen() {
  const { label: modalityName } = useModalities();
  const { id } = Route.useParams();
  const { session, isAdmin } = useAuth();
  const userId = session?.user.id ?? null;
  const reference = useReference();
  const { data: spot, isError, refetch } = useQuery(spotQuery(id));
  const { data: attributeList = [] } = useQuery(spotAttributesQuery());

  if (isError) {
    return (
      <StackPage title="Lugar" bare width="wide">
        <EmptyState icon={cloudOffline} title="Não foi possível carregar" description="Confira sua internet e tente de novo.">
          <Button label="Tentar de novo" onClick={() => refetch()} />
        </EmptyState>
      </StackPage>
    );
  }
  if (spot === undefined) {
    return (
      <StackPage title="Lugar" bare width="wide">
        <PlaceSkeleton />
      </StackPage>
    );
  }
  if (!spot) {
    return (
      <StackPage title="Lugar" bare width="wide">
        <EmptyState
          icon={location}
          title="Lugar não encontrado"
          description="Ele pode ter sido apagado pela moderação.">
          <Link to="/lugares" className={buttonClass('spot')}>
            Ver outros lugares
          </Link>
        </EmptyState>
      </StackPage>
    );
  }

  const photo = imageSources('spot-photos', spot.photo_path);
  const tags = attributeTags(attributeList, spot.attributes);
  const km = distanceTo(reference.point, spot);

  return (
    <StackPage title={spot.name} bare width="wide">
      <MapHeader view={{ latitude: spot.latitude, longitude: spot.longitude, zoom: CLOSE_ZOOM }} height={220} pin="spot" />
      <div className="mx-auto flex w-full max-w-xl flex-col pb-8 lg:max-w-5xl">
        <div className="grid grid-cols-1 gap-4 p-4 pt-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="flex flex-wrap items-center gap-1">
                <Tag icon={location} tone="spot" label="Lugar" />
                {km !== null && <Tag icon={navigate} label={formatDistance(km)} />}
              </span>
              <h2 className="text-title">{spot.name}</h2>
            </div>
            {spot.status === 'rejected' && (
              <div className="flex flex-col gap-1">
                <Tag icon={closeCircle} label="Recusado" />
                <p className="text-danger">Este lugar foi recusado pela moderação e não aparece para outras pessoas.</p>
              </div>
            )}
            {/* Como o bloco do perfil: a descrição e, embaixo, as modalidades e o que o lugar tem, lado a lado. */}
            <Card role="region" aria-label="Sobre o lugar" className="gap-4!">
              {spot.description ? (
                <p className="whitespace-pre-line">{spot.description}</p>
              ) : (
                <p className="text-muted">Sem descrição.</p>
              )}
              {spot.modalities.length + tags.length > 0 && (
                <ul aria-label="Modalidades e características" className="flex flex-wrap gap-2">
                  {spot.modalities.map((modality) => (
                    <li key={modality}>
                      <Chip label={modalityName(modality)} />
                    </li>
                  ))}
                  {tags.map((tag) => (
                    <li key={tag.id}>
                      <Chip label={tag.label} title={tag.title} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            {photo && (
              <ViewableImage src={photo} alt={`Foto de ${spot.name}`} className="aspect-[4/3] w-full rounded-lg" />
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Card className="gap-2!">
              <FavoriteButton spot={spot} />
              <SpotFans spotId={spot.id} />
              <a href={directionsUrl(spot)} target="_blank" rel="noreferrer" className={buttonClass('accent')}>
                <Icon icon={navigate} className="size-[18px]" />
                Como chegar
              </a>
              <Link
                to="/"
                search={{ lat: spot.latitude, lng: spot.longitude }}
                className={buttonClass('accent')}>
                <Icon icon={map} className="size-[18px]" />
                Ver no mapa
              </Link>
            </Card>
            {/* Lugares só a moderação edita (quem criou recebe um aviso). */}
            {isAdmin && (
              <Link to="/editar-lugar/$id" params={{ id }} className={buttonClass('accent')}>
                <Icon icon={createOutline} className="size-[18px]" />
                {spot.created_by === userId ? 'Editar lugar' : 'Editar como moderação'}
              </Link>
            )}
          </div>
        </div>
      </div>
    </StackPage>
  );
}
