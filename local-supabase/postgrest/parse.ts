// Leitura dos parâmetros de consulta no formato do PostgREST (o que o supabase-js envia).
// Cobre o que o app usa e o mais comum; o resto responde com um erro claro em vez de adivinhar.

export class RequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: string | null = null,
    public hint: string | null = null,
  ) {
    super(message);
  }
}

/** Divide por vírgulas que não estão dentro de parênteses, chaves ou aspas. */
export function splitTopLevel(text: string, separator = ','): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\\' && quoted) {
      current += char + (text[i + 1] ?? '');
      i++;
      continue;
    }
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '(' || char === '{')) depth++;
    else if (!quoted && (char === ')' || char === '}')) depth--;
    if (char === separator && depth === 0 && !quoted) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  if (depth !== 0 || quoted) throw new RequestError(400, 'PGRST100', `"failed to parse" ${text}`);
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

// ---------- select ----------

export type SelectItem =
  | { type: 'star' }
  | { type: 'column'; name: string; alias?: string; cast?: string }
  | { type: 'count'; alias?: string }
  | { type: 'embed'; relation: string; alias?: string; hint?: string; inner: boolean; items: SelectItem[] };

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function identifier(name: string, context: string) {
  if (!IDENTIFIER.test(name)) {
    throw new RequestError(400, 'PGRST100', `"failed to parse select parameter (${context})"`);
  }
  return name;
}

export function parseSelect(text: string | undefined): SelectItem[] {
  if (!text || text.trim() === '') return [{ type: 'star' }];
  return splitTopLevel(stripSpaces(text)).map(parseSelectItem);
}

/** Tira os espaços fora de aspas, como o supabase-js já faz. */
function stripSpaces(text: string) {
  let quoted = false;
  let result = '';
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (quoted || !/\s/.test(char)) result += char;
  }
  return result;
}

function parseSelectItem(raw: string): SelectItem {
  if (raw === '*') return { type: 'star' };

  const open = raw.indexOf('(');
  if (open !== -1) {
    if (!raw.endsWith(')')) throw new RequestError(400, 'PGRST100', `"failed to parse select" ${raw}`);
    const head = raw.slice(0, open);
    const inner = raw.slice(open + 1, -1);
    const [aliasPart, relationPart] = head.includes(':') ? head.split(':') : [undefined, head];
    // count() no topo é agregação; dentro de um embed, "count" sozinho também.
    if (relationPart === 'count' && inner === '') {
      return { type: 'count', alias: aliasPart && identifier(aliasPart, raw) };
    }
    const [relation, ...hints] = relationPart.split('!');
    const innerJoin = hints.includes('inner');
    const hint = hints.find((item) => item !== 'inner' && item !== 'left');
    return {
      type: 'embed',
      relation: identifier(relation, raw),
      alias: aliasPart ? identifier(aliasPart, raw) : undefined,
      hint: hint ? identifier(hint, raw) : undefined,
      inner: innerJoin,
      items: parseSelect(inner),
    };
  }

  let rest = raw;
  let alias: string | undefined;
  const colon = rest.indexOf(':');
  if (colon !== -1 && rest[colon + 1] !== ':') {
    alias = identifier(rest.slice(0, colon), raw);
    rest = rest.slice(colon + 1);
  }
  let cast: string | undefined;
  const castAt = rest.indexOf('::');
  if (castAt !== -1) {
    cast = rest.slice(castAt + 2);
    if (!/^[a-z0-9_ ]+(\[\])?$/i.test(cast)) throw new RequestError(400, 'PGRST100', `"invalid cast" ${raw}`);
    rest = rest.slice(0, castAt);
  }
  if (rest.includes('->')) {
    throw new RequestError(400, 'PGRST100', 'JSON paths in select are not supported by local-supabase');
  }
  if (rest === 'count' && !cast) return { type: 'count', alias };
  return { type: 'column', name: identifier(rest, raw), alias, cast };
}

