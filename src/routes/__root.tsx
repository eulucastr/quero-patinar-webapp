import { createRootRoute, Navigate, Outlet, useRouterState } from '@tanstack/react-router';
import { cloudOffline } from 'ionicons/icons';

import { AppNav } from '@/components/app-nav';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingArea } from '@/components/ui/spinner';
import { redirectFor } from '@/lib/access';
import { useAuth } from '@/lib/auth';

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: () => <Navigate to="/" replace />,
});

function Root() {
  const { status, session, profile, isAdmin, isSuperadmin, reload, signOut } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  // Durante uma navegação, a tela anterior continua na árvore até a nova carregar
  // (o location já muda antes): vale o que está de fato sendo mostrado.
  const renderedPath = useRouterState({ select: (state) => state.matches.at(-1)?.pathname ?? state.location.pathname });
  const inTabs = useRouterState({ select: (state) => state.matches.some((match) => match.routeId === '/_tabs') });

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
  const target = redirectFor(path, access);
  if (target) return <Navigate to={target} replace />;
  // Ex.: logo depois de sair, a tela de Perfil ainda não pode aparecer sem a sessão.
  if (redirectFor(renderedPath, access)) {
    return (
      <div className="flex min-h-dvh">
        <LoadingArea />
      </div>
    );
  }
  // Sem perfil (entrar, completar perfil) a tela ocupa tudo; com perfil, há navegação.
  if (!profile) return <Outlet />;
  return (
    <>
      <div className="lg:pl-sidebar">
        <Outlet />
      </div>
      <AppNav showOnMobile={inTabs} />
    </>
  );
}
