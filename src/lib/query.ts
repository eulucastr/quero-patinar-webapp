import { QueryClient } from '@tanstack/react-query';

// Os dados valem por 2 minutos: abrir uma tela ou voltar para a aba do navegador só busca de novo o que já passou
// disso (menos pedidos ao Supabase, que no plano gratuito tem pouca banda). O que a própria pessoa salva aparece na
// hora: salvar chama refreshAll, que busca tudo de novo.
const TWO_MINUTES = 2 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: TWO_MINUTES, retry: 1, refetchOnWindowFocus: true },
  },
});
