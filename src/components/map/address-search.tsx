import { locationOutline, search } from 'ionicons/icons';
import { useState } from 'react';

import { Icon } from '@/components/ui/icon';
import { Spinner } from '@/components/ui/spinner';
import { TextField } from '@/components/ui/text-field';
import { CepError, cepDigits, locateCep, lookupCep } from '@/lib/cep';
import { searchAddress, type AddressResult } from '@/lib/geocoding';
import type { Point } from '@/lib/location';

type Status = 'idle' | 'loading' | 'done' | 'error';

/** Um CEP digitado sozinho (com ou sem traço). */
const ONLY_CEP = /^\s*\d{5}-?\d{3}\s*$/;

async function find(query: string): Promise<AddressResult[]> {
  if (!ONLY_CEP.test(query)) return searchAddress(query);
  try {
    const address = await lookupCep(cepDigits(query));
    const point = await locateCep(address);
    if (!point) return [];
    const label = [address.street, address.district, `${address.city} – ${address.state}`].filter(Boolean).join(', ');
    return [{ label, point }];
  } catch (cause) {
    if (cause instanceof CepError && cause.problem === 'not-found') return [];
    throw cause;
  }
}

/**
 * Busca por endereço ou CEP dentro do seletor de local. Com um resultado, o mapa vai direto até ele;
 * com vários, a pessoa escolhe. Depois, dá para ajustar arrastando o mapa.
 */
export function AddressSearch({ onFound }: { onFound: (point: Point) => void }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [results, setResults] = useState<AddressResult[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);

  function choose(result: AddressResult) {
    setChosen(result.label);
    setResults([]);
    onFound(result.point);
  }

  async function submit() {
    if (query.trim().length < 3) return;
    setStatus('loading');
    setChosen(null);
    try {
      const found = await find(query.trim());
      setStatus('done');
      if (found.length === 1) choose(found[0]);
      else setResults(found);
    } catch {
      setStatus('error');
      setResults([]);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Sem <form>: o seletor fica dentro do formulário do lugar/grupo/evento, e Enter não pode enviá-lo. */}
      <div role="search" aria-label="Buscar endereço">
        <TextField
          label="Endereço ou CEP"
          type="search"
          enterKeyHint="search"
          autoComplete="street-address"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setStatus('idle');
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            submit();
          }}
          placeholder="ex.: Av. Atlântica, 1702 ou 22021-001"
          trailing={
            status === 'loading' ? (
              <Spinner className="mr-2 size-5" />
            ) : (
              <button
                type="button"
                onClick={submit}
                aria-label="Buscar endereço"
                className="flex size-10 items-center justify-center rounded-full text-fg transition-colors hover:bg-border">
                <Icon icon={search} className="size-5" />
              </button>
            )
          }
        />
      </div>

      <div role="status" className="empty:hidden">
        {status === 'error' && (
          <p className="text-label text-danger">Não foi possível buscar agora. Arraste o mapa até o local.</p>
        )}
        {status === 'done' && !chosen && results.length === 0 && (
          <p className="text-label text-muted">Nada encontrado. Tente com o bairro e a cidade, ou arraste o mapa.</p>
        )}
        {chosen && (
          <p className="text-label text-muted">
            Mostrando <span className="font-medium text-fg">{chosen}</span>. Ajuste arrastando o mapa, se precisar.
          </p>
        )}
      </div>

      {results.length > 1 && (
        <ul aria-label="Endereços encontrados" className="-mx-2 flex max-h-56 flex-col overflow-y-auto">
          {results.map((result) => (
            <li key={`${result.point.latitude},${result.point.longitude},${result.label}`}>
              <button
                type="button"
                onClick={() => choose(result)}
                className="flex w-full items-start gap-2 rounded-md px-2 py-2.5 text-left transition-colors hover:bg-accent">
                <Icon icon={locationOutline} className="mt-0.5 size-5 shrink-0 text-muted" />
                <span>{result.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
