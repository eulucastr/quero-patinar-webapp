import { QueryClient } from '@tanstack/react-query';

// Os dados voltam a ser buscados quando a tela abre e quando a aba do navegador volta ao foco,
// como o useFocusData do app móvel.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 0, retry: 1, refetchOnWindowFocus: true },
  },
});