// ---------- filtros ----------

export type Operator =
  | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'like' | 'ilike' | 'is' | 'in' | 'cs' | 'cd' | 'ov';

const OPERATORS = new Set<Operator>(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'cs', 'cd', 'ov']);

export type Condition =
  | { type: 'filter'; column: string; negate: boolean; operator: Operator; value: string }
  | { type: 'logic'; operator: 'and' | 'or'; negate: boolean; conditions: Condition[] };

function unquote(value: string) {
  return value.startsWith('"') && value.endsWith('"') && value.length >= 2
    ? value.slice(1, -1).replace(/\\(.)/g, '$1')
    : value;
}

/** `op.valor` ou `not.op.valor`, o lado direito de `coluna=...`. */
export function parseFilterValue(column: string, text: string): Condition {
  let rest = text;
  let negate = false;
  if (rest.startsWith('not.')) {
    negate = true;
    rest = rest.slice(4);
  }
  const dot = rest.indexOf('.');
  const operator = (dot === -1 ? rest : rest.slice(0, dot)) as Operator;
  if (!OPERATORS.has(operator)) {
    throw new RequestError(400, 'PGRST100', `"unknown or unsupported operator" ${operator}`);
  }
  if (column.includes('.')) {
    throw new RequestError(400, 'PGRST100', 'Filters on embedded resources are not supported by local-supabase');
  }
  return { type: 'filter', column: identifier(column, text), negate, operator, value: rest.slice(dot + 1) };
}

/** `(a.eq.1,and(b.gt.2,c.is.null))`, o valor de `or=` / `and=`. */
export function parseLogic(operator: 'and' | 'or', negate: boolean, text: string): Condition {
  if (!text.startsWith('(') || !text.endsWith(')')) {
    throw new RequestError(400, 'PGRST100', `"failed to parse logic tree" ${text}`);
  }
  const conditions = splitTopLevel(text.slice(1, -1)).map((part) => {
    const logic = /^(not\.)?(and|or)(\(.*\))$/.exec(part);
    if (logic) return parseLogic(logic[2] as 'and' | 'or', !!logic[1], logic[3]);
    const dot = part.indexOf('.');
    if (dot === -1) throw new RequestError(400, 'PGRST100', `"failed to parse logic tree" ${part}`);
    const condition = parseFilterValue(part.slice(0, dot), part.slice(dot + 1));
    // Dentro de or/and o valor pode vir entre aspas.
    if (condition.type === 'filter' && condition.operator !== 'in') condition.value = unquote(condition.value);
    return condition;
  });
  return { type: 'logic', operator, negate, conditions };
}

/** Lista de `in.(a,b,"c,d")`. */
export function parseList(value: string): string[] {
  if (!value.startsWith('(') || !value.endsWith(')')) {
    throw new RequestError(400, 'PGRST100', `"failed to parse in list" ${value}`);
  }
  return splitTopLevel(value.slice(1, -1)).map(unquote);
}

// ---------- order ----------

export type Order = { column: string; descending: boolean; nulls?: 'first' | 'last' };

export function parseOrder(text: string | undefined): Order[] {
  if (!text) return [];
  return splitTopLevel(text).map((part) => {
    const [column, ...modifiers] = part.split('.');
    if (column.includes('(')) {
      throw new RequestError(400, 'PGRST100', 'Ordering by embedded resources is not supported by local-supabase');
    }
    const order: Order = { column: identifier(column, part), descending: false };
    for (const modifier of modifiers) {
      if (modifier === 'desc') order.descending = true;
      else if (modifier === 'asc') order.descending = false;
      else if (modifier === 'nullsfirst') order.nulls = 'first';
      else if (modifier === 'nullslast') order.nulls = 'last';
      else throw new RequestError(400, 'PGRST100', `"failed to parse order" ${part}`);
    }
    return order;
  });
}

/** Parâmetros que não são filtros. */
export const RESERVED_PARAMS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict']);
