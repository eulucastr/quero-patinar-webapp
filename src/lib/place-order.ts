// Ordem da aba Lugares.

type Row = { spot: { name: string }; distance: number | null; favorite: boolean };

/** Favoritos no topo; depois (e dentro deles) o mais perto primeiro; sem como medir, vão para o fim, por nome. */
export function byFavoriteThenDistance(a: Row, b: Row) {
  if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
  if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
  if (a.distance !== null) return -1;
  if (b.distance !== null) return 1;
  return a.spot.name.localeCompare(b.spot.name, 'pt-BR');
}
