import { createContext, use, useCallback, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

// Avisos e confirmações do app (no lugar do Alert do React Native).

type ConfirmOptions = { title: string; message: string; confirmLabel: string; destructive?: boolean };

type Dialogs = {
  alert: (title: string, message: string) => Promise<void>;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

type Current = (ConfirmOptions & { kind: 'confirm' }) | { kind: 'alert'; title: string; message: string };

const DialogsContext = createContext<Dialogs | null>(null);

export function useDialogs() {
  const dialogs = use(DialogsContext);
  if (!dialogs) throw new Error('useDialogs precisa estar dentro de DialogsProvider');
  return dialogs;
}

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ dialog: Current; resolve: (ok: boolean) => void } | null>(null);

  const open = useCallback(
    (dialog: Current) => new Promise<boolean>((resolve) => setCurrent({ dialog, resolve })),
    [],
  );
  const alert = useCallback(
    async (title: string, message: string) => {
      await open({ kind: 'alert', title, message });
    },
    [open],
  );
  const confirm = useCallback((options: ConfirmOptions) => open({ kind: 'confirm', ...options }), [open]);

  function finish(ok: boolean) {
    current?.resolve(ok);
    setCurrent(null);
  }

  const dialog = current?.dialog;
  return (
    <DialogsContext value={{ alert, confirm }}>
      {children}
      <Dialog open={!!dialog} title={dialog?.title ?? ''} onClose={() => finish(false)}>
        {dialog && <p className="text-muted">{dialog.message}</p>}
        {dialog?.kind === 'confirm' ? (
          <>
            <Button
              label={dialog.confirmLabel}
              variant={dialog.destructive ? 'danger' : 'primary'}
              onClick={() => finish(true)}
            />
            <Button label="Cancelar" variant="accent" onClick={() => finish(false)} />
          </>
        ) : (
          <Button label="OK" onClick={() => finish(true)} />
        )}
      </Dialog>
    </DialogsContext>
  );
}
