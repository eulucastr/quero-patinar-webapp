import { Hono, type Context } from 'hono';

import { asRole, type Claims } from './db.ts';
import { AuthError, claimsFrom } from './jwt.ts';
import {
  parseFilterValue,
  parseLogic,
  parseOrder,
  parseSelect,
  RequestError,
  RESERVED_PARAMS,
  type Condition,
} from './postgrest/parse.ts';
import { QueryBuilder } from './postgrest/query.ts';
import { getSchema } from './postgrest/schema.ts';

// Imitação do PostgREST em /rest/v1 para o que o supabase-js usa.

type Row = { r: unknown };

function conditionsFrom(params: URLSearchParams): Condition[] {
  const conditions: Condition[] = [];
  for (const [key, value] of params) {
    if (RESERVED_PARAMS.has(key)) continue;
    const logic = /^(not\.)?(and|or)$/.exec(key);
    conditions.push(logic ? parseLogic(logic[2] as 'and' | 'or', !!logic[1], value) : parseFilterValue(key, value));
  }
  return conditions;
}

function preferences(c: Context) {
  const prefer = c.req.header('prefer') ?? '';
  return {
    representation: /return=representation/.test(prefer),
    count: /count=(exact|planned|estimated)/.test(prefer),
  };
}

function wantsObject(c: Context) {
  return (c.req.header('accept') ?? '').includes('application/vnd.pgrst.object+json');
}

function integer(value: string | null) {
  if (value === null) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) throw new RequestError(400, 'PGRST100', `"invalid integer" ${value}`);
  return number;
}

function singleRow(rows: unknown[]) {
  if (rows.length !== 1) {
    throw new RequestError(
      406,
      'PGRST116',
      'Cannot coerce the result to a single JSON object',
      `The result contains ${rows.length} rows`,
    );
  }
  return rows[0];
}

/** Mesmo formato de erro do PostgREST: { code, message, details, hint }. */
export function errorResponse(c: Context, cause: unknown, role: Claims['role'] = 'anon') {
  if (cause instanceof RequestError) {
    return c.json(
      { code: cause.code, message: cause.message, details: cause.details, hint: cause.hint },
      cause.status as 400,
    );
  }
  if (cause instanceof AuthError) {
    return c.json({ code: cause.code, message: cause.message, details: null, hint: null }, cause.status as 401);
  }
  const error = cause as { code?: string; message?: string; detail?: string; hint?: string };
  if (typeof error.code === 'string' && /^[0-9A-Z]{5}$/.test(error.code)) {
    const code = error.code;
    let status = 400;
    if (code === '42501') status = role === 'anon' ? 401 : 403;
    else if (code === '23503' || code === '23505') status = 409;
    else if (code === '42P01' || code === '42883') status = 404;
    else if (/^(08|53|57|58|XX)/.test(code)) status = 500;
    return c.json(
      { code, message: error.message ?? '', details: error.detail ?? null, hint: error.hint ?? null },
      status as 400,
    );
  }
  console.error('[rest]', cause);
  return c.json({ code: 'PGRST000', message: 'Internal error', details: String(cause), hint: null }, 500);
}

export const rest = new Hono();

rest.on(['GET', 'HEAD'], '/:table', async (c) => {
  let claims: Claims | undefined;
  try {
    claims = await claimsFrom(c.req.raw.headers);
    const params = new URL(c.req.url).searchParams;
    const builder = new QueryBuilder(await getSchema());
    const offset = integer(params.get('offset')) ?? 0;
    const query = builder.read({
      table: c.req.param('table'),
      items: parseSelect(params.get('select') ?? undefined),
      conditions: conditionsFrom(params),
      orders: parseOrder(params.get('order') ?? undefined),
      limit: integer(params.get('limit')),
      offset: params.has('offset') ? offset : undefined,
    });
    const { count: withCount } = preferences(c);
    const head = c.req.method === 'HEAD';

    const { rows, count } = await asRole(claims, async (tx) => ({
      rows: head ? [] : (await tx.unsafe<Row[]>(query.rows, builder.params as never[])).map((row) => row.r),
      count: withCount
        ? (await tx.unsafe<{ count: number }[]>(query.count, builder.params as never[]))[0].count
        : undefined,
    }));

    const range = rows.length > 0 ? `${offset}-${offset + rows.length - 1}` : '*';
    c.header('Content-Range', `${range}/${count ?? '*'}`);
    if (head) return c.body(null, 200);
    return c.json(wantsObject(c) ? singleRow(rows) : rows);
  } catch (cause) {
    return errorResponse(c, cause, claims?.role);
  }
});

rest.post('/rpc/:fn', async (c) => {
  let claims: Claims | undefined;
  try {
    claims = await claimsFrom(c.req.raw.headers);
    const schema = await getSchema();
    const name = c.req.param('fn');
    const overloads = schema.functions.get(name);
    if (!overloads) {
      throw new RequestError(404, 'PGRST202', `Could not find the function public.${name} in the schema cache`);
    }
    const text = await c.req.text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    const builder = new QueryBuilder(schema);
    const { fn, query } = builder.rpc(overloads, body);
    const rows = await asRole(claims, (tx) => tx.unsafe<Row[]>(query, builder.params as never[]));
    if (fn.returnType === 'void') return c.body(null, 204);
    const result = rows[0]?.r ?? null;
    return c.json(wantsObject(c) && Array.isArray(result) ? singleRow(result) : result);
  } catch (cause) {
    return errorResponse(c, cause, claims?.role);
  }
});

rest.on(['POST', 'PATCH', 'DELETE'], '/:table', async (c) => {
  let claims: Claims | undefined;
  try {
    claims = await claimsFrom(c.req.raw.headers);
    const params = new URL(c.req.url).searchParams;
    const table = c.req.param('table');
    const builder = new QueryBuilder(await getSchema());
    const { representation } = preferences(c);
    const returning = representation ? parseSelect(params.get('select') ?? undefined) : null;
    const single = wantsObject(c);

    let query: string;
    if (c.req.method === 'POST') {
      if (c.req.header('prefer')?.includes('resolution=')) {
        throw new RequestError(400, 'PGRST100', 'Upsert is not supported by local-supabase');
      }
      const body = (await c.req.json()) as Record<string, unknown> | Record<string, unknown>[];
      const rows = Array.isArray(body) ? body : [body];
      const columns = params.get('columns')
        ? params.get('columns')!.split(',').map((column) => column.replace(/"/g, '').trim())
        : [...new Set(rows.flatMap((row) => Object.keys(row)))];
      query = builder.insert(table, rows, columns, returning);
    } else if (c.req.method === 'PATCH') {
      query = builder.update(table, (await c.req.json()) as Record<string, unknown>, conditionsFrom(params), returning);
    } else {
      query = builder.delete(table, conditionsFrom(params), returning);
    }

    const rows = await asRole(claims, async (tx) => {
      const result = (await tx.unsafe<Row[]>(query, builder.params as never[])).map((row) => row.r);
      // Com .single(), mais (ou menos) de uma linha desfaz tudo, como no PostgREST.
      if (returning && single) singleRow(result);
      return result;
    });

    const status = c.req.method === 'POST' ? 201 : 200;
    if (!returning) return c.body(null, c.req.method === 'POST' ? 201 : 204);
    return c.json(single ? rows[0] : rows, status);
  } catch (cause) {
    return errorResponse(c, cause, claims?.role);
  }
});
