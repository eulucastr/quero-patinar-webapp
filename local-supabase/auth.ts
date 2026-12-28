import { randomBytes } from 'node:crypto';

import { Hono, type Context } from 'hono';

import { ACCESS_TOKEN_SECONDS, PUBLISHABLE_KEY } from './config.ts';
import { sql } from './db.ts';
import { AuthError, claimsFrom, signAccessToken, type TokenUser } from './jwt.ts';

// Imitação do Auth do Supabase em /auth/v1: cadastro e login por e-mail e senha, sem confirmação
// de e-mail (como "Confirm email" desligado). O Google só funciona no Supabase de verdade.

type UserRow = TokenUser & {
  email_confirmed_at: Date | null;
  last_sign_in_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

const USER_FIELDS = sql`id, email, raw_app_meta_data, raw_user_meta_data, email_confirmed_at, last_sign_in_at, created_at, updated_at`;

/** Usuário no formato que o supabase-js espera. */
function toUser(user: UserRow) {
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: user.email_confirmed_at,
    phone: '',
    confirmed_at: user.email_confirmed_at,
    last_sign_in_at: user.last_sign_in_at,
    app_metadata: user.raw_app_meta_data ?? {},
    user_metadata: user.raw_user_meta_data ?? {},
    identities: [],
    created_at: user.created_at,
    updated_at: user.updated_at,
    is_anonymous: false,
  };
}

/** Erros no formato da API 2024-01-01 do Auth: { code, msg }. */
function fail(c: Context, cause: unknown) {
  if (cause instanceof AuthError) {
    return c.json({ code: cause.code, error_code: cause.code, msg: cause.message }, cause.status as 400);
  }
  console.error('[auth]', cause);
  return c.json({ code: 'unexpected_failure', error_code: 'unexpected_failure', msg: 'Unexpected failure' }, 500);
}

function requireKey(c: Context) {
  const apikey = c.req.header('apikey');
  if (apikey !== PUBLISHABLE_KEY) throw new AuthError(401, 'invalid_api_key', 'Invalid API key');
}

async function issueSession(user: UserRow, sessionId?: string) {
  const [{ id }] = sessionId
    ? [{ id: sessionId }]
    : await sql<{ id: string }[]>`insert into auth.sessions (user_id) values (${user.id}) returning id`;
  const refreshToken = randomBytes(24).toString('base64url');
  await sql`insert into auth.refresh_tokens (token, user_id, session_id) values (${refreshToken}, ${user.id}, ${id})`;
  const [updated] = await sql<UserRow[]>`
    update auth.users set last_sign_in_at = now() where id = ${user.id} returning ${USER_FIELDS}
  `;
  const { token, expiresAt } = await signAccessToken(updated, id);
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: ACCESS_TOKEN_SECONDS,
    expires_at: expiresAt,
    refresh_token: refreshToken,
    user: toUser(updated),
  };
}

export const auth = new Hono();

auth.use(async (c, next) => {
  await next();
  c.header('X-Supabase-Api-Version', '2024-01-01');
});

auth.post('/signup', async (c) => {
  try {
    requireKey(c);
    const body = (await c.req.json()) as { email?: string; password?: string; data?: Record<string, unknown> };
    const email = body.email?.trim().toLowerCase() ?? '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AuthError(400, 'validation_failed', 'Unable to validate email address: invalid format');
    }
    if ((body.password ?? '').length < 6) {
      throw new AuthError(422, 'weak_password', 'Password should be at least 6 characters.');
    }
    const [existing] = await sql`select 1 from auth.users where email = ${email}`;
    if (existing) throw new AuthError(422, 'user_already_exists', 'User already registered');

    const [user] = await sql<UserRow[]>`
      insert into auth.users (email, encrypted_password, raw_user_meta_data)
      values (${email}, crypt(${body.password!}, gen_salt('bf')), ${sql.json((body.data ?? {}) as never)})
      returning ${USER_FIELDS}
    `;
    return c.json(await issueSession(user));
  } catch (cause) {
    return fail(c, cause);
  }
});

