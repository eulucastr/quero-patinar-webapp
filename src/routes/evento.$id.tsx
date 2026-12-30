import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  calendar,
  calendarOutline,
  checkmarkCircle,
  closeCircle,
  cloudOffline,
  createOutline,
  locationOutline,
  navigate,
  shareSocialOutline,
  star,
  timeOutline,
  trashOutline,
} from 'ionicons/icons';
import { useState, type ReactNode } from 'react';

import { DateBadge } from '@/components/event/date-badge';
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
import { Tag } from '@/components/ui/tag';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { durationLabel, isHappeningNow, longDayLabel, timeRange } from '@/lib/dates';
import { distanceTo, formatDistance } from '@/lib/distance';
import { attendEvent, deleteEvent, eventUrl, leaveEvent } from '@/lib/events';
import { logoImage } from '@/lib/groups';
import { eventQuery, refreshAll } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';
import { shareLink } from '@/lib/share';
import { useSignInGate } from '@/lib/sign-in-gate';
import { useModalities } from '@/lib/use-modalities';

export const Route = createFileRoute('/evento/$id')({ component: EventoScreen });

function EventSkeleton() {
  return (
    <div role="status" aria-label="Carregando">
      <Skeleton className="h-[220px] rounded-none" />
      <div className="mx-auto flex max-w-xl flex-col gap-3 p-4">
        <Skeleton className="-mt-12 h-24 w-20" />
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="mt-4 h-12 w-full rounded-full" />
      </div>
    </div>
  );
}

/** Uma linha do quadro de informações: ícone na cor dos eventos, o principal em destaque e o detalhe embaixo. */
function InfoRow({ icon, label, main, detail }: { icon: string; label: string; main: ReactNode; detail?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-event/10 text-event dark:bg-event/25 dark:text-white">
        <Icon icon={icon} className="size-[22px]" />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="sr-only">{label}: </span>
        <span className="text-subtitle">{main}</span>
        {detail && <span className="text-muted">{detail}</span>}
      </div>
    </div>
  );
}

