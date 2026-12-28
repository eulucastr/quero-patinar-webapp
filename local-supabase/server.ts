// local-supabase: servidor de desenvolvimento que responde como o Supabase (Auth, PostgREST e Storage)
// para o que o supabase-js usa, em cima do Postgres local (scripts/db.sh).
// Cada requisição roda com o papel e o JWT de quem chamou, então as migrations decidem o acesso.
// Nunca vai para produção: lá o app fala com o Supabase de verdade.
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { auth } from './auth.ts';
import { PORT } from './config.ts';
import { sql } from './db.ts';
import { rest } from './rest.ts';
import { storage } from './storage.ts';

const app = new Hono();

app.use(
  cors({
    origin: (origin) => origin,
    allowHeaders: [
      'apikey', 'authorization', 'content-type', 'prefer', 'accept', 'accept-profile', 'content-profile',
      'range', 'x-client-info', 'x-supabase-api-version', 'x-upsert', 'cache-control', 'x-metadata',
    ],
    allowMethods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    exposeHeaders: ['content-range', 'x-supabase-api-version'],
    credentials: true,
  }),
);

app.use(async (c, next) => {
  const started = performance.now();
  await next();
  const path = new URL(c.req.url).pathname;
  console.log(`${c.req.method} ${path} ${c.res.status} ${Math.round(performance.now() - started)}ms`);
});

app.route('/auth/v1', auth);
app.route('/rest/v1', rest);
app.route('/storage/v1', storage);
app.get('/', (c) => c.text('local-supabase está rodando.'));

try {
  await sql`select 1`;
} catch {
  console.error('Não consegui conectar no banco local. Rode antes: npm run db:reset');
  process.exit(1);
}

serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`local-supabase em http://localhost:${PORT}`);
});
