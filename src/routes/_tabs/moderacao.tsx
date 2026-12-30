import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { chevronForward, listOutline, optionsOutline, peopleCircleOutline } from 'ionicons/icons';
import { useState } from 'react';

import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { StoredImage } from '@/components/ui/stored-image';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { Tag } from '@/components/ui/tag';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { KIND } from '@/lib/kinds';
import { refreshAll, reviewItemsQuery } from '@/lib/queries';
import { setReviewStatus, type ReviewItem, type ReviewStatus } from '@/lib/review';
import { imageSources } from '@/lib/storage';

export const Route = createFileRoute('/_tabs/moderacao')({
  component: ModeracaoScreen,
});

const STATUSES = [
  { value: 'pending', label: 'Pendentes' },
  { value: 'approved', label: 'Aprovados' },
  { value: 'rejected', label: 'Recusados' },
] as const;

/** A moderação edita os atributos dos lugares; superadmin também a equipe e a lista de modalidades do app. */
function ManagementLinks({ superadmin }: { superadmin: boolean }) {
  return (
    <span className="flex flex-wrap gap-2">
      {superadmin && (
        <>
          <Link to="/equipe" className={buttonClass('accent', '', 'sm')}>
            <Icon icon={peopleCircleOutline} className="size-[18px]" />
            Equipe
          </Link>
          <Link to="/modalidades" className={buttonClass('accent', '', 'sm')}>
            <Icon icon={listOutline} className="size-[18px]" />
            Modalidades
          </Link>
        </>
      )}
      <Link to="/atributos" className={buttonClass('accent', '', 'sm')}>
        <Icon icon={optionsOutline} className="size-[18px]" />
        Atributos dos lugares
      </Link>
    </span>
  );
}

function ModeracaoScreen() {
  const toast = useToast();
  const [status, setStatus] = useState<ReviewStatus>('pending');
  const { isSuperadmin } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const { data, isError, refetch } = useQuery(reviewItemsQuery(status));

  async function decide(item: ReviewItem, next: ReviewStatus, previous: ReviewStatus) {
    setBusyId(item.id);
    try {
      await setReviewStatus(item.kind, item.id, next);
      await refreshAll();
      // Decisão rápida, mas reversível: um toque errado não fica sem volta.
      toast(`${item.name}: ${next === 'approved' ? 'aprovado' : 'recusado'}.`, {
        action: {
          label: 'Desfazer',
          onClick: () =>
            setReviewStatus(item.kind, item.id, previous).then(refreshAll, () =>
              toast('Não foi possível desfazer.', { tone: 'error' }),
            ),
        },
      });
    } catch {
      toast('Não foi possível salvar a decisão. Tente de novo.', {
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <TabPage title="Moderação" width="wide" actions={<ManagementLinks superadmin={isSuperadmin} />}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Situação" className="flex flex-wrap gap-2">
          {STATUSES.map(({ value, label }) => (
            <Chip key={value} label={label} selected={status === value} onClick={() => setStatus(value)} />
          ))}
        </div>
        {/* No computador o link fica ao lado do título. */}
        <span className="lg:hidden">
          <ManagementLinks superadmin={isSuperadmin} />
        </span>
      </div>

      {isError ? (
        <div className="flex flex-col gap-4">
          <p className="text-danger">Não foi possível carregar.</p>
          <Button label="Tentar de novo" onClick={() => refetch()} />
        </div>
      ) : !data ? (
        <CardListSkeleton count={4} tall />
      ) : data.length === 0 ? (
        <p className="py-8 text-center text-muted">
          {status === 'pending' ? 'Tudo revisado. Nada esperando moderação.' : 'Nada por aqui.'}
        </p>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {data.map((item) => {
            const image = imageSources(item.kind === 'group' ? 'group-logos' : 'spot-photos', item.imagePath);
            return (
              <li key={item.id}>
                <Card className="h-full">
                  <Link
                    to="/revisao/$kind/$id"
                    params={{ kind: item.kind, id: item.id }}
                    aria-description="Ver detalhes"
                    className="-m-2 flex items-center gap-4 rounded-md p-2 transition-colors hover:bg-accent/60">
                    {image ? (
                      <StoredImage src={image} alt="" className="size-20 shrink-0 rounded-md" />
                    ) : (
                      <span className="size-20 shrink-0 rounded-md bg-accent" />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Tag tone={item.kind} icon={KIND[item.kind].icon} label={KIND[item.kind].label} />
                      <span className="text-subtitle">{item.name}</span>
                      {!!item.author && <span className="text-label text-muted">por @{item.author}</span>}
                      {!!item.description && <p className="line-clamp-2">{item.description}</p>}
                    </div>
                    <Icon icon={chevronForward} className="size-5 text-muted" />
                  </Link>
                  {/* As ações ficam sempre na base do cartão, alinhadas na grade. */}
                  <div className="mt-auto flex flex-col gap-2 pt-2">
                    {item.latitude !== null && item.longitude !== null && (
                      <Link
                        to="/"
                        search={{ lat: item.latitude, lng: item.longitude }}
                        className={buttonClass('accent')}>
                        Ver no mapa
                      </Link>
                    )}
                    <div className="flex gap-2">
                      {status !== 'approved' && (
                        <Button
                          label="Aprovar"
                          className="flex-1"
                          disabled={busyId === item.id}
                          onClick={() => decide(item, 'approved', status)}
                        />
                      )}
                      {status !== 'rejected' && (
                        <Button
                          label="Recusar"
                          variant="accent"
                          className="flex-1"
                          disabled={busyId === item.id}
                          onClick={() => decide(item, 'rejected', status)}
                        />
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </TabPage>
  );
}
