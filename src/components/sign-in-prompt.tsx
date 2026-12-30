import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { rememberReturnPath } from '@/lib/return-path';
import { closeSignInPrompt, signInPromptReason, subscribeSignInPrompt } from '@/lib/sign-in-gate';

/** "Entre para continuar": aparece quando um visitante tenta agir. Fica na raiz, dentro do roteador. */
export function SignInPrompt() {
  const reason = useSyncExternalStore(subscribeSignInPrompt, signInPromptReason);
  const href = useRouterState({ select: (state) => state.location.href });
  const navigate = useNavigate();

  function signIn() {
    // Depois de entrar (ou criar a conta), volta para esta página.
    rememberReturnPath(href);
    closeSignInPrompt();
    navigate({ to: '/entrar' });
  }

  return (
    <Dialog open={reason !== null} title="Entre para continuar" onClose={closeSignInPrompt}>
      <p>{reason}</p>
      <p className="text-label text-muted">É de graça. Depois de entrar, você volta para esta mesma página.</p>
      <div className="mt-2 flex flex-col gap-2">
        <Button label="Entrar ou criar conta" onClick={signIn} />
        <Button label="Agora não" variant="accent" onClick={closeSignInPrompt} />
      </div>
    </Dialog>
  );
}
