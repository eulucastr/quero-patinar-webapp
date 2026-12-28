import { checkmark, chevronForward, location } from 'ionicons/icons';

import { KIND, type ContentKind } from '@/lib/kinds';

import { Icon } from '@/components/ui/icon';

type Props = {
  kind: ContentKind;
  marked: boolean;
  error?: string;
  disabled?: boolean;
  onClick: () => void;
};

/** Campo de local do formulário: abre o mapa para marcar o ponto. */
export function LocationRow({ kind, marked, error, disabled, onClick }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-label">Local no mapa</span>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`flex items-center gap-4 rounded-md border bg-accent p-2 pr-4 text-left active:opacity-70 disabled:opacity-70 ${
          error ? 'border-danger' : 'border-accent'
        }`}>
        <span className={`flex size-10 items-center justify-center rounded-full ${KIND[kind].fill}`}>
          <Icon icon={marked ? checkmark : location} />
        </span>
        <span className="flex-1">{marked ? 'Local marcado' : 'Marcar no mapa'}</span>
        <Icon icon={chevronForward} className="size-5 text-muted" />
      </button>
      {!!error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
