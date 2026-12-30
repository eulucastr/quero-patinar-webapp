import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { add, closeCircle, cloudOffline, createOutline, navigate, people, star, trashOutline } from 'ionicons/icons';
import { useState } from 'react';

import { EventCard } from '@/components/event/event-card';
import { GroupLogo } from '@/components/group/group-logo';
import { MapHeader } from '@/components/map/map-header';
import { PersonRow } from '@/components/person-row';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDialogs } from '@/components/ui/dialogs';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { StackPage, useGoBack } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Stats } from '@/components/ui/stats';
import { Tag } from '@/components/ui/tag';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { deleteGroup, joinGroup, leaveGroup, logoImage } from '@/lib/groups';
import { groupQuery, myAttendanceQuery, refreshAll, upcomingEventsQuery } from '@/lib/queries';
import { useSignInGate } from '@/lib/sign-in-gate';

export const Route = createFileRoute('/grupo/$id')({ component: GrupoScreen });

function GroupSkeleton() {
  return (
    <div role="status" aria-label="Carregando">
      <Skeleton className="h-[220px] rounded-none" />
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 p-4">
        <Skeleton className="-mt-14 size-28 rounded-full" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-5 w-24" />
        <Skeleton className="mt-4 h-20 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-full" />
      </div>
    </div>
  );
}

function GrupoScreen() {
  const { id } = Route.useParams();
  const goBack = useGoBack();
  const { confirm } = useDialogs();
  const toast = useToast();
  const { session, isAdmin: moderates } = useAuth();
  // null para visitantes: veem o grupo; participar pede para entrar.
  const userId = session?.user.id ?? null;
  const { requireSignIn } = useSignInGate();
  const { data, isError, refetch } = useQuery(groupQuery(id));
  const { data: events } = useQuery(upcomingEventsQuery(userId, id));
  const { data: going } = useQuery(myAttendanceQuery(userId));
  const [busy, setBusy] = useState(false);

  if (isError) {
    return (
      <StackPage title="Grupo" bare width="wide">
        <EmptyState
          icon={cloudOffline}
          title="Não foi possível carregar"
          description="Confira sua internet e tente de novo.">
          <Button label="Tentar de novo" onClick={() => refetch()} />
        </EmptyState>
      </StackPage>
    );
  }
  if (!data) {
    return (
      <StackPage title="Grupo" bare width="wide">
        <GroupSkeleton />
      </StackPage>
    );
  }

  const { group, members } = data;
  if (!group) {
    return (
      <StackPage title="Grupo" bare width="wide">
        <EmptyState
          icon={people}
          title="Grupo não encontrado"
          description="Ele pode ter sido apagado por quem criou."
        />
      </StackPage>
    );
  }

  const isAdmin = group.created_by === userId;
  const isMember = members.some((member) => member.id === userId);
  const view =
    group.latitude !== null && group.longitude !== null
      ? { latitude: group.latitude, longitude: group.longitude, zoom: 15 }
      : null;

  async function run(action: () => Promise<void>, done: string, after?: () => void) {
    setBusy(true);
    try {
      await action();
      await refreshAll();
      toast(done);
      after?.();
    } catch {
      toast('Não foi possível concluir. Tente de novo.', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    const ok = await confirm({
      title: `Apagar “${group!.name}”?`,
      message: 'O grupo sai do mapa e os participantes perdem o acesso. Isso não pode ser desfeito.',
      confirmLabel: 'Apagar grupo',
      destructive: true,
    });
    if (ok) run(() => deleteGroup(group!), 'Grupo apagado.', goBack);
  }

  const membership = isAdmin ? (
    <Link to="/editar-grupo/$id" params={{ id }} className={buttonClass('group')}>
      <Icon icon={createOutline} className="size-[18px]" />
      Editar grupo
    </Link>
  ) : (
    <Button
      label={isMember ? 'Sair do grupo' : 'Participar'}
      variant={isMember ? 'accent' : 'group'}
      disabled={busy}
      onClick={() => {
        if (!requireSignIn(`Para participar de ${group.name}, entre na sua conta.`)) return;
        run(
          () => (isMember ? leaveGroup(id, userId!) : joinGroup(id)),
          isMember ? 'Você saiu do grupo.' : `Você agora participa de ${group.name}.`,
        );
      }}
    />
  );

  return (
    <StackPage title={group.name} bare width="wide">
      <MapHeader view={view} height={220} pin="group" />
      <div className="mx-auto flex w-full max-w-xl flex-col pb-8 lg:max-w-5xl">
        {/* No celular o logo sobe sobre o mapa; no computador fica logo abaixo dele, com o nome centralizado ao lado. */}
        <div className="relative -mt-14 flex flex-col items-center gap-1 px-4 text-center lg:mt-6 lg:flex-row lg:gap-4 lg:text-left">
          <div className="rounded-full bg-surface p-1">
            <GroupLogo image={logoImage(group.logo_path)} size={104} viewable />
          </div>
          <div>
            <h2 className="text-title">{group.name}</h2>
            <p className="text-muted">{group.city}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:pt-6">
          <div className="flex flex-col gap-4">
            {group.status === 'rejected' && (
              <div className="flex flex-col items-center gap-1 text-center lg:items-start lg:text-left">
                <Tag icon={closeCircle} label="Recusado" />
                <p className="text-danger">Este grupo foi recusado pela moderação e não aparece para outras pessoas.</p>
              </div>
            )}
            <Stats
              items={[
                {
                  label: group.memberCount === 1 ? 'Participante' : 'Participantes',
                  value: String(group.memberCount),
                  tone: 'group',
                },
              ]}
            />
            {group.description ? (
              <p className="whitespace-pre-line">{group.description}</p>
            ) : (
              <p className="text-muted">Sem descrição.</p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex flex-1 flex-col">{membership}</div>
              {view && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${view.latitude},${view.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('accent', 'flex-1')}>
                  <Icon icon={navigate} className="size-[18px]" />
                  Como chegar ao encontro
                </a>
              )}
            </div>

            <section aria-label="Próximos eventos" className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-subtitle">Próximos eventos</h3>
                {isAdmin && (
                  <Link to="/novo-evento" search={{ grupo: id }} className={buttonClass('event', '', 'sm')}>
                    <Icon icon={add} className="size-4" />
                    Criar evento do grupo
                  </Link>
                )}
              </div>
              {!events ? null : events.length === 0 ? (
                <p className="text-muted">
                  {isAdmin
                    ? 'Nenhum evento marcado. Que tal chamar a galera para um rolê?'
                    : 'Nenhum evento marcado por enquanto.'}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {events.map((event) => (
                    <li key={event.id}>
                      <EventCard event={event} going={going?.has(event.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <h3 className="text-subtitle">Participantes</h3>
              <ul className="flex flex-col gap-1">
                {members.map((member) => (
                  <li key={member.id}>
                    <PersonRow
                      person={member}
                      extra={member.id === group.created_by && <Tag icon={star} label="admin" />}
                    />
                  </li>
                ))}
              </ul>
            </Card>
            {/* A moderação edita grupos de outras pessoas (quem criou recebe um aviso). */}
            {moderates && !isAdmin && (
              <Link to="/editar-grupo/$id" params={{ id }} className={buttonClass('accent')}>
                <Icon icon={createOutline} className="size-[18px]" />
                Editar como moderação
              </Link>
            )}
            {isAdmin && (
              <Button
                label="Apagar grupo"
                icon={trashOutline}
                variant="danger"
                onClick={confirmDelete}
                disabled={busy}
              />
            )}
          </div>
        </div>
      </div>
    </StackPage>
  );
}
