import type { Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { fetchProfile, type Profile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

type Auth = {
  status: 'loading' | 'ready' | 'error';
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  /** Superadmin também gerencia a equipe (adiciona, remove e promove admins). */
  isSuperadmin: boolean;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth precisa estar dentro de AuthProvider');
  return auth;
}

type AdminRole = 'admin' | 'superadmin' | null;

type Loaded = { userId: string; profile: Profile | null; role: AdminRole; failed: boolean };

// Se a consulta falhar, a pessoa é tratada como usuária comum.
async function fetchAdminRole(): Promise<AdminRole> {
  const result = await supabase.rpc('my_admin_role');
  return result.data === 'admin' || result.data === 'superadmin' ? result.data : null;
}

async function load(userId: string): Promise<Loaded> {
  try {
    const [profile, role] = await Promise.all([fetchProfile(userId), fetchAdminRole()]);
    return { userId, profile, role, failed: false };
  } catch {
    return { userId, profile: null, role: null, failed: true };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined enquanto a sessão salva no navegador ainda não foi lida.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    // Confere no servidor se a sessão salva ainda existe (conta apagada, sessão encerrada...).
    // Se não existir, o supabase-js sai sozinho e avisa pelo onAuthStateChange.
    supabase.auth.getUser();
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    load(userId).then((result) => {
      if (active) setLoaded(result);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const reload = useCallback(async () => {
    if (userId) setLoaded(await load(userId));
  }, [userId]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  // Só vale o perfil carregado para a pessoa que está logada agora.
  const current = userId && loaded?.userId === userId ? loaded : null;
  const status = session === undefined || (userId && !current) ? 'loading' : current?.failed ? 'error' : 'ready';

  return (
    <AuthContext
      value={{
        status,
        session: session ?? null,
        profile: current?.profile ?? null,
        isAdmin: !!current?.role,
        isSuperadmin: current?.role === 'superadmin',
        reload,
        signOut,
      }}>
      {children}
    </AuthContext>
  );
}
