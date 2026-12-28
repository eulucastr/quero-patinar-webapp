import { close } from 'ionicons/icons';
import { useEffect, useRef, type ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Painel que sobe da base da tela (no celular) ou aparece no centro (telas largas).
 * Clicar fora ou apertar Esc fecha.
 */
export function Dialog({ open, title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mt-auto mb-0 w-full max-w-xl rounded-t-lg bg-surface text-fg backdrop:bg-black/40 open:animate-slide-up sm:mb-auto sm:max-w-md sm:rounded-lg">
      {open && (
        <div className="flex flex-col gap-2 p-6 pt-3 pb-[max(env(safe-area-inset-bottom),24px)] sm:pt-6">
          {/* Alça: no celular mostra que o painel sobe da base e pode ser fechado. */}
          <span aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border sm:hidden" />
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-subtitle">{title}</h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={onClose}
              className="-mt-1 -mr-2 hidden size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-accent sm:flex">
              <Icon icon={close} className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
