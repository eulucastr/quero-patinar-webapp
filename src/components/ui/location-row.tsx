import { checkmark, chevronForward, location } from 'ionicons/icons';

import { MapHeader } from '@/components/map/map-header';
import { Icon } from '@/components/ui/icon';
import { KIND, type ContentKind } from '@/lib/kinds';
import { CLOSE_ZOOM, RIO_DE_JANEIRO, type Point, type View } from '@/lib/location';
import { useFinePointer } from '@/lib/media';
import { useReference } from '@/lib/reference-point';

/** Zoom da prévia antes de marcar: o bairro de quem está criando, para situar. */
const AREA_ZOOM = 12;

type Props = {
  kind: ContentKind;
  /** O ponto marcado (null enquanto não marcou). */
  point: Point | null;
  error?: string;
  disabled?: boolean;
  onClick: () => void;
};

/**
 * Campo de local do formulário: uma prévia do mapa e a linha que abre o seletor.
 * Antes de marcar, a prévia mostra a região de quem está criando (localização atual ou CEP) com um convite;
 * depois, o ponto escolhido com o pino na cor do tipo. Tocar na prévia ou na linha abre o seletor.
 */
export function LocationRow({ kind, point, error, disabled, onClick }: Props) {
  const reference = useReference();
  const finePointer = useFinePointer();
  const marked = !!point;
  // Antes de marcar: onde a pessoa está, ou o Rio enquanto não se sabe (sem localização nem CEP).
  const locating = !reference.point && reference.source === null && reference.gps === 'locating';
  const view: View | null = point
    ? { ...point, zoom: CLOSE_ZOOM }
    : reference.point
      ? { ...reference.point, zoom: AREA_ZOOM }
      : locating
        ? null
        : RIO_DE_JANEIRO;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label">Local no mapa</span>
      <div
        className={`overflow-hidden rounded-md border bg-accent ${error ? 'border-danger' : 'border-accent'} ${
          disabled ? 'opacity-70' : ''
        }`}>
        <div className="relative">
          <MapHeader view={view} height={160} pin={point ? kind : undefined} />
          {/*
            A prévia inteira abre o seletor com o mouse ou o dedo. Para teclado e leitores de tela, o caminho é a
            linha logo abaixo (um só botão com nome). Fica abaixo do ⓘ dos créditos, que continua clicável.
          */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            disabled={disabled}
            onClick={onClick}
            className="group absolute inset-0 z-[1] flex cursor-pointer items-center justify-center disabled:cursor-not-allowed">
            {!marked && (
              <>
                {/* Véu leve: ainda não é um lugar escolhido, só a região. */}
                <span className="absolute inset-0 bg-surface/35" />
                <span className="relative flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-label shadow-float transition-transform group-hover:scale-105">
                  <Icon icon={location} className="size-[18px]" />
                  {finePointer ? 'Clique para escolher no mapa' : 'Toque para escolher no mapa'}
                </span>
              </>
            )}
          </button>
        </div>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className="flex w-full items-center gap-4 p-2 pr-4 text-left active:opacity-70 disabled:cursor-not-allowed">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${KIND[kind].fill}`}>
            <Icon icon={marked ? checkmark : location} />
          </span>
          <span className="flex-1">{marked ? 'Local marcado' : 'Marcar no mapa'}</span>
          {marked && <span className="text-label text-muted">Alterar</span>}
          <Icon icon={chevronForward} className="size-5 text-muted" />
        </button>
      </div>
      {!!error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
