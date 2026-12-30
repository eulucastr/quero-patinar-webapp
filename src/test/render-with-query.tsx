import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { render } from 'vitest-browser-react';

import { DEFAULT_MODALITIES } from '@/lib/modalities';
import { modalitiesQuery } from '@/lib/queries';

/**
 * Renderiza com um cliente do TanStack Query próprio, já com a lista de modalidades de sempre (sem rede).
 * Para componentes que leem dados compartilhados, como o filtro de modalidade.
 */
export function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(modalitiesQuery().queryKey, DEFAULT_MODALITIES);
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
