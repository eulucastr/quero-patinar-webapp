import { Link } from '@tanstack/react-router';
import { checkmarkCircle, closeCircle, people, timeOutline } from 'ionicons/icons';

import { DistanceTag } from '@/components/distance';
import { DateBadge } from '@/components/event/date-badge';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Tag } from '@/components/ui/tag';
import { isHappeningNow, timeRange } from '@/lib/dates';
import type { AppEvent } from '@/lib/events';

/** Evento numa lista: data, título, horário, local, grupo e quantas pessoas vão. */
export function EventCard({
  event,
  going = false,
  distance = null,
}: {
  event: AppEvent;
  going?: boolean;
  distance?: number | null;
}) {
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const now = isHappeningNow(start, end);

  return (
    <Link to="/evento/$id" params={{ id: event.id }} className="block h-full rounded-lg">
      <Card interactive className="h-full flex-row! items-start gap-4!">
        <DateBadge date={start} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-subtitle">{event.title}</span>
          <span className="flex items-center gap-1 text-label text-muted">
            <Icon icon={timeOutline} className="size-4" />
            {now ? 'Acontecendo agora' : timeRange(start, end)}
          </span>
          <span className="truncate text-label text-muted">
            {[event.place_name, event.city].filter(Boolean).join(' · ')}
          </span>
          <div className="mt-1 flex flex-wrap gap-1">
            <DistanceTag km={distance} />
            {event.group && <Tag icon={people} tone="group" label={event.group.name} />}
            <Tag
              icon={checkmarkCircle}
              tone={going ? 'event' : 'neutral'}
              label={
                going
                  ? `Você vai${event.attendeeCount > 1 ? ` · +${event.attendeeCount - 1}` : ''}`
                  : `${event.attendeeCount} ${event.attendeeCount === 1 ? 'vai' : 'vão'}`
              }
            />
            {event.status === 'rejected' && <Tag icon={closeCircle} label="Recusado" />}
          </div>
        </div>
      </Card>
    </Link>
  );
}
