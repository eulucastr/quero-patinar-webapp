const SELECTED = {
  primary: 'border-primary bg-primary text-on-primary',
  spot: 'border-spot bg-spot text-on-spot',
  group: 'border-group bg-group text-on-group',
  event: 'border-event bg-event text-on-event',
} as const;

type Props = {
  label: string;
  /** Com `onClick`, o chip vira um filtro selecionável. */
  onClick?: () => void;
  selected?: boolean;
  tone?: keyof typeof SELECTED;
  /** Dica ao passar o mouse (ex.: "Tipo de piso: Asfalto", quando só "Asfalto" aparece). */
  title?: string;
  /** Flutuando sobre o mapa: sombra e, no escuro, superfície mais clara para se destacar. */
  elevated?: boolean;
};

export function Chip({ label, onClick, selected = false, tone = 'primary', title, elevated = false }: Props) {
  // Pelo menos 44px de altura no toque; no mouse pode ser mais compacto.
  const className = `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-label transition-colors pointer-coarse:min-h-11 ${
    selected ? SELECTED[tone] : `border-border bg-surface text-fg ${onClick ? 'hover:border-muted' : ''}`
  } ${elevated ? `shadow-chip ${selected ? '' : 'dark:border-white/15 dark:bg-accent'}` : ''}`;
  if (!onClick)
    return (
      <span className={className} title={title}>
        {label}
      </span>
    );
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={className}>
      {label}
    </button>
  );
}
