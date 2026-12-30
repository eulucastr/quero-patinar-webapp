import type { ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';

const TONES = {
  accent: 'bg-accent text-on-accent',
  spot: 'bg-spot text-on-spot',
  group: 'bg-group text-on-group',
  event: 'bg-event text-on-event',
} as const;

type Props = {
  icon: string;
  title: string;
  description?: string;
  children?: ReactNode;
  tone?: keyof typeof TONES;
};

export function EmptyState({ icon, title, description, children, tone = 'accent' }: Props) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <div className={`mb-2 flex size-[88px] items-center justify-center rounded-full ${TONES[tone]}`}>
        <Icon icon={icon} className="size-10" />
      </div>
      <h1 className="text-title">{title}</h1>
      {!!description && <p className="text-muted">{description}</p>}
      {children && <div className="mt-2 flex w-full max-w-xs flex-col gap-2">{children}</div>}
    </div>
  );
}
