import { sql } from '../db.ts';

// O que o PostgREST descobre sozinho lendo o catálogo do Postgres: tabelas, colunas,
// chaves estrangeiras (para os embeds) e funções (para /rpc). Só o schema public é exposto.

export type Column = { name: string; type: string };
export type ForeignKey = {
  name: string;
  table: string;
  columns: string[];
  refTable: string;
  refColumns: string[];
};
export type FunctionInfo = {
  name: string;
  returnsSet: boolean;
  returnType: string;
  returnsComposite: boolean;
  args: { name: string; type: string }[];
};

export type Schema = {
  tables: Map<string, Column[]>;
  foreignKeys: ForeignKey[];
  functions: Map<string, FunctionInfo[]>;
};

async function load(): Promise<Schema> {
  const columns = await sql<{ table: string; name: string; type: string }[]>`
    select c.relname as table, a.attname as name, format_type(a.atttypid, a.atttypmod) as type
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
      and a.attnum > 0 and not a.attisdropped
    order by c.relname, a.attnum
  `;
  const foreignKeys = await sql<ForeignKey[]>`
    select con.conname as name, cl.relname as table, fcl.relname as "refTable",
      array(
        select a.attname from unnest(con.conkey) with ordinality k(num, i)
        join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.num order by k.i
      ) as columns,
      array(
        select a.attname from unnest(con.confkey) with ordinality k(num, i)
        join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.num order by k.i
      ) as "refColumns"
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_class fcl on fcl.oid = con.confrelid
    join pg_namespace fn on fn.oid = fcl.relnamespace
    where con.contype = 'f' and n.nspname = 'public' and fn.nspname = 'public'
  `;
  const functions = await sql<
    {
      name: string;
      returnsSet: boolean;
      returnType: string;
      returnsComposite: boolean;
      argNames: string[] | null;
      argModes: string[] | null;
      argTypes: string[];
    }[]
  >`
    select p.proname as name, p.proretset as "returnsSet",
      format_type(p.prorettype, null) as "returnType",
      -- "returns table (...)" com uma coluna só aparece como o tipo dela (text), não como record: o sinal são os
      -- argumentos de modo 't'. O PostgREST devolve objetos nesses casos também ({"coluna": valor}).
      (t.typtype = 'c' or p.prorettype = 'record'::regtype or 't' = any(coalesce(p.proargmodes::text[], '{}')))
        as "returnsComposite",
      p.proargnames as "argNames", p.proargmodes::text[] as "argModes",
      array(
        select format_type(x, null)
        from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality u(x, i) order by u.i
      ) as "argTypes"
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_type t on t.oid = p.prorettype
    where n.nspname = 'public' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
  `;

  const tables = new Map<string, Column[]>();
  for (const { table, name, type } of columns) {
    tables.set(table, [...(tables.get(table) ?? []), { name, type }]);
  }

  const functionMap = new Map<string, FunctionInfo[]>();
  for (const fn of functions) {
    // Só os argumentos de entrada; os de saída (returns table) não entram na chamada.
    const args = fn.argTypes
      .map((type, i) => ({ name: fn.argNames?.[i] ?? '', type, mode: fn.argModes?.[i] ?? 'i' }))
      .filter((arg) => arg.mode === 'i' || arg.mode === 'b' || arg.mode === 'v')
      .map(({ name, type }) => ({ name, type }));
    const info: FunctionInfo = {
      name: fn.name,
      returnsSet: fn.returnsSet,
      returnType: fn.returnType,
      returnsComposite: fn.returnsComposite,
      args,
    };
    functionMap.set(fn.name, [...(functionMap.get(fn.name) ?? []), info]);
  }

  return { tables, foreignKeys, functions: functionMap };
}

// Relido a cada poucos segundos, para pegar migrations novas sem reiniciar o servidor.
const MAX_AGE_MS = 3000;
let cached: { schema: Promise<Schema>; at: number } | null = null;

export function getSchema(): Promise<Schema> {
  if (!cached || Date.now() - cached.at > MAX_AGE_MS) {
    const schema = load();
    cached = { schema, at: Date.now() };
    schema.catch(() => {
      cached = null;
    });
  }
  return cached.schema;
}
