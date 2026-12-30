// Para onde voltar depois de entrar: quem abre um link compartilhado (um perfil, um evento) sem estar logado
// entra ou cria a conta e cai de volta nele, e não no mapa. Fica na sessionStorage da aba, que sobrevive à ida
// e volta do login com o Google.

const KEY = 'quero-patinar:voltar';

/**
 * Só caminhos do próprio app (nada de "//outro-site"), e não as telas de entrar e de completar o perfil. O mapa
 * puro ("/") também não: ele já é o padrão. O mapa com algo aberto ("/?item=…") vale.
 */
export function safeReturnPath(path: string | null | undefined) {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  const pathname = path.split(/[?#]/)[0];
  if (path === '/' || pathname === '/entrar' || pathname === '/completar-perfil') return null;
  return path;
}

/**
 * Guarda para onde voltar, sempre no lugar do que estava guardado antes: se `path` não serve (o mapa puro),
 * o antigo sai, e não fica valendo um destino velho (ex.: um perfil visto antes).
 */
export function rememberReturnPath(path: string) {
  const safe = safeReturnPath(path);
  try {
    if (safe) sessionStorage.setItem(KEY, safe);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Sem armazenamento: depois de entrar, vai para o mapa. Tudo bem.
  }
}

export function peekReturnPath() {
  try {
    return safeReturnPath(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function clearReturnPath() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nada a fazer.
  }
}
