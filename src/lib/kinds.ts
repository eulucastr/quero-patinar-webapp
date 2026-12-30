import { calendar, location, people } from 'ionicons/icons';

/** Os três tipos de conteúdo do app, cada um com a sua cor de destaque (docs/design.md). */
export type ContentKind = 'spot' | 'group' | 'event';

// Classes completas, para o Tailwind encontrar.
export const KIND = {
  spot: {
    label: 'Lugar',
    icon: location,
    fill: 'bg-spot text-on-spot',
    ring: 'border-spot',
    pointer: 'border-t-spot',
    text: 'text-spot',
  },
  group: {
    label: 'Grupo',
    icon: people,
    fill: 'bg-group text-on-group',
    ring: 'border-group',
    pointer: 'border-t-group',
    text: 'text-group',
  },
  event: {
    label: 'Evento',
    icon: calendar,
    fill: 'bg-event text-on-event',
    ring: 'border-event',
    pointer: 'border-t-event',
    text: 'text-event',
  },
} as const satisfies Record<ContentKind, Record<string, string>>;
