import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';

/** Quantos itens cada aba mostra (o resto, no "Mostrar todos"). */
const SHOWN = 5;

const SELECTED = {
  group: 'bg-group text-on-group',
  event: 'bg-event text-on-event',
  spot: 'bg-spot text-on-spot',
} as const;

export type TabItem = { key: string; row: ReactNode };

export type Tab = {
  id: string;
  label: string;
  tone: keyof typeof SELECTED;
  items: TabItem[];
  /** O que dizer quando não há nada nessa aba. */
  empty: string;
  /** Título da lista completa (ex.: "Lugares de Bia"). */
  allTitle: string;
};

/**
 * Grupos, eventos e lugares de uma pessoa num bloco com abas (nessa ordem). Cada aba mostra a lista, até 5 itens;
 * com mais, "Mostrar todos" abre a lista inteira. As abas seguem o padrão de abas acessíveis: setas trocam de aba,
 * e só a aba escolhida entra na ordem do Tab.
 */
export function ActivityTabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const id = useId();
  // Começa na primeira aba que tem algo (ou na primeira, se todas estiverem vazias).
  const [selected, setSelected] = useState(() => (tabs.find((tab) => tab.items.length) ?? tabs[0]).id);
  const [open, setOpen] = useState(false);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, tabs.findIndex((tab) => tab.id === selected));
  const tab = tabs[index];

  function onKeyDown(event: KeyboardEvent) {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (index + moves[event.key] + tabs.length) % tabs.length;
    setSelected(tabs[next].id);
    buttons.current[next]?.focus();
  }

  return (
    <section aria-label={label}>
      <Card className="gap-3!">
        <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="grid grid-cols-3 gap-1 rounded-full bg-accent p-1">
          {tabs.map((item, position) => {
            const active = item.id === tab.id;
            return (
              <button
                key={item.id}
                ref={(element) => {
                  buttons.current[position] = element;
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`${id}-panel`}
                tabIndex={active ? 0 : -1}
                onClick={() => setSelected(item.id)}
                className={`min-h-10 rounded-full px-2 text-label whitespace-nowrap transition-colors pointer-coarse:min-h-11 ${
                  active ? `${SELECTED[item.tone]} shadow-chip` : 'text-on-accent hover:bg-border'
                }`}>
                {item.label} ({item.items.length})
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab.id}`} tabIndex={0} className="rounded-md">
          {tab.items.length === 0 ? (
            <p className="px-1 py-6 text-center text-muted">{tab.empty}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {tab.items.slice(0, SHOWN).map((item) => (
                <li key={item.key}>{item.row}</li>
              ))}
            </ul>
          )}
        </div>

        {tab.items.length > SHOWN && (
          <Button
            label={`Mostrar todos (${tab.items.length})`}
            variant="accent"
            size="sm"
            className="self-center"
            onClick={() => setOpen(true)}
          />
        )}
      </Card>

      <Dialog open={open} title={tab.allTitle} onClose={() => setOpen(false)}>
        {/* As linhas sobram 8px de cada lado (o fundo do hover): a lista dá esse espaço, sem rolar para o lado. */}
        <ul className="-mx-2 flex max-h-[65dvh] flex-col gap-1 overflow-x-hidden overflow-y-auto px-2">
          {tab.items.map((item) => (
            <li key={item.key}>{item.row}</li>
          ))}
        </ul>
      </Dialog>
    </section>
  );
}
