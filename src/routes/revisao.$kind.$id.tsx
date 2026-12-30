import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { createOutline } from 'ionicons/icons';
import { useState } from 'react';
import { Marker } from 'react-map-gl/maplibre';

import { AppMap } from '@/components/map/app-map';
import { MapPin } from '@/components/map/map-pin';
import { ModerationDelete } from '@/components/moderation-delete';
import { Button, buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { useToast } from '@/components/ui/toasts';
import { StackPage, useGoBack } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { ViewableImage } from '@/components/ui/stored-image';
import { Tag } from '@/components/ui/tag';
import { longDayLabel, timeRange } from '@/lib/dates';
import { deleteEvent } from '@/lib/events';
import { deleteGroup } from '@/lib/groups';
import { KIND } from '@/lib/kinds';
import { refreshAll, reviewDetailQuery, spotAttributesQuery } from '@/lib/queries';
import { setReviewStatus, STATUS_LABELS, type ReviewKind, type ReviewStatus } from '@/lib/review';
import { deleteSpot } from '@/lib/spots';
import { imageSources } from '@/lib/storage';
import { attributeTags } from '@/lib/spot-attributes';
import { useModalities } from '@/lib/use-modalities';

export const Route = createFileRoute('/revisao/$kind/$id')({ component: RevisaoScreen });

function RevisaoScreen() {
  const { kind, id } = Route.useParams();
  if (!(kind in KIND)) return <Navigate to="/moderacao" replace />;
  return <Details kind={kind as ReviewKind} id={id} />;
}

function Details({ kind, id }: { kind: ReviewKind; id: string }) {
  const { label: modalityName } = useModalities();
  const goBack = useGoBack();
  const toast = useToast();
  const { data: item, isError, refetch } = useQuery(reviewDetailQuery(kind, id));
  const { data: attributeList = [] } = useQuery(spotAttributesQuery());
  const [busy, setBusy] = useState(false);

  async function decide(status: ReviewStatus) {
    setBusy(true);
    try {
      const previous = item!.status;
      await setReviewStatus(kind, id, status);
      await refreshAll();
      toast(`${item!.name}: ${status === 'approved' ? 'aprovado' : 'recusado'}.`, {
        action: {
          label: 'Desfazer',
          onClick: () =>
            setReviewStatus(kind, id, previous).then(refreshAll, () =>
              toast('Não foi possível desfazer.', { tone: 'error' }),
            ),
        },
      });
      goBack();
    } catch {
      toast('Não foi possível salvar a decisão. Tente de novo.', { tone: 'error' });
      setBusy(false);
    }
  }

  if (!item) {
    return (
      <StackPage title="Detalhes">
        {isError ? (
          <>
            <p className="text-danger">Não foi possível carregar.</p>
            <Button label="Tentar de novo" onClick={() => refetch()} />
          </>
        ) : (
          <LoadingArea />
        )}
      </StackPage>
    );
  }

  const tags = attributeTags(attributeList, item.attributes);
  const image = imageSources(kind === 'group' ? 'group-logos' : 'spot-photos', item.imagePath);
  const point =
    item.latitude !== null && item.longitude !== null ? { latitude: item.latitude, longitude: item.longitude } : null;

  return (
    <StackPage title="Detalhes">
      {image ? (
        <ViewableImage
          src={image}
          alt={`Imagem de ${item.name}`}
          // Logos são quadrados; fotos de lugar, 4:3.
          className={`w-full rounded-lg bg-accent ${kind === 'group' ? 'aspect-square' : 'aspect-[4/3]'}`}
        />
      ) : (
        <p className="text-muted">Sem imagem.</p>
      )}
      <Tag tone={kind} icon={KIND[kind].icon} label={`${KIND[kind].label} · ${STATUS_LABELS[item.status]}`} />
      <h2 className="text-title">{item.name}</h2>

      <Card>
        <h3 className="text-subtitle">Descrição</h3>
        <p className="whitespace-pre-line">{item.description ?? 'Sem descrição.'}</p>
        {item.startsAt && item.endsAt && (
          <p>
            Quando: {longDayLabel(new Date(item.startsAt))}, {timeRange(new Date(item.startsAt), new Date(item.endsAt))}
          </p>
        )}
        {item.city && <p>Cidade: {item.city}</p>}
        {item.modalities.length + tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {item.modalities.map((modality) => (
              <Chip key={modality} label={modalityName(modality)} />
            ))}
            {tags.map((tag) => (
              <Chip key={tag.id} label={tag.label} title={tag.title} />
            ))}
          </div>
        )}
        <p className="text-label text-muted">
          Criado por {item.author ? `@${item.author}` : 'conta apagada'} em{' '}
          {new Date(item.createdAt).toLocaleDateString('pt-BR')}
        </p>
      </Card>

      {item.members && (
        <Card>
          <h3 className="text-subtitle">Participantes ({item.members.length})</h3>
          {item.members.map((member) => (
            <p key={member.id}>
              {member.name} · @{member.username}
            </p>
          ))}
        </Card>
      )}

      {point ? (
        <AppMap initialView={{ ...point, zoom: 16 }} className="h-60 overflow-hidden rounded-md">
          <Marker latitude={point.latitude} longitude={point.longitude} anchor="bottom">
            <MapPin kind={kind} image={image} />
          </Marker>
        </AppMap>
      ) : (
        <p className="text-muted">Sem local marcado.</p>
      )}

      {item.status !== 'approved' && <Button label="Aprovar" disabled={busy} onClick={() => decide('approved')} />}
      {item.status !== 'rejected' && (
        <Button label="Recusar" variant="accent" disabled={busy} onClick={() => decide('rejected')} />
      )}
      {/* Corrigir em vez de recusar: quem criou recebe um aviso da edição. */}
      <Link
        to={kind === 'spot' ? '/editar-lugar/$id' : kind === 'group' ? '/editar-grupo/$id' : '/editar-evento/$id'}
        params={{ id }}
        className={buttonClass('accent')}>
        <Icon icon={createOutline} className="size-[18px]" />
        Editar
      </Link>
      <ModerationDelete
        kind={kind}
        name={item.name}
        onDelete={() =>
          kind === 'group'
            ? deleteGroup({ id, logo_path: item.imagePath })
            : kind === 'spot'
              ? deleteSpot({ id, photo_path: item.imagePath })
              : deleteEvent(id)
        }
      />
    </StackPage>
  );
}
