import { chevronDown } from 'ionicons/icons';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { useIsWide } from '@/lib/media';

const PILL =
  'inline-flex min-h-10 items-center rounded-full border px-4 text-label transition-colors pointer-coarse:min-h-11';

const SELECTED = {
  primary: 'border-primary bg-primary text-on-primary',
  spot: 'border-spot bg-spot text-on-spot',
  group: 'border-group bg-group text-on-group',
  event: 'border-event bg-event text-on-event',
} as const;

export type ChipOption<T> = { value: T | null; label: string };

type Props<T> = {
  value: T | null;
  /** A primeira costuma ser a opção "sem filtro" (value null). */
  options: ChipOption<T>[];
  onChange: (value: T | null) => void;
  /** Texto do chip sem filtro (ex.: "Modalidade"). Com filtro, mostra o rótulo da opção. */
  placeholder: string;
  /** Nome do chip e do painel (ex.: "Filtrar por modalidade"). */
  title: string;
  /** Nome acessível do chip com filtro (ex.: "Modalidade: Slalom"). */
  selectedName: (label: string) => string;
  /** Frase curta no topo do cartão flutuante. */
  hint: string;
  tone?: keyof typeof SELECTED;
  /** Flutuando sobre o mapa: sombra e superfície mais clara no escuro. */
  elevated?: boolean;
  disabled?: boolean;
};

function Options<T>({
  value,
  options,
  tone,
  label,
  onPick,
}: {
  value: T | null;
  options: ChipOption<T>[];
  tone: keyof typeof SELECTED;
  label: string;
  onPick: (value: T | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={checked}
            data-autofocus={checked || undefined}
            onClick={() => onPick(option.value)}
            className={`${PILL} ${checked ? SELECTED[tone] : 'border-border bg-surface text-fg hover:border-muted'}`}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Filtro de uma escolha em forma de chip. As opções abrem num cartão flutuante (tablet e computador)
 * ou no painel que sobe da base (celular).
 */
export function ChipSelect<T>({
  value,
  options,
  onChange,
  placeholder,
  title,
  selectedName,
  hint,
  tone = 'primary',
  elevated = false,
  disabled = false,
}: Props<T>) {
  const wide = useIsWide();
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function pick(next: T | null) {
    onChange(next);
    close();
  }

  // Cartão preso logo abaixo do chip, sem sair da tela.
  useLayoutEffect(() => {
    if (!open || !wide) return;
    const place = () => {
      const rect = trigger.current!.getBoundingClientRect();
      const width = 340;
      setPosition({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, wide]);

  // Foco na opção escolhida assim que o cartão aparece (ele só é desenhado depois de medir a posição).
  const placed = position !== null;
  useEffect(() => {
    if (open && wide && placed) panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [open, wide, placed]);

  // Esc e clique fora fecham.
  useEffect(() => {
    if (!open || !wide) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open, wide]);

  const current = value === null ? null : options.find((option) => option.value === value);
  const label = current?.label ?? placeholder;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={current ? selectedName(current.label) : title}
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className={`${PILL} shrink-0 gap-1.5 pr-3 disabled:opacity-50 ${elevated ? 'shadow-chip' : ''} ${
          current
            ? SELECTED[tone]
            : `border-border bg-surface text-fg hover:border-muted ${elevated ? 'dark:border-white/15 dark:bg-accent' : ''}`
        }`}>
        {label}
        <Icon icon={chevronDown} className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {wide ? (
        open &&
        position &&
        createPortal(
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label={title}
            style={{ top: position.top, left: position.left }}
            className="fixed z-50 flex w-[340px] animate-slide-up flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-lift">
            <p className="text-label text-muted">{hint}</p>
            <Options value={value} options={options} tone={tone} label={placeholder} onPick={pick} />
          </div>,
          document.body,
        )
      ) : (
        <Dialog open={open} title={title} onClose={() => setOpen(false)}>
          <div id={panelId} className="pt-2">
            <Options value={value} options={options} tone={tone} label={placeholder} onPick={pick} />
          </div>
        </Dialog>
      )}
    </>
  );
}
