import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { add, calendar } from 'ionicons/icons';
import { useState } from 'react';

import { DistanceFilter } from '@/components/distance';
import { EventCard } from '@/components/event/event-card';
import { GatedLink } from '@/components/gated-link';
import { ReferenceNote } from '@/components/reference-note';
import { Button, buttonClass } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import { dayLabel } from '@/lib/dates';
import { distanceTo, radiusLabel, withinRadius, type Radius } from '@/lib/distance';
import type { AppEvent } from '@/lib/events';
import { myAttendanceQuery, upcomingEventsQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';

export const Route = createFileRoute('/_tabs/eventos')({
  component: EventosScreen,
});

function CreateEventLink({ className = '' }: { className?: string }) {
  return (
    <GatedLink
      to="/novo-evento"
      className={buttonClass('event', className)}
      reason="Para criar um evento, entre na sua conta.">
      <Icon icon={add} className="size-[18px]" />
      Criar evento
    </GatedLink>
  );
}

/** Agrupa por dia, na ordem em que acontecem. */
function byDay<T extends { event: AppEvent }>(items: T[]) {
  const days = new Map<string, T[]>();
  for (const item of items) {
    const label = dayLabel(new Date(item.event.starts_at));
    days.set(label, [...(days.get(label) ?? []), item]);
  }
  return [...days];
}

function EventosScreen() {
  // null para visitantes: veem os próximos eventos (sem "Eu vou").
  const userId = useAuth().session?.user.id ?? null;
  const [onlyMine, setOnlyMine] = useState(false);
  const [radius, setRadius] = useState<Radius>(null);
  const reference = useReference();
  const events = useQuery(upcomingEventsQuery(userId));
  const attendance = useQuery(myAttendanceQuery(userId));
  const going = attendance.data ?? new Set<string>();
  // Continua em ordem de data; a distância filtra e aparece em cada evento.
  const list = (events.data ?? [])
    .filter((event) => !onlyMine || going.has(event.id))
    .map((event) => ({ event, distance: distanceTo(reference.point, event) }))
    .filter(({ distance }) => withinRadius(distance, radius));

  return (
    <TabPage title="Eventos" width="wide" actions={<CreateEventLink />}>
      <div className="mb-2 flex flex-col lg:hidden">
        <CreateEventLink />
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {userId && (
          <div role="group" aria-label="Mostrar" className="flex gap-2">
            <Chip label="Próximos" tone="event" selected={!onlyMine} onClick={() => setOnlyMine(false)} />
            <Chip label="Eu vou" tone="event" selected={onlyMine} onClick={() => setOnlyMine(true)} />
          </div>
        )}
        <DistanceFilter value={radius} onChange={setRadius} tone="event" disabled={!reference.point} />
      </div>
      <div className="mb-4">
        <ReferenceNote reference={reference} />
      </div>

      {events.isError ? (
        <div className="flex flex-col gap-4">
          <p className="text-danger">Não foi possível carregar os eventos.</p>
          <Button label="Tentar de novo" variant="accent" onClick={() => events.refetch()} className="sm:self-start" />
        </div>
      ) : !events.data ? (
        <CardListSkeleton count={4} tall />
      ) : list.length === 0 ? (
        radius !== null ? (
          <EmptyState
            icon={calendar}
            tone="event"
            title={`Nenhum evento ${radiusLabel(radius).toLowerCase()}`}
            description="Aumente a distância para ver rolês um pouco mais longe.">
            <Button label="Ver qualquer distância" variant="accent" onClick={() => setRadius(null)} />
          </EmptyState>
        ) : onlyMine ? (
          <EmptyState
            icon={calendar}
            tone="event"
            title="Nenhuma presença confirmada"
            description="Abra um evento e toque em “Eu vou” para ele aparecer aqui."
          />
        ) : (
          <EmptyState
            icon={calendar}
            tone="event"
            title="Nenhum rolê marcado ainda"
            description="Marque um encontro e chame a galera: pode ser um treino, um passeio ou uma aula.">
            <CreateEventLink />
          </EmptyState>
        )
      ) : (
        <div className="flex flex-col gap-6">
          {byDay(list).map(([day, items]) => (
            <section key={day} aria-label={day} className="flex flex-col gap-2">
              <h2 className="text-subtitle">{day}</h2>
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {items.map(({ event, distance }) => (
                  <li key={event.id}>
                    <EventCard event={event} going={going.has(event.id)} distance={distance} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </TabPage>
  );
}
