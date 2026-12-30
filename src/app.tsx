import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { LocationConsent } from '@/components/location-consent';
import { DialogsProvider } from '@/components/ui/dialogs';
import { ToastProvider } from '@/components/ui/toasts';
import { AuthProvider } from '@/lib/auth';
import { queryClient } from '@/lib/query';

import { routeTree } from './routeTree.gen';

const router = createRouter({ routeTree, defaultPreload: 'intent', scrollRestoration: true });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

export function renderApp(root: HTMLElement) {
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <DialogsProvider>
            <ToastProvider>
              <RouterProvider router={router} />
              <LocationConsent />
            </ToastProvider>
          </DialogsProvider>
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
