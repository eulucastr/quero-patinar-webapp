import type { KindCount } from '@/components/map/use-clusters';

const COLORS = { spot: 'var(--color-spot)', group: 'var(--color-group)', event: 'var(--color-event)' } as const;

/** Anel dividido nas cores dos tipos, na proporção de cada um (como a roda do logo). */
function ring(kinds: KindCount, count: number) {
  let start = 0;
  const stops = (Object.keys(COLORS) as (keyof KindCount)[])
    .filter((kind) => kinds[kind] > 0)
    .map((kind) => {
      const end = start + (kinds[kind] / count) * 100;
      const stop = `${COLORS[kind]} ${start}% ${end}%`;
      start = end;
      return stop;
    });
  return `conic-gradient(${stops.join(', ')})`;
}

/** Vários pinos juntos: quantos são, com o anel mostrando de que tipos. */
export function ClusterPin({ count, kinds }: { count: number; kinds: KindCount }) {
  // Cresce devagar com a quantidade: 44px com 2, até 64px.
  const size = Math.min(64, 40 + Math.round(Math.log2(count) * 5));
  return (
    <div
      className="flex items-center justify-center rounded-full p-1 shadow-chip"
      style={{ width: size, height: size, background: ring(kinds, count) }}>
      <span className="flex size-full items-center justify-center rounded-full bg-surface text-label font-bold text-fg">
        {count > 999 ? '999+' : count}
      </span>
    </div>
  );
}
