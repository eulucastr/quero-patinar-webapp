import { createRootRoute, Link, Navigate, Outlet, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { cloudOffline, compassOutline } from 'ionicons/icons';

import { AppNav } from '@/components/app-nav';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingArea } from '@/components/ui/spinner';
import { redirectFor } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { clearReturnPath, peekReturnPath, rememberReturnPath } from '@/lib/return-path';

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: NotFound,
});

/** Endereço que não existe (link errado ou antigo): explica e leva ao início. Vale para todos, logados ou não. */
function NotFound() {
  return (
    <main className="flex min-h-dvh">
      <EmptyState
        icon={compassOutline}
        title="Página não encontrada"
        description="O link pode estar errado, ou a página não existe mais.">
        <Link to="/" className={buttonClass('primary')}>
          Ir para o início
        </Link>
      </EmptyState>
    </main>
  );
}

function Root() {
  const { status, session, profile, isAdmin, isSuperadmin, reload, signOut } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  // Durante uma navegação, a tela anterior continua na árvore até a nova carregar
  // (o location já muda antes): vale o que está de fato sendo mostrado.
  const renderedPath = useRouterState({ select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname });
  const inTabs = useRouterState({ select: (state) => state.matches.some((match) => match.routeId === '/_tabs') });
  const href = useRouterState({ select: (state) => state.location.href });
  // Nenhuma rota bate com o endereço inteiro (só a raiz, ou só o começo, como /lugar/abc/sobrando): é a página 404,
  // que não pede login nem perfil.
  const unknownPath = useRouterState({
    select: (state) => {
      const leaf = state.matches.at(-1);
      const clean = (value: string) => value.replace(/\/+$/, '') || '/';
      return !!leaf && clean(leaf.pathname) !== clean(state.location.pathname);
    },
  });

  // Chegou (logada e com perfil) a uma tela de verdade: o "voltar para" já foi usado, ou não vale mais.
  const settled = status === 'ready' && !!session && !!profile?.cep && path !== '/entrar' && path !== '/completar-perfil';
  useEffect(() => {
    if (settled) clearReturnPath();
  }, [settled, path]);

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh">
        <LoadingArea />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-dvh">
        <EmptyState
          icon={cloudOffline}
          title="Não foi possível carregar"
          description="Confira sua internet e tente de novo.">
          <Button label="Tentar de novo" onClick={reload} />
          <Button label="Sair" variant="accent" onClick={signOut} />
        </EmptyState>
      </div>
    );
  }

  const access = { signedOut: !session, needsProfile: !!session && !profile?.cep, isAdmin, isSuperadmin };
  const target = unknownPath ? null : redirectFor(path, access);
  // Sem entrar, o link aberto (um perfil, um evento) fica guardado para depois do login.
  if (target === '/entrar') rememberReturnPath(href);
  // Acabou de entrar (ou de completar o perfil): volta para esse link em vez do mapa.
  const back = target === '/' && (path === '/entrar' || path === '/completar-perfil') ? peekReturnPath() : null;
  if (back) {
    // O caminho guardado já vem pronto (ex.: /perfil/ana): vai como está, com a busca em separado.
    const url = new URL(back, window.location.origin);
    return (
      <Navigate
        to={url.pathname as '/'}
        search={Object.fromEntries(url.searchParams) as never}
        hash={url.hash.slice(1) || undefined}
        replace
      />
    );
  }
  if (target) return <Navigate to={target} replace />;
  // Ex.: logo depois de sair, a tela de Perfil ainda não pode aparecer sem a sessão.
  if (!unknownPath && redirectFor(renderedPath, access)) {
    return (
      <div className="flex min-h-dvh">
        <LoadingArea />
      </div>
    );
  }
  // Entrar e completar o perfil ocupam a tela toda; o resto tem navegação (também para visitantes).
  if (path === '/entrar' || (session && !profile)) return <Outlet />;
  return (
    <>
      <div className="lg:pl-sidebar">
        <Outlet />
      </div>
      <AppNav showOnMobile={inTabs} />
      <SignInPrompt />
    </>
  );
}
