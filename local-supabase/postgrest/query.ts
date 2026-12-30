import {
  parseList,
  RequestError,
  type Condition,
  type Operator,
  type Order,
  type SelectItem,
} from './parse.ts';
import type { Column, ForeignKey, FunctionInfo, Schema } from './schema.ts';

// Monta o SQL de cada requisição. Valores vão sempre como parâmetros ($1, $2...);
// nomes de tabelas e colunas só entram depois de conferidos no catálogo.

const OPERATOR_SQL = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' } as const;
const ARRAY_OPERATOR_SQL = { cs: '@>', cd: '<@', ov: '&&' } as const;

function isComparison(operator: Operator): operator is keyof typeof OPERATOR_SQL {
  return operator in OPERATOR_SQL;
}

function quote(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

/** Literal de array do Postgres: {"a","b"}. */
function arrayLiteral(values: string[]) {
  return `{${values.map((value) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')}}`;
}

export class QueryBuilder {
  params: unknown[] = [];
  private aliasCount = 0;

  constructor(private schema: Schema) {}

  param(value: unknown) {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  private nextAlias() {
    this.aliasCount += 1;
    return `t${this.aliasCount}`;
  }

  columns(table: string): Column[] {
    const columns = this.schema.tables.get(table);
    if (!columns) {
      throw new RequestError(
        404,
        'PGRST205',
        `Could not find the table 'public.${table}' in the schema cache`,
      );
    }
    return columns;
  }

  private column(table: string, name: string): Column {
    const column = this.columns(table).find((item) => item.name === name);
    if (!column) throw new RequestError(400, '42703', `column ${table}.${name} does not exist`);
    return column;
  }

  // ---------- where ----------

  where(table: string, alias: string, conditions: Condition[]): string {
    return conditions.length === 0
      ? 'true'
      : conditions.map((condition) => this.condition(table, alias, condition)).join(' and ');
  }

  private condition(table: string, alias: string, condition: Condition): string {
    if (condition.type === 'logic') {
      const joined = condition.conditions
        .map((item) => this.condition(table, alias, item))
        .join(` ${condition.operator} `);
      const expression = `(${joined || 'true'})`;
      return condition.negate ? `not ${expression}` : expression;
    }

    const { type } = this.column(table, condition.column);
    const target = `${alias}.${quote(condition.column)}`;
    const { operator, value } = condition;
    let expression: string;

    if (isComparison(operator)) {
      expression = `${target} ${OPERATOR_SQL[operator]} ${this.param(value)}::${type}`;
    } else if (operator === 'like' || operator === 'ilike') {
      expression = `${target}::text ${operator} ${this.param(value.replace(/\*/g, '%'))}`;
    } else if (operator === 'is') {
      const normalized = value.toLowerCase();
      if (!['null', 'true', 'false', 'unknown'].includes(normalized)) {
        throw new RequestError(400, 'PGRST100', `"failed to parse filter" is.${value}`);
      }
      expression = `${target} is ${normalized}`;
    } else if (operator === 'in') {
      expression = `${target} = any(${this.param(arrayLiteral(parseList(value)))}::${type}[])`;
    } else {
      const sqlOperator = ARRAY_OPERATOR_SQL[operator];
      expression = `${target} ${sqlOperator} ${this.param(value)}::${type}`;
    }
    return condition.negate ? `not (${expression})` : expression;
  }

  orderBy(table: string, alias: string, orders: Order[]): string {
    if (orders.length === 0) return '';
    const parts = orders.map(({ column, descending, nulls }) => {
      this.column(table, column);
      return `${alias}.${quote(column)} ${descending ? 'desc' : 'asc'}${nulls ? ` nulls ${nulls}` : ''}`;
    });
    return ` order by ${parts.join(', ')}`;
  }

  // ---------- select (com embeds) ----------

  /** Expressão json com os campos pedidos de uma linha de `table` (apelido `alias`). */
  object(table: string, alias: string, items: SelectItem[], innerJoins: string[] = []): string {
    const pairs: [string, string][] = [];

    for (const item of items) {
      if (item.type === 'star') {
        for (const column of this.columns(table)) {
          pairs.push([column.name, `${alias}.${quote(column.name)}`]);
        }
      } else if (item.type === 'column') {
        this.column(table, item.name);
        const expression = `${alias}.${quote(item.name)}`;
        pairs.push([item.alias ?? item.name, item.cast ? `${expression}::${item.cast}` : expression]);
      } else if (item.type === 'count') {
        throw new RequestError(400, 'PGRST100', 'Top-level count() is not supported by local-supabase');
      } else {
        const { expression, exists } = this.embed(table, alias, item);
        pairs.push([item.alias ?? item.relation, expression]);
        if (item.inner) innerJoins.push(exists);
      }
    }

    // json_build_object aceita até 100 argumentos: divide em partes se precisar.
    const chunks: string[] = [];
    for (let i = 0; i < pairs.length; i += 40) {
      const args = pairs
        .slice(i, i + 40)
        .map(([key, expression]) => `${this.param(key)}::text, ${expression}`)
        .join(', ');
      chunks.push(`json_build_object(${args})`);
    }
    if (chunks.length === 0) return `'{}'::json`;
    return chunks.length === 1 ? chunks[0] : `(${chunks.map((chunk) => `${chunk}::jsonb`).join(' || ')})::json`;
  }

  private relationship(from: string, to: string, hint?: string) {
    this.columns(to);
    const candidates: { fk: ForeignKey; manyToOne: boolean }[] = [];
    for (const fk of this.schema.foreignKeys) {
      if (fk.table === from && fk.refTable === to) candidates.push({ fk, manyToOne: true });
      else if (fk.table === to && fk.refTable === from) candidates.push({ fk, manyToOne: false });
    }
    const matches = hint
      ? candidates.filter(({ fk }) => fk.name === hint || fk.columns.includes(hint))
      : candidates;
    if (matches.length === 0) {
      throw new RequestError(
        400,
        'PGRST200',
        `Could not find a relationship between '${from}' and '${to}' in the schema cache`,
      );
    }
    if (matches.length > 1) {
      throw new RequestError(
        300,
        'PGRST201',
        `Could not embed because more than one relationship was found for '${from}' and '${to}'`,
        matches.map(({ fk }) => fk.name).join(', '),
        `Try changing '${to}' to one of the relationship names above, like '${to}!${matches[0].fk.name}'`,
      );
    }
    return matches[0];
  }

  private embed(table: string, alias: string, item: Extract<SelectItem, { type: 'embed' }>) {
    const { fk, manyToOne } = this.relationship(table, item.relation, item.hint);
    const child = this.nextAlias();
    const join = fk.columns
      .map((column, i) =>
        manyToOne
          ? `${child}.${quote(fk.refColumns[i])} = ${alias}.${quote(column)}`
          : `${child}.${quote(column)} = ${alias}.${quote(fk.refColumns[i])}`,
      )
      .join(' and ');
    const from = `public.${quote(item.relation)} ${child}`;
    const exists = `exists (select 1 from ${from} where ${join})`;

    if (manyToOne) {
      const object = this.object(item.relation, child, item.items);
      return { expression: `(select ${object} from ${from} where ${join} limit 1)`, exists };
    }

    // group_members(count): [{ "count": n }], como o PostgREST.
    if (item.items.length === 1 && item.items[0].type === 'count') {
      const key = this.param(item.items[0].alias ?? 'count');
      return {
        expression: `(select json_build_array(json_build_object(${key}::text, count(*))) from ${from} where ${join})`,
        exists,
      };
    }
    if (item.items.some((child) => child.type === 'count')) {
      throw new RequestError(400, 'PGRST100', 'Mixing count with columns is not supported by local-supabase');
    }
    const object = this.object(item.relation, child, item.items);
    return {
      expression: `(select coalesce(json_agg(${object}), '[]'::json) from ${from} where ${join})`,
      exists,
    };
  }

  // ---------- consultas completas ----------

  read(options: {
    table: string;
    items: SelectItem[];
    conditions: Condition[];
    orders: Order[];
    limit?: number;
    offset?: number;
  }) {
    const { table, items, conditions, orders, limit, offset } = options;
    const innerJoins: string[] = [];
    const object = this.object(table, 't', items, innerJoins);
    const where = [this.where(table, 't', conditions), ...innerJoins].join(' and ');
    const paging =
      (limit !== undefined ? ` limit ${limit}` : '') + (offset !== undefined ? ` offset ${offset}` : '');
    const base = `select ${object} as r from public.${quote(table)} t where ${where}`;
    const order = this.orderBy(table, 't', orders);
    // As duas consultas usam os mesmos parâmetros ($1, $2...), então partem da mesma base.
    return {
      rows: `${base}${order}${paging}`,
      count: `select count(*)::int as count from (${base}) s`,
    };
  }

  insert(table: string, rows: Record<string, unknown>[], columns: string[], returning: SelectItem[] | null) {
    for (const column of columns) this.column(table, column);
    if (columns.length === 0) throw new RequestError(400, 'PGRST102', 'Empty or invalid json');
    const list = columns.map(quote).join(', ');
    const insert = `insert into public.${quote(table)} (${list}) select ${list} from json_populate_recordset(null::public.${quote(table)}, ${this.param(JSON.stringify(rows))}::text::json)`;
    return this.withReturning(table, insert, returning);
  }

  update(table: string, values: Record<string, unknown>, conditions: Condition[], returning: SelectItem[] | null) {
    const columns = Object.keys(values);
    for (const column of columns) this.column(table, column);
    if (columns.length === 0) throw new RequestError(400, 'PGRST102', 'Empty or invalid json');
    const set = columns.map((column) => `${quote(column)} = r.${quote(column)}`).join(', ');
    const update = `update public.${quote(table)} u set ${set} from json_populate_record(null::public.${quote(table)}, ${this.param(JSON.stringify(values))}::text::json) r where ${this.where(table, 'u', conditions)}`;
    return this.withReturning(table, update, returning, 'u.*');
  }

  delete(table: string, conditions: Condition[], returning: SelectItem[] | null) {
    const remove = `delete from public.${quote(table)} u where ${this.where(table, 'u', conditions)}`;
    return this.withReturning(table, remove, returning, 'u.*');
  }

  private withReturning(table: string, statement: string, returning: SelectItem[] | null, all = '*') {
    if (!returning) return statement;
    return `with t as (${statement} returning ${all}) select ${this.object(table, 't', returning)} as r from t`;
  }

  // ---------- rpc ----------

  rpc(overloads: FunctionInfo[], body: Record<string, unknown>) {
    const keys = Object.keys(body);
    const fn = overloads.find((candidate) => keys.every((key) => candidate.args.some((arg) => arg.name === key)));
    if (!fn) {
      throw new RequestError(
        404,
        'PGRST202',
        `Could not find the function public.${overloads[0].name}(${keys.join(', ')}) in the schema cache`,
      );
    }

    // ::text antes de ::json: senão o driver codifica o texto em JSON de novo.
    // Sem argumentos, nenhum parâmetro é enviado (o Postgres recusa parâmetro sem uso).
    const json = keys.length > 0 ? `${this.param(JSON.stringify(body))}::text::json` : '';
    const args = fn.args
      .filter((arg) => keys.includes(arg.name))
      .map(({ name, type }) => {
        const key = `'${name}'`; // nome vem do catálogo
        let value: string;
        if (type.endsWith('[]')) {
          value = `case when json_typeof(${json}->${key}) = 'array' then coalesce((select array_agg(x) from json_array_elements_text(${json}->${key}) x), '{}')::${type} end`;
        } else if (type === 'json' || type === 'jsonb') {
          value = `(${json}->${key})::${type}`;
        } else {
          value = `(${json}->>${key})::${type}`;
        }
        return `${quote(name)} => ${value}`;
      })
      .join(', ');

    const call = `public.${quote(fn.name)}(${args})`;
    // Linhas de verdade (com os nomes das colunas) vêm do "select * from": "from f() r" direto, numa tabela de
    // uma coluna só, faria de r o valor solto, e não {"coluna": valor}.
    const rows = `(select * from ${call}) r`;
    if (fn.returnsSet) {
      if (fn.returnsComposite) return { fn, query: `select coalesce(json_agg(r), '[]'::json) as r from ${rows}` };
      return { fn, query: `select coalesce(json_agg(r), '[]'::json) as r from ${call} r` };
    }
    if (fn.returnType === 'void') return { fn, query: `select ${call}` };
    if (fn.returnsComposite) return { fn, query: `select to_json(r) as r from ${rows}` };
    return { fn, query: `select to_json(${call}) as r` };
  }
}
