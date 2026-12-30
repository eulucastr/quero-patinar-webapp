// Quem pode ver cada página (as regras do Stack.Protected do app móvel).

export type Access = { signedOut: boolean; needsProfile: boolean; isAdmin: boolean; isSuperadmin?: boolean };

/**
 * O que quem não entrou (visitante) pode ver: o mapa, as abas Lugares, Comunidade e Eventos, e as páginas de
 * lugares, grupos, eventos e pessoas. Só para ver: agir (favoritar, participar, criar…) pede para entrar.
 */
export function isPublicPath(path: string) {
  if (['/', '/lugares', '/comunidade', '/eventos', '/entrar'].includes(path)) return true;
  return /^\/(lugar|grupo|evento|perfil)\/[^/]+$/.test(path);
}

/** Para onde mandar quem não pode ver `path`; null se pode. */
export function redirectFor(path: string, { signedOut, needsProfile, isAdmin, isSuperadmin = false }: Access) {
  if (signedOut) return isPublicPath(path) ? null : '/entrar';
  if (needsProfile) return path === '/completar-perfil' ? null : '/completar-perfil';
  if (path === '/entrar' || path === '/completar-perfil') return '/';
  // A aba fica escondida; isto cobre quem chegar por um link.
  if (!isSuperadmin && (path === '/equipe' || path === '/modalidades')) return '/';
  if (
    !isAdmin &&
    (path === '/moderacao' || path === '/atributos' || path.startsWith('/revisao') || path.startsWith('/editar-lugar'))
  )
    return '/';
  return null;
}
