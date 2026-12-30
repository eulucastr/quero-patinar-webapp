import { supabase } from '@/lib/supabase';
import { USERNAME_PATTERN } from '@/lib/use-username-availability';

// Sugestão de nome de usuário a partir do nome, no cadastro.

const MAX = 20;
/** Quantas variações (nome, nome2, nome3…) conferir de uma vez. */
const TRIES = 30;

/** "Júlia Rodas" → "julia_rodas": sem acentos, minúsculas, palavras ligadas por _, até 20 caracteres. */
export function usernameBase(name: string) {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX)
    .replace(/_+$/, '');
  // Nome curto demais para um usuário válido (mínimo de 3): completa com o tema do app.
  if (!base) return '';
  return base.length >= 3 ? base : `${base}_patins`;
}

/** A variação `n` da base: 1 é a própria base; depois "base2", "base3"… cortando a base para caber nos 20. */
export function usernameVariant(base: string, n: number) {
  if (n === 1) return base;
  const suffix = String(n);
  return `${base.slice(0, MAX - suffix.length).replace(/[_.]+$/, '')}${suffix}`;
}

/** A primeira variação livre (ou null se todas as conferidas estiverem em uso). */
export function pickUsername(base: string, taken: Set<string>, tries = TRIES) {
  for (let n = 1; n <= tries; n += 1) {
    const candidate = usernameVariant(base, n);
    if (USERNAME_PATTERN.test(candidate) && !taken.has(candidate)) return candidate;
  }
  return null;
}

/** Sugere um usuário livre para `name`, conferindo no banco. null se não der (nome vazio, erro, tudo em uso). */
export async function suggestUsername(name: string, userId: string | undefined) {
  const base = usernameBase(name);
  if (!base) return null;
  const candidates = Array.from({ length: TRIES }, (_, i) => usernameVariant(base, i + 1));
  const { data, error } = await supabase.from('profiles').select('id, username').in('username', candidates);
  if (error) return null;
  // O próprio perfil (se já existir) não conta como "em uso".
  const taken = new Set(data.filter((row) => row.id !== userId).map((row) => row.username as string));
  return pickUsername(base, taken);
}
