import { jwtVerify, SignJWT } from 'jose';

import { ACCESS_TOKEN_SECONDS, JWT_SECRET, PUBLIC_URL, PUBLISHABLE_KEY } from './config.ts';
import type { Claims } from './db.ts';

export type TokenUser = {
  id: string;
  email: string;
  raw_app_meta_data: Record<string, unknown> | null;
  raw_user_meta_data: Record<string, unknown> | null;
};

/** Token de acesso no mesmo formato do Auth do Supabase. */
export async function signAccessToken(user: TokenUser, sessionId: string) {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + ACCESS_TOKEN_SECONDS;
  const token = await new SignJWT({
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    phone: '',
    app_metadata: user.raw_app_meta_data ?? {},
    user_metadata: user.raw_user_meta_data ?? {},
    session_id: sessionId,
    is_anonymous: false,
    aal: 'aal1',
    amr: [{ method: 'password', timestamp: now }],
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setIssuer(`${PUBLIC_URL}/auth/v1`)
    .setIssuedAt(now)
    .setExpirationTime(expiresAt)
    .sign(JWT_SECRET);
  return { token, expiresAt };
}

export class AuthError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Descobre quem está chamando, como o gateway do Supabase: a chave publishable é obrigatória,
 * e um token de login válido no Authorization troca o papel anon por authenticated.
 */
export async function claimsFrom(headers: Headers): Promise<Claims> {
  const apikey = headers.get('apikey');
  const bearer = headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (apikey !== PUBLISHABLE_KEY && bearer !== PUBLISHABLE_KEY) {
    throw new AuthError(401, 'invalid_api_key', 'Invalid API key');
  }
  if (!bearer || bearer === PUBLISHABLE_KEY) return { role: 'anon' };

  try {
    const { payload } = await jwtVerify(bearer, JWT_SECRET, { algorithms: ['HS256'] });
    if (payload.role !== 'authenticated' || typeof payload.sub !== 'string') {
      throw new AuthError(401, 'bad_jwt', 'Invalid JWT');
    }
    return payload as Claims;
  } catch (cause) {
    if (cause instanceof AuthError) throw cause;
    const expired = (cause as { code?: string }).code === 'ERR_JWT_EXPIRED';
    throw new AuthError(401, expired ? 'PGRST301' : 'bad_jwt', expired ? 'JWT expired' : 'Invalid JWT');
  }
}