function EventoScreen() {
  const { label: modalityName } = useModalities();
  const { id } = Route.useParams();
  const goBack = useGoBack();
  const { confirm } = useDialogs();
  const toast = useToast();
  const { session, isAdmin: moderates } = useAuth();
  // null para visitantes: veem o evento; dizer "Eu vou" pede para entrar.
  const userId = session?.user.id ?? null;
  const { requireSignIn } = useSignInGate();
  const { data, isError, refetch } = useQuery(eventQuery(id));
  const [busy, setBusy] = useState(false);
  const reference = useReference();

  if (isError) {
    return (
      <StackPage title="Evento" bare width="wide">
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
      <StackPage title="Evento" bare width="wide">
        <EventSkeleton />
      </StackPage>
    );
  }

  const { event, attendees } = data;
  if (!event) {
    return (
      <StackPage title="Evento" bare width="wide">
        <EmptyState
          icon={calendar}
          tone="event"
          title="Evento não encontrado"
          description="Ele pode ter sido apagado por quem criou."
        />
      </StackPage>
    );
  }

  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const ended = end <= new Date();
  const happening = isHappeningNow(start, end);
  const isCreator = event.created_by === userId;
  const going = attendees.some((attendee) => attendee.id === userId);
  const view = { latitude: event.latitude, longitude: event.longitude, zoom: 15 };
  const distance = distanceTo(reference.point, event);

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

  async function share() {
    const url = eventUrl(event!.id);
    const text = `${event!.title} · ${longDayLabel(start)}, ${timeRange(start, end)}`;
    const result = await shareLink({ title: event!.title, text, url });
    if (result === 'copied') toast('Link do evento copiado.');
    if (result === 'failed') toast('Não foi possível copiar o link.', { tone: 'error' });
  }

  async function confirmDelete() {
    const ok = await confirm({
      title: `Apagar “${event!.title}”?`,
      message: 'O evento sai do mapa e da lista de quem ia. Isso não pode ser desfeito.',
      confirmLabel: 'Apagar evento',
      destructive: true,
    });
    if (ok) run(() => deleteEvent(event!.id), 'Evento apagado.', goBack);
  }

  return (
    <StackPage title={event.title} bare width="wide">
      <MapHeader view={view} height={220} pin="event" />
      <div className="mx-auto flex w-full max-w-xl flex-col pb-8 lg:max-w-5xl">
        {/* No celular a data sobe sobre o mapa; no computador fica logo abaixo dele, com as etiquetas centralizadas. */}
        <div className="relative -mt-12 flex items-end gap-4 px-4 lg:mt-6 lg:items-center">
          <div className="rounded-lg bg-surface p-1">
            <DateBadge date={start} size="lg" />
          </div>
          <div className="flex flex-wrap gap-1 pb-1 lg:pb-0">
            <Tag icon={calendar} tone="event" label="Evento" />
            {happening && <Tag icon={timeOutline} tone="event" label="Acontecendo agora" />}
            {event.status === 'rejected' && <Tag icon={closeCircle} label="Recusado" />}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-4">
            {/* Título, modalidades em destaque (texto, não etiquetas) e a descrição logo embaixo. */}
            <div className="flex flex-col gap-1.5">
              <h2 className="text-title">{event.title}</h2>
              <p className="text-label font-semibold text-event dark:text-[#f2786b]">
                <span className="sr-only">Modalidades: </span>
                {event.modalities.map((modality) => modalityName(modality)).join(' · ')}
              </p>
              {event.description ? <p className="whitespace-pre-line">{event.description}</p> : null}
            </div>

            {/* Quando e onde, em destaque: é o que a pessoa mais procura num evento. */}
            <Card className="gap-4!">
              <InfoRow
                icon={calendarOutline}
                label="Quando"
                main={longDayLabel(start)}
                detail={
                  happening ? (
                    <span className="font-medium text-event dark:text-fg">
                      Acontecendo agora · até {timeRange(start, end).split(' – ')[1]}
                    </span>
                  ) : (
                    <>
                      <span className="font-medium text-fg">{timeRange(start, end)}</span> · {durationLabel(start, end)}
                      {ended && ' · já aconteceu'}
                    </>
                  )
                }
              />
              <hr className="border-border" />
              <InfoRow
                icon={locationOutline}
                label="Onde"
                main={event.place_name ?? event.city}
                detail={[
                  event.place_name ? event.city : null,
                  distance !== null ? `a ${formatDistance(distance)} de você` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </Card>

            {event.status === 'rejected' && (
              <p className="text-danger">Este evento foi recusado pela moderação e não aparece para outras pessoas.</p>
            )}

            {event.group && (
              <Link to="/grupo/$id" params={{ id: event.group.id }} className="block rounded-lg">
                <Card interactive className="flex-row! items-center gap-3!">
                  <GroupLogo image={logoImage(event.group.logo_path)} size={44} />
                  <div className="min-w-0">
                    <p className="text-label text-muted">Evento do grupo</p>
                    <p className="truncate text-subtitle">{event.group.name}</p>
                  </div>
                </Card>
              </Link>
            )}


            {/* Os botões de ação ficam no mesmo bloco, com o mesmo espaço entre todos. */}
            <div className="flex flex-col gap-2">
              {ended ? (
                <p className="rounded-md bg-accent p-3 text-label text-muted">Este evento já aconteceu.</p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  {/* Liga e desliga: confirmado fica na cor de destaque neutra; tocar de novo cancela a presença. */}
                  <Button
                    label={going ? 'Você vai' : 'Eu vou'}
                    icon={going ? checkmarkCircle : undefined}
                    variant={going ? 'accent' : 'event'}
                    aria-pressed={going}
                    disabled={busy || event.status === 'rejected'}
                    className="flex-1"
                    onClick={() => {
                      if (!requireSignIn('Para confirmar presença em eventos, entre na sua conta.')) return;
                      run(
                        () => (going ? leaveEvent(event.id, userId!) : attendEvent(event.id)),
                        going ? 'Presença cancelada.' : 'Presença confirmada. Até lá!',
                      );
                    }}
                  />
                  <Button
                    label="Compartilhar"
                    icon={shareSocialOutline}
                    variant="accent"
                    className="flex-1"
                    onClick={share}
                  />
                </div>
              )}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${event.latitude},${event.longitude}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass('accent')}>
                <Icon icon={navigate} className="size-[18px]" />
                Como chegar
              </a>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <h3 className="text-subtitle">
                {attendees.length === 0 ? 'Ninguém confirmou ainda' : `Quem vai (${attendees.length})`}
              </h3>
              {attendees.length === 0 && !ended && (
                <p className="text-muted">Seja a primeira pessoa a dizer “Eu vou”.</p>
              )}
              <ul className="flex flex-col gap-1">
                {attendees.map((attendee) => (
                  <li key={attendee.id}>
                    <PersonRow
                      person={attendee}
                      extra={attendee.id === event.created_by && <Tag icon={star} label="organiza" />}
                    />
                  </li>
                ))}
              </ul>
            </Card>
            {/* A moderação edita eventos de outras pessoas (quem criou recebe um aviso). */}
            {moderates && !isCreator && (
              <Link to="/editar-evento/$id" params={{ id }} className={buttonClass('accent')}>
                <Icon icon={createOutline} className="size-[18px]" />
                Editar como moderação
              </Link>
            )}
            {isCreator && (
              <>
                <Link to="/editar-evento/$id" params={{ id }} className={buttonClass('event')}>
                  <Icon icon={createOutline} className="size-[18px]" />
                  Editar evento
                </Link>
                <Button
                  label="Apagar evento"
                  icon={trashOutline}
                  variant="danger"
                  onClick={confirmDelete}
                  disabled={busy}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </StackPage>
  );
}
