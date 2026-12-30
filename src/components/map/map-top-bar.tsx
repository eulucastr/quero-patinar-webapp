import { closeCircle, navigate, search as searchIcon } from 'ionicons/icons';
import { useId, useState } from 'react';

import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { ModalityFilter } from '@/components/map/modality-filter';
import { KIND } from '@/lib/kinds';
import type { Filter, SearchItem } from '@/lib/map-filter';
import { normalize } from '@/lib/text';

export type { Filter, SearchItem };

type Props = {
  filter: Filter;
  onFilter: (filter: Filter) => void;
  items: SearchItem[];
  onPick: (item: SearchItem) => void;
  onLocate: () => void;
  locating: boolean;
};

export function MapTopBar({ filter, onFilter, items, onPick, onLocate, locating }: Props) {
  const listId = useId();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const term = normalize(search.trim());
  const results = term ? items.filter((item) => normalize(item.name).includes(term)).slice(0, 6) : [];
  const open = !!term;

  function pick(item: SearchItem) {
    setSearch('');
    setActive(0);
    onPick(item);
  }

  return (
    <div className="pointer-events-none flex flex-col gap-2">
      <div className="pointer-events-auto flex gap-2 px-4">
        <div className="flex h-[50px] min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-4 shadow-float focus-within:outline-2 focus-within:outline-tint dark:bg-accent dark:ring-1 dark:ring-white/15">
          <Icon icon={searchIcon} className="size-[18px] text-muted" />
          <input
            type="search"
            role="combobox"
            aria-label="Buscar lugares, grupos e eventos"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
            placeholder="Buscar lugares, grupos e eventos"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && results.length) {
                event.preventDefault();
                setActive((active + 1) % results.length);
              } else if (event.key === 'ArrowUp' && results.length) {
                event.preventDefault();
                setActive((active - 1 + results.length) % results.length);
              } else if (event.key === 'Enter' && results[active]) {
                event.preventDefault();
                pick(results[active]);
              } else if (event.key === 'Escape' && search) {
                event.stopPropagation();
                setSearch('');
              }
            }}
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-fg outline-none placeholder:text-muted lg:text-body [&::-webkit-search-cancel-button]:hidden"
          />
          {!!search && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => setSearch('')}
              className="-mr-1 p-1 text-muted hover:text-fg">
              <Icon icon={closeCircle} className="size-[18px]" />
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Ir para minha localização"
          title="Minha localização"
          disabled={locating}
          onClick={onLocate}
          className="flex size-[50px] shrink-0 items-center justify-center rounded-full bg-surface text-fg shadow-float transition-colors hover:bg-accent disabled:opacity-50 dark:bg-accent dark:ring-1 dark:ring-white/15 dark:hover:bg-border">
          <Icon icon={navigate} className={locating ? 'size-5 animate-pulse' : 'size-5'} />
        </button>
      </div>

      {open && (
        <div className="pointer-events-auto px-4">
          <Card className="gap-0! p-2">
            {results.length === 0 ? (
              <p className="px-2 py-2 text-muted">Nada encontrado com “{search.trim()}”.</p>
            ) : (
              <ul id={listId} role="listbox" aria-label="Resultados">
                {results.map((item, index) => (
                  <li
                    key={`${item.kind}-${item.id}`}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseEnter={() => setActive(index)}
                    // mousedown: escolhe antes de o campo perder o foco.
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pick(item);
                    }}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 ${index === active ? 'bg-accent' : ''}`}>
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full ${KIND[item.kind].fill}`}>
                      <Icon icon={KIND[item.kind].icon} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span className="text-label text-muted">{KIND[item.kind].label}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Sempre numa linha só: no celular, o que não couber rola para o lado (o chip cortado na borda mostra que
          há mais); no computador a fileira pode passar da largura do painel (o mapa está ao lado). O vão entre os
          chips deixa o mapa livre. O py dá espaço para a sombra dos chips, que a rolagem cortaria. */}
      <div
        role="group"
        aria-label="Filtros do mapa"
        className="no-scrollbar pointer-events-none -my-1 flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-2.5 *:pointer-events-auto lg:w-max lg:overflow-visible">
        <Chip
          elevated
          label="Tudo"
          selected={filter.kind === 'all' && !filter.modality}
          onClick={() => onFilter({ kind: 'all', modality: null })}
        />
        <Chip
          elevated
          label="Lugares"
          tone="spot"
          selected={filter.kind === 'spot'}
          onClick={() => onFilter({ kind: 'spot', modality: filter.modality })}
        />
        <Chip
          elevated
          label="Grupos"
          tone="group"
          selected={filter.kind === 'group'}
          onClick={() => onFilter({ kind: 'group', modality: null })}
        />
        <Chip
          elevated
          label="Eventos"
          tone="event"
          selected={filter.kind === 'event'}
          onClick={() => onFilter({ kind: 'event', modality: filter.modality })}
        />
        {/* Lugares e eventos têm modalidades; grupos não. */}
        <ModalityFilter
          value={filter.modality}
          onChange={(modality) =>
            onFilter({ kind: modality && filter.kind === 'group' ? 'all' : filter.kind, modality })
          }
        />
      </div>
    </div>
  );
}
