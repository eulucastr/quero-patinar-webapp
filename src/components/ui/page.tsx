import { Link, useCanGoBack, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { chevronBack } from 'ionicons/icons';
import { useEffect, type ReactNode } from 'react';

import { Icon } from '@/components/ui/icon';
import { useAuth } from '@/lib/auth';
import { rememberReturnPath } from '@/lib/return-path';

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Quero Patinar` : 'Quero Patinar';
  }, [title]);
}

/** Volta para a tela anterior; sem histórico (link aberto direto), vai para o mapa. */
export function useGoBack() {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  return () => (canGoBack ? router.history.back() : navigate({ to: '/' }));
}

/** Largura do conteúdo: formulários e leitura ficam estreitos; listas em grade, largos. */
const WIDTHS = { narrow: 'max-w-xl', wide: 'max-w-5xl' } as const;
type Width = keyof typeof WIDTHS;

function BackButton() {
  const goBack = useGoBack();
  return (
    <button
      type="button"
      aria-label="Voltar"
      onClick={goBack}
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-tint transition-colors hover:bg-accent active:bg-accent">
      <Icon icon={chevronBack} className="size-6" />
    </button>
  );
}

/**
 * Visitantes no celular: as telas internas não têm a barra de abas, então o "Entrar" fica no canto do topo
 * (no computador ele está na barra lateral). Entrando, volta para esta tela.
 */
function GuestSignIn() {
  const signedIn = !!useAuth().session;
  const href = useRouterState({ select: (state) => state.location.href });
  if (signedIn) return null;
  return (
    <Link
      to="/entrar"
      onClick={() => rememberReturnPath(href)}
      className="justify-self-end rounded-full bg-primary px-3 py-2 text-label text-on-primary lg:hidden">
      Entrar
    </Link>
  );
}

type Props = {
  title: string;
  children: ReactNode;
  /** Sem o recuo e a largura máxima do conteúdo (telas com mapa no topo). */
  bare?: boolean;
  width?: Width;
  /** Ações ao lado do título no computador (ex.: Criar grupo). */
  actions?: ReactNode;
  /** Sem cabeçalho visível (a tela começa com um mapa); o título vale só para a aba do navegador. */
  headerless?: boolean;
};

/** Tela empilhada, com voltar no topo (o "Stack" do app móvel). */
export function StackPage({ title, children, bare = false, width = 'narrow' }: Props) {
  usePageTitle(title);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background">
        <div className={`mx-auto grid h-14 w-full grid-cols-[72px_1fr_72px] items-center px-2 lg:flex lg:h-16 lg:gap-2 lg:px-4 ${WIDTHS[width]}`}>
          <BackButton />
          <h1 className="truncate text-center text-subtitle lg:text-left">{title}</h1>
          <GuestSignIn />
        </div>
      </header>
      {bare ? (
        children
      ) : (
        <main className={`mx-auto flex w-full flex-1 flex-col gap-4 p-4 pb-8 lg:pt-8 ${WIDTHS[width]}`}>{children}</main>
      )}
    </div>
  );
}

/** Tela de uma aba: deixa espaço para a barra flutuante (no celular) e mostra o título. */
export function TabPage({ title, children, bare = false, width = 'narrow', actions, headerless = false }: Props) {
  usePageTitle(title);
  return (
    <div className="flex min-h-dvh flex-col pb-tab">
      {!headerless && (
        <>
          {/* Celular: título pequeno e centralizado, como no app. */}
          <header className="sticky top-0 z-20 flex h-14 items-center justify-center bg-background px-4 lg:hidden">
            <h1 className="truncate text-subtitle">{title}</h1>
          </header>
          {/* Computador: título grande, alinhado ao conteúdo, com as ações ao lado. */}
          <div className={`mx-auto hidden w-full items-end justify-between gap-4 px-4 pt-10 pb-2 lg:flex ${WIDTHS[width]}`}>
            <h1 className="text-[32px] leading-10 font-bold tracking-tight">{title}</h1>
            {actions}
          </div>
        </>
      )}
      {bare ? children : <main className={`mx-auto flex w-full flex-1 flex-col gap-2 p-4 ${WIDTHS[width]}`}>{children}</main>}
    </div>
  );
}
