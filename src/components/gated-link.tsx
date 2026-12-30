import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { useSignInGate } from '@/lib/sign-in-gate';

type Props = {
  to: '/novo-lugar' | '/novo-grupo' | '/novo-evento';
  className: string;
  /** O que dizer a um visitante ("Para criar um grupo, entre…"). */
  reason: string;
  children: ReactNode;
};

/** Link para criar algo: quem entrou vai direto; visitantes veem o mesmo botão, que pede para entrar. */
export function GatedLink({ to, className, reason, children }: Props) {
  const { userId, requireSignIn } = useSignInGate();
  if (userId)
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    );
  return (
    <button type="button" className={className} onClick={() => requireSignIn(reason)}>
      {children}
    </button>
  );
}
