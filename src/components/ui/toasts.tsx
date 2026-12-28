import { alertCircle, checkmarkCircle } from 'ionicons/icons';
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';

// Avisos curtos que somem sozinhos: confirmam o que aconteceu sem interromper a pessoa.

type Toast = {
  id: number;
  message: string;
  tone: 'success' | 'error';
  action?: { label: string; onClick: () => void };
};

type Show = (message: string, options?: { tone?: Toast['tone']; action?: Toast['action'] }) => void;

const ToastContext = createContext<Show | null>(null);

export function useToast() {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast precisa estar dentro de ToastProvider');
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);

  const show = useCallback<Show>(
    (message, { tone = 'success', action } = {}) => {
      nextId.current += 1;
      const id = nextId.current;
      // Um aviso por vez: o novo substitui o anterior.
      setToasts([{ id, message, tone, action }]);
      // Com ação (ex.: Desfazer), fica mais tempo na tela.
      setTimeout(() => dismiss(id), action ? 7000 : 4000);
    },
    [dismiss],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label="Avisos"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(max(env(safe-area-inset-bottom),12px)+84px)] z-[60] mx-auto flex max-w-md flex-col items-center gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:items-end">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex w-full animate-slide-up items-center gap-3 rounded-full bg-near-black py-2 pr-2 pl-4 text-white shadow-lift lg:w-auto lg:min-w-80 dark:bg-[#f5f5f7] dark:text-near-black">
            <Icon
              icon={toast.tone === 'success' ? checkmarkCircle : alertCircle}
              className={`size-5 ${toast.tone === 'success' ? 'text-[#7ee0a1] dark:text-success' : 'text-[#ff8a80] dark:text-danger'}`}
            />
            <p className="min-w-0 flex-1 py-1 text-label">{toast.message}</p>
            {toast.action ? (
              <button
                type="button"
                onClick={() => {
                  toast.action!.onClick();
                  dismiss(toast.id);
                }}
                className="min-h-9 rounded-full px-3 text-label font-semibold underline-offset-2 hover:underline">
                {toast.action.label}
              </button>
            ) : (
              <span className="w-2" />
            )}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