auth.post('/token', async (c) => {
  try {
    requireKey(c);
    const grant = c.req.query('grant_type');
    const body = (await c.req.json()) as { email?: string; password?: string; refresh_token?: string };

    if (grant === 'password') {
      const [user] = await sql<UserRow[]>`
        select ${USER_FIELDS} from auth.users
        where email = ${body.email?.trim().toLowerCase() ?? ''}
          and encrypted_password = crypt(${body.password ?? ''}, encrypted_password)
          and (banned_until is null or banned_until < now())
      `;
      if (!user) throw new AuthError(400, 'invalid_credentials', 'Invalid login credentials');
      return c.json(await issueSession(user));
    }

    if (grant === 'refresh_token') {
      // Um token usado há poucos segundos ainda vale (várias abas renovando ao mesmo tempo).
      const [row] = await sql<{ id: number; user_id: string; session_id: string }[]>`
        update auth.refresh_tokens set revoked = true, updated_at = now()
        where token = ${body.refresh_token ?? ''}
          and (not revoked or updated_at > now() - interval '10 seconds')
        returning id, user_id, session_id
      `;
      if (!row) throw new AuthError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      const [user] = await sql<UserRow[]>`select ${USER_FIELDS} from auth.users where id = ${row.user_id}`;
      if (!user) throw new AuthError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      return c.json(await issueSession(user, row.session_id));
    }

    throw new AuthError(400, 'validation_failed', `Unsupported grant type: ${grant}`);
  } catch (cause) {
    return fail(c, cause);
  }
});

auth.get('/user', async (c) => {
  try {
    const claims = await claimsFrom(c.req.raw.headers);
    if (claims.role !== 'authenticated') throw new AuthError(401, 'no_authorization', 'This endpoint requires a valid Bearer token');
    // Depois de `npm run db:reset` a sessão salva no navegador deixa de existir: o app sai sozinho.
    const [session] = await sql`select 1 from auth.sessions where id = ${String(claims.session_id)}`;
    if (!session) throw new AuthError(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
    const [user] = await sql<UserRow[]>`select ${USER_FIELDS} from auth.users where id = ${claims.sub!}`;
    if (!user) throw new AuthError(403, 'user_not_found', 'User from sub claim in JWT does not exist');
    return c.json(toUser(user));
  } catch (cause) {
    return fail(c, cause);
  }
});

auth.post('/logout', async (c) => {
  try {
    const claims = await claimsFrom(c.req.raw.headers);
    if (claims.role === 'authenticated') {
      if (c.req.query('scope') === 'global') {
        await sql`delete from auth.sessions where user_id = ${claims.sub!}`;
      } else {
        await sql`delete from auth.sessions where id = ${String(claims.session_id)}`;
      }
    }
    return c.body(null, 204);
  } catch (cause) {
    return fail(c, cause);
  }
});

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

// Login social: precisa do Supabase de verdade (e de internet).
auth.get('/authorize', (c) => {
  const back = c.req.query('redirect_to') ?? '/';
  const safeBack = escapeHtml(/^https?:\/\//.test(back) ? back : '/');
  const provider = escapeHtml(c.req.query('provider') ?? 'provedor externo');
  return c.html(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Login social indisponível</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 28rem; margin: 4rem auto; padding: 0 1rem; line-height: 1.5">
<h1 style="font-size: 1.4rem">Login com ${provider} indisponível aqui</h1>
<p>O ambiente local (local-supabase) só tem login com e-mail e senha.
O login social funciona quando o app usa o projeto do Supabase de verdade.</p>
<p><a href="${safeBack}">Voltar para o app</a></p>
</body></html>`);
});

auth.get('/settings', (c) =>
  c.json({ external: { email: true, google: false }, disable_signup: false, mailer_autoconfirm: true }),
);
