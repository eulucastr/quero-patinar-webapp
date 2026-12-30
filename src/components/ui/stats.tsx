import { Card } from '@/components/ui/card';

const MARKS = { border: 'bg-border', primary: 'bg-primary', spot: 'bg-spot', group: 'bg-group', event: 'bg-event' } as const;

type Item = { label: string; value: string; tone?: keyof typeof MARKS };

/** Linha de números, com um traço da cor do tipo acima de cada um. `label`: nome do conjunto para leitores de tela. */
export function Stats({ items, label }: { items: Item[]; label?: string }) {
  return (
    <Card className="flex-row!" role={label ? 'group' : undefined} aria-label={label}>
      {items.map(({ label, value, tone = 'border' }) => (
        <div key={label} className="flex min-w-0 flex-1 flex-col items-center">
          <span className={`mb-1.5 h-1 w-6 rounded-sm ${MARKS[tone]}`} />
          <span className="max-w-full truncate text-center text-subtitle">{value}</span>
          <span className="text-label text-muted">{label}</span>
        </div>
      ))}
    </Card>
  );
}
