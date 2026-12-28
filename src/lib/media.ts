import { useSyncExternalStore } from 'react';

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Layout de computador (a partir de 1024px), com a navegação na lateral. Igual ao `lg:` do Tailwind. */
export function useIsDesktop() {
  return useMediaQuery('(min-width: 64rem)');
}

/** Mouse ou trackpad (aponta com precisão); no toque é false. */
export function useFinePointer() {
  return useMediaQuery('(pointer: fine)');
}

/** Telas a partir de 640px (tablet e computador). Igual ao `sm:` do Tailwind. */
export function useIsWide() {
  return useMediaQuery('(min-width: 40rem)');
}
