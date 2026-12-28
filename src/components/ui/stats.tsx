import { Card } from '@/components/ui/card';

const MARKS = { border: 'bg-border', primary: 'bg-primary', spot: 'bg-spot', group: 'bg-group', event: 'bg-event' } as const;

type Item = { label: string; value: string; tone?: keyof typeof MARKS };

/** Linha de números, com um traço da cor do tipo acima de cada um. */
export function Stats({ items }: { items: Item[] }) {
  return (
    <Card className="flex-row!">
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
