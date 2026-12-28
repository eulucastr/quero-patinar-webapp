import { Icon } from '@/components/ui/icon';

const TONES = {
  neutral: 'bg-accent text-on-accent',
  spot: 'bg-spot text-on-spot',
  group: 'bg-group text-on-group',
  event: 'bg-event text-on-event',
} as const;

type Props = { label: string; icon: string; tone?: keyof typeof TONES };

/** Etiqueta com ícone: identifica o tipo ou a situação de um item. */
export function Tag({ label, icon, tone = 'neutral' }: Props) {
  return (
    <span className={`inline-flex items-center gap-1 self-start rounded-full px-2 py-1 text-label ${TONES[tone]}`}>
      <Icon icon={icon} className="size-[13px]" />
      {label}
    </span>
  );
}
