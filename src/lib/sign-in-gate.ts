import { useAuth } from '@/lib/auth';

// Visitantes (quem não entrou) veem o app, mas agir pede para entrar: favoritar, participar, dizer "Eu vou",
// criar… A explicação (SignInPrompt, na raiz) diz o que a pessoa ia fazer e leva a /entrar; depois de entrar,
// ela volta para a mesma página.

let reason: string | null = null;
const listeners = new Set<() => void>();

export function subscribeSignInPrompt(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** O que a pessoa tentou fazer ("Para favoritar lugares…"), ou null se a explicação está fechada. */
export function signInPromptReason() {
  return reason;
}

export function askToSignIn(why: string) {
  reason = why;
  listeners.forEach((listener) => listener());
}

export function closeSignInPrompt() {
  reason = null;
  listeners.forEach((listener) => listener());
}

/**
 * `requireSignIn(motivo)`: true se a pessoa já entrou (pode seguir); senão abre a explicação e devolve false.
 * `userId`: null para visitantes.
 */
export function useSignInGate() {
  const userId = useAuth().session?.user.id ?? null;
  return {
    userId,
    requireSignIn: (why: string) => {
      if (userId) return true;
      askToSignIn(why);
      return false;
    },
  };
}
