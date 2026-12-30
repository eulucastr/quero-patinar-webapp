import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { close, closeCircle, createOutline, navigate, notifications, people, personCircleOutline, trashOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';

import { Card } from '@/components/ui/card';
import { ChipSelect } from '@/components/ui/chip-select';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { formatCep } from '@/lib/cep';
import { dayLabel, timeAgo, toTimeInput } from '@/lib/dates';
import { formatDistance, RADII } from '@/lib/distance';
import { KIND } from '@/lib/kinds';
import {
  deleteNotification,
  markAllRead,
  saveNotificationSettings,
  type AppNotification,
  type NotificationSettings,
} from '@/lib/notifications';
import { notificationSettingsQuery, notificationsQuery, unreadCountQuery } from '@/lib/queries';

export const Route = createFileRoute('/_tabs/avisos')({ component: AvisosScreen });

const NOUN = { spot: 'lugar', group: 'grupo', event: 'evento', profile: 'perfil' } as const;

const RANGE_OPTIONS = [
  { value: null, label: 'Desligado' },
  ...RADII.map((km) => ({ value: km, label: `Até ${km} km` })),
];

/** "amanhã às 19:30", "sáb., 2 de jan às 9:00". */
function eventWhen(startsAt: string | null) {
  if (!startsAt) return '';
  const start = new Date(startsAt);
  const day = dayLabel(start);
  return `, ${day === 'Hoje' || day === 'Amanhã' ? day.toLowerCase() : day} às ${toTimeInput(start)}`;
}

/** Ícone, cor e texto de cada aviso. */
function describe(notification: AppNotification) {
  const name = `“${notification.subject_name}”`;
  const noun = NOUN[notification.subject_kind];
  const when = eventWhen(notification.starts_at);
  switch (notification.type) {
    case 'rejected':
      return {
        icon: closeCircle,
        tone: 'bg-accent text-danger',
        text: `Seu ${noun} ${name} foi recusado pela moderação. Agora só você o vê.`,
      };
    case 'deleted':
      return {
        icon: trashOutline,
        tone: 'bg-accent text-danger',
        text: `A moderação apagou seu ${noun} ${name}.`,
      };
    case 'edited':
      return {
        icon: createOutline,
        tone: 'bg-accent text-on-accent',
        text: `A moderação editou seu ${noun} ${name}.`,
      };
    case 'photo_removed':
      return {
        icon: personCircleOutline,
        tone: 'bg-accent text-danger',
        text: 'A moderação removeu sua foto de perfil. Você pode escolher outra em Editar perfil.',
      };
    case 'group_event':
      return {
        icon: people,
        tone: KIND.group.fill,
        text: `Novo evento do grupo ${notification.group_name ?? ''}: ${name}${when}.`,
      };
    case 'nearby_event':
      return {
        icon: navigate,
        tone: KIND.event.fill,
        text: `Novo evento perto de você${
          notification.distance_km !== null ? `, a ${formatDistance(notification.distance_km)} do seu CEP` : ''
        }: ${name}${when}.`,
      };
  }
}

/** Para onde o aviso leva: a página do evento, do grupo ou do lugar. */
function Target({ notification, children }: { notification: AppNotification; children: React.ReactNode }) {
  const className = 'flex min-w-0 flex-1 items-start gap-3 rounded-md p-1 -m-1';
  // O que foi apagado não tem mais página: o aviso é só texto.
  if (notification.type === 'deleted') return <div className={className}>{children}</div>;
  if (notification.subject_kind === 'profile')
    return (
      <Link to="/editar-perfil" className={className}>
        {children}
      </Link>
    );
  if (notification.subject_kind === 'event')
    return (
      <Link to="/evento/$id" params={{ id: notification.subject_id }} className={className}>
        {children}
      </Link>
    );
  if (notification.subject_kind === 'group')
    return (
      <Link to="/grupo/$id" params={{ id: notification.subject_id }} className={className}>
        {children}
      </Link>
    );
  return (
    <Link to="/lugar/$id" params={{ id: notification.subject_id }} className={className}>
      {children}
    </Link>
  );
}

function Settings({ userId }: { userId: string }) {
  const { profile } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery(notificationSettingsQuery(userId));
  const save = useMutation({
    mutationFn: (next: Partial<NotificationSettings>) => saveNotificationSettings(userId, next),
    onMutate: (next) => {
      // Muda na hora; se o servidor recusar, volta ao que era.
      const previous = queryClient.getQueryData(notificationSettingsQuery(userId).queryKey);
      queryClient.setQueryData(notificationSettingsQuery(userId).queryKey, (current) =>
        current ? { ...current, ...next } : current,
      );
      return previous;
    },
    onError: (_error, _next, previous) => {
      queryClient.setQueryData(notificationSettingsQuery(userId).queryKey, previous);
      toast('Não foi possível salvar a preferência. Tente de novo.', { tone: 'error' });
    },
  });
  const hasPoint = profile?.home_latitude != null;

  return (
    <Card>
      <h2 className="text-subtitle">O que avisar</h2>
      <Switch
        label="Eventos novos dos meus grupos"
        checked={data?.notify_group_events ?? true}
        onChange={(value) => save.mutate({ notify_group_events: value })}
      />
      <div className="flex items-center justify-between gap-4">
        <span>Eventos novos perto de mim</span>
        <ChipSelect
          value={data?.notify_nearby_km ?? null}
          options={RANGE_OPTIONS}
          onChange={(value) => save.mutate({ notify_nearby_km: value })}
          placeholder="Desligado"
          title="Avisar eventos perto de mim"
          selectedName={(label) => `Eventos perto de mim: ${label}`}
          hint="Avisar quando criarem um evento"
          tone="event"
          disabled={!data || !hasPoint}
        />
      </div>
      <p className="text-label text-muted">
        {hasPoint
          ? `A distância é medida a partir do seu CEP ${formatCep(profile!.cep ?? '')}, porque sua localização atual não fica salva.`
          : 'Seu CEP ainda não tem um ponto no mapa. Salve o perfil de novo para ativar os avisos por distância.'}
      </p>
      <p className="text-label text-muted">
        Sobre o que você cria, você só recebe aviso se a moderação recusar, editar ou apagar.
      </p>
    </Card>
  );
}

function AvisosScreen() {
  const userId = useAuth().session!.user.id;
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isError, refetch } = useQuery(notificationsQuery(userId));
  // Os não lidos desta visita continuam destacados mesmo depois de marcados como lidos.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const unread = (data ?? []).filter((item) => !item.read_at).map((item) => item.id);
  if (unread.some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unread]));

  // Abrir a aba (ou receber avisos com ela aberta) marca tudo como lido.
  const hasUnread = unread.length > 0;
  useEffect(() => {
    if (!hasUnread) return;
    markAllRead(userId).then(
      () => queryClient.setQueryData(unreadCountQuery(userId).queryKey, 0),
      () => {},
    );
  }, [hasUnread, data, userId, queryClient]);

  async function remove(id: string) {
    queryClient.setQueryData(notificationsQuery(userId).queryKey, (list) => list?.filter((item) => item.id !== id));
    try {
      await deleteNotification(id);
    } catch {
      toast('Não foi possível apagar o aviso.', { tone: 'error' });
      refetch();
    }
  }

  return (
    <TabPage title="Avisos">
      <div className="flex flex-col gap-6">
        <Settings userId={userId} />

        {isError ? (
          <p className="text-danger">Não foi possível carregar os avisos.</p>
        ) : !data ? (
          <CardListSkeleton count={3} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={notifications}
            title="Nenhum aviso por enquanto"
            description="Aqui chegam os eventos novos dos seus grupos, os eventos perto de você (se ativar acima) e o que a moderação fizer com o que você criou."
          />
        ) : (
          <section aria-label="Avisos recebidos" className="flex flex-col gap-2">
            <h2 className="text-subtitle">Recentes</h2>
            <ul className="flex flex-col gap-2">
              {data.map((notification) => {
                const { icon, tone, text } = describe(notification);
                const isNew = fresh.has(notification.id);
                return (
                  <li key={notification.id}>
                    <Card className="flex-row! items-start gap-2!">
                      <Target notification={notification}>
                        <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}>
                          <Icon icon={icon} className="size-5" />
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span>
                            {isNew && <span className="sr-only">Novo: </span>}
                            {text}
                          </span>
                          <span className="text-label text-muted">{timeAgo(new Date(notification.created_at))}</span>
                        </span>
                      </Target>
                      {isNew && <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-event" />}
                      <button
                        type="button"
                        aria-label="Apagar aviso"
                        onClick={() => remove(notification.id)}
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-accent">
                        <Icon icon={close} className="size-[18px]" />
                      </button>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </TabPage>
  );
}
