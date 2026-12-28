// Quem pode ver cada página (as regras do Stack.Protected do app móvel).

export type Access = { signedOut: boolean; needsProfile: boolean; isAdmin: boolean; isSuperadmin?: boolean };

/** Para onde mandar quem não pode ver `path`; null se pode. */
export function redirectFor(path: string, { signedOut, needsProfile, isAdmin, isSuperadmin = false }: Access) {
  if (signedOut) return path === '/entrar' ? null : '/entrar';
  if (needsProfile) return path === '/completar-perfil' ? null : '/completar-perfil';
  if (path === '/entrar' || path === '/completar-perfil') return '/';
  // A aba fica escondida; isto cobre quem chegar por um link.
  if (!isSuperadmin && path === '/equipe') return '/';
  if (!isAdmin && (path === '/moderacao' || path.startsWith('/revisao') || path.startsWith('/editar-pico'))) return '/';
  return null;
}
