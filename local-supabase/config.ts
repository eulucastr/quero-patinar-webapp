import path from 'node:path';

// Só para desenvolvimento local. Os valores de produção ficam no Supabase.
export const PORT = Number(process.env.LOCAL_SUPABASE_PORT ?? 54321);
export const PUBLIC_URL = `http://localhost:${PORT}`;

/** Igual a VITE_SUPABASE_PUBLISHABLE_KEY em .env.development. */
export const PUBLISHABLE_KEY = 'sb_publishable_local_dev';

/** Assina os tokens de login locais. Não é segredo: só vale nesta máquina. */
export const JWT_SECRET = new TextEncoder().encode('local-supabase-dev-secret-not-for-production');
export const ACCESS_TOKEN_SECONDS = 3600;

export const STORAGE_DIR = path.resolve(
  import.meta.dirname,
  '../supabase',
  process.env.DB_NAME && process.env.DB_NAME !== 'postgres' ? `.local-storage-${process.env.DB_NAME}` : '.local-storage',
);
