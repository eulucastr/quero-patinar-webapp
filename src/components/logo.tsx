// Aro em três arcos (cores de lugar, grupo e evento), com vãos entre eles, e o cubo no centro.
const ARCS = [
  { color: '#0A9396', d: 'M 271.7 106.8 A 150 150 0 0 1 393.0 317.0' },
  { color: '#EE9B00', d: 'M 377.4 344.2 A 150 150 0 0 1 134.6 344.2' },
  { color: '#AE2012', d: 'M 119.0 317.0 A 150 150 0 0 1 240.3 106.8' },
];

/**
 * Marca do Quero Patinar: uma roda de patins com o aro nas três cores do app.
 * O cubo usa a cor do texto (`text-*`): branco sobre fundo escuro, escuro sobre fundo claro.
 * Tamanho pela className (altura). Vetor: fica nítido em qualquer tamanho.
 */
export function Logo({ className = 'h-6', label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="68 68 376 376"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block aspect-square w-auto shrink-0 ${className}`}>
      <g fill="none" strokeWidth="72">
        {ARCS.map(({ color, d }) => (
          <path key={color} d={d} stroke={color} />
        ))}
      </g>
      <circle cx="256" cy="256" r="50" fill="currentColor" />
    </svg>
  );
}
