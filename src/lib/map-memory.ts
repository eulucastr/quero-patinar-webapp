import type { View } from '@/lib/location';

// Onde o mapa estava quando a pessoa saiu da aba Mapa, para voltar no mesmo lugar.
// Só na memória: recarregar a página começa de novo (na localização atual, como na primeira visita).
// Guardado com a conta: outra pessoa que entrar no mesmo navegador não herda a posição.

let saved: { userId: string; view: View } | null = null;

export function rememberMapView(userId: string, view: View) {
  saved = { userId, view };
}

export function rememberedMapView(userId: string): View | null {
  return saved?.userId === userId ? saved.view : null;
}
