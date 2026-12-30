import { describe, expect, it } from 'vitest';

import { parseFilterValue, parseLogic, parseSelect, RequestError } from './parse.ts';
import { QueryBuilder } from './query.ts';
import type { Schema } from './schema.ts';

// Esquema de mentira, com as mesmas formas do banco do app.
const schema: Schema = {
  tables: new Map([
    ['groups', [{ name: 'id', type: 'uuid' }, { name: 'name', type: 'text' }, { name: 'created_by', type: 'uuid' }, { name: 'latitude', type: 'double precision' }]],
    ['group_members', [{ name: 'group_id', type: 'uuid' }, { name: 'user_id', type: 'uuid' }]],
    ['profiles', [{ name: 'id', type: 'uuid' }, { name: 'username', type: 'text' }]],
    ['spots', [{ name: 'id', type: 'uuid' }, { name: 'modalities', type: 'text[]' }]],
  ]),
  foreignKeys: [
    { name: 'groups_created_by_fkey', table: 'groups', columns: ['created_by'], refTable: 'profiles', refColumns: ['id'] },
    { name: 'group_members_group_id_fkey', table: 'group_members', columns: ['group_id'], refTable: 'groups', refColumns: ['id'] },
    { name: 'group_members_user_id_fkey', table: 'group_members', columns: ['user_id'], refTable: 'profiles', refColumns: ['id'] },
    { name: 'groups_reviewer_fkey', table: 'groups', columns: ['latitude'], refTable: 'spots', refColumns: ['id'] },
    { name: 'groups_other_spot_fkey', table: 'groups', columns: ['name'], refTable: 'spots', refColumns: ['id'] },
  ],
  functions: new Map([
    ['is_admin', [{ name: 'is_admin', returnsSet: false, returnType: 'boolean', returnsComposite: false, args: [] }]],
    ['details', [{ name: 'details', returnsSet: true, returnType: 'text', returnsComposite: true, args: [{ name: 'p_id', type: 'uuid' }] }]],
    [
      'save',
      [{ name: 'save', returnsSet: false, returnType: 'void', returnsComposite: false, args: [{ name: 'p_tags', type: 'text[]' }, { name: 'p_name', type: 'text' }] }],
    ],
  ]),
};

function error(fn: () => unknown): RequestError {
  try {
    fn();
  } catch (cause) {
    if (cause instanceof RequestError) return cause;
    throw cause;
  }
  throw new Error('esperava um erro');
}

describe('QueryBuilder', () => {
  it('valores viram parâmetros, nunca texto no SQL', () => {
    const builder = new QueryBuilder(schema);
    const evil = "x'; drop table groups; --";
    const { rows } = builder.read({
      table: 'groups',
      items: parseSelect('id'),
      conditions: [parseFilterValue('name', `eq.${evil}`)],
      orders: [],
    });
    expect(rows).not.toContain('drop table');
    expect(builder.params).toContain(evil);
    expect(rows).toMatch(/t\."name" = \$\d+::text/);
  });

  it('lista do in vira array tipado com aspas escapadas', () => {
    const builder = new QueryBuilder(schema);
    // Valor com vírgula vem entre aspas; aspas dentro dele, escapadas com barra (como no PostgREST).
    builder.read({ table: 'groups', items: parseSelect('id'), conditions: [parseFilterValue('name', 'in.(a,"b,c","d\\"e")')], orders: [] });
    expect(builder.params.at(-1)).toBe('{"a","b,c","d\\"e"}');
  });

  it('embed com count conta os participantes e or/and viram parênteses', () => {
    const builder = new QueryBuilder(schema);
    const { rows, count } = builder.read({
      table: 'groups',
      items: parseSelect('id, group_members(count)'),
      conditions: [parseLogic('or', false, '(latitude.is.null,and(name.eq.a,name.neq.b))')],
      orders: [],
      limit: 5,
    });
    expect(rows).toContain('count(*)');
    expect(rows).toMatch(/\(t\."latitude" is null or \(t\."name" = \$\d+::text and t\."name" <> \$\d+::text\)\)/);
    expect(rows).toMatch(/limit 5$/);
    expect(count).not.toContain('limit');
  });

  it('a dica !fkey escolhe a relação certa', () => {
    const builder = new QueryBuilder(schema);
    const { rows } = builder.read({ table: 'groups', items: parseSelect('author:profiles!groups_created_by_fkey(username)'), conditions: [], orders: [] });
    expect(rows).toMatch(/from public\."profiles" t1 where t1\."id" = t\."created_by"/);
  });

  it('relação ambígua pede dica (PGRST201) e relação inexistente dá PGRST200', () => {
    const ambiguous = error(() =>
      new QueryBuilder(schema).read({ table: 'groups', items: parseSelect('spots(id)'), conditions: [], orders: [] }),
    );
    expect(ambiguous).toMatchObject({ status: 300, code: 'PGRST201' });
    const missing = error(() =>
      new QueryBuilder(schema).read({ table: 'spots', items: parseSelect('profiles(id)'), conditions: [], orders: [] }),
    );
    expect(missing).toMatchObject({ status: 400, code: 'PGRST200' });
  });

  it('coluna e tabela desconhecidas dão os erros do PostgREST', () => {
    expect(error(() => new QueryBuilder(schema).read({ table: 'groups', items: parseSelect('senha'), conditions: [], orders: [] }))).toMatchObject({ code: '42703' });
    expect(error(() => new QueryBuilder(schema).read({ table: 'nada', items: parseSelect('*'), conditions: [], orders: [] }))).toMatchObject({ status: 404, code: 'PGRST205' });
  });

  it('insert e update só aceitam colunas que existem', () => {
    expect(error(() => new QueryBuilder(schema).insert('groups', [{ name: 'a', hack: 1 }], ['name', 'hack'], null))).toMatchObject({ code: '42703' });
    expect(error(() => new QueryBuilder(schema).update('groups', {}, [], null))).toMatchObject({ code: 'PGRST102' });
  });

  it('rpc de tabela (mesmo de uma coluna só) devolve objetos com os nomes das colunas', () => {
    const { query } = new QueryBuilder(schema).rpc(schema.functions.get('details')!, { p_id: 'x' });
    expect(query).toContain('from (select * from public."details"(');
  });

  it('rpc: sem argumentos não manda parâmetro; arrays viram arrays do Postgres', () => {
    const empty = new QueryBuilder(schema);
    expect(empty.rpc(schema.functions.get('is_admin')!, {}).query).toBe('select to_json(public."is_admin"()) as r');
    expect(empty.params).toHaveLength(0);

    const builder = new QueryBuilder(schema);
    const { query } = builder.rpc(schema.functions.get('save')!, { p_tags: ['a'], p_name: 'x' });
    expect(query).toContain("json_array_elements_text");
    expect(query).toContain('"p_name" => ');
    expect(builder.params).toEqual([JSON.stringify({ p_tags: ['a'], p_name: 'x' })]);
    expect(error(() => new QueryBuilder(schema).rpc(schema.functions.get('save')!, { p_other: 1 }))).toMatchObject({ code: 'PGRST202' });
  });
});
