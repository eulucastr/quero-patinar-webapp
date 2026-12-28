import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export const USERNAME_PATTERN = /^[a-z0-9_.]{3,20}$/;

export type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'unknown';

/** `current`: o nome que a pessoa já tem (editar perfil); esse vale na hora, sem consultar. */
export function useUsernameAvailability(username: string, userId: string | undefined, current?: string) {
  const [result, setResult] = useState<{ username: string; status: UsernameStatus } | null>(null);
  const valid = USERNAME_PATTERN.test(username);
  const own = !!current && username === current;

  useEffect(() => {
    if (!valid || own) return;
    let active = true;
    // Espera a pessoa parar de digitar antes de consultar.
    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username)
        .maybeSingle();
      if (!active) return;
      const status = error ? 'unknown' : !data || data.id === userId ? 'available' : 'taken';
      setResult({ username, status });
    }, 400);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, userId, valid, own]);

  if (!username) return 'idle';
  if (!valid) return 'invalid';
  if (own) return 'available';
  return result?.username === username ? result.status : 'checking';
}
