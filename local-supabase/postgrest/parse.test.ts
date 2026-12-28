import { describe, expect, it } from 'vitest';

import { parseFilterValue, parseLogic, parseOrder, parseSelect, splitTopLevel } from './parse.ts';

describe('parseSelect', () => {
  it('lê colunas, apelidos, dicas de chave e count', () => {
    expect(parseSelect('id, name, group_members(count)')).toEqual([
      { type: 'column', name: 'id', alias: undefined, cast: undefined },
      { type: 'column', name: 'name', alias: undefined, cast: undefined },
      { type: 'embed', relation: 'group_members', alias: undefined, hint: undefined, inner: false, items: [{ type: 'count', alias: undefined }] },
    ]);
    expect(parseSelect('author:profiles!groups_created_by_fkey(username)')).toEqual([
      {
        type: 'embed',
        relation: 'profiles',
        alias: 'author',
        hint: 'groups_created_by_fkey',
        inner: false,
        items: [{ type: 'column', name: 'username', alias: undefined, cast: undefined }],
      },
    ]);
    expect(parseSelect(undefined)).toEqual([{ type: 'star' }]);
  });

  it('recusa nomes que não são identificadores', () => {
    expect(() => parseSelect('id;drop table x')).toThrow();
    expect(() => parseSelect('"a b"')).toThrow();
  });
});

describe('filtros', () => {
  it('lê operadores e negação', () => {
    expect(parseFilterValue('latitude', 'not.is.null')).toEqual({
      type: 'filter', column: 'latitude', negate: true, operator: 'is', value: 'null',
    });
    expect(parseFilterValue('id', 'in.(a,b)')).toMatchObject({ operator: 'in', value: '(a,b)' });
  });

  it('lê árvores or/and com aspas', () => {
    const tree = parseLogic('or', false, '(status.neq.rejected,and(name.eq."a,b",created_by.eq.x))');
    expect(tree).toEqual({
      type: 'logic',
      operator: 'or',
      negate: false,
      conditions: [
        { type: 'filter', column: 'status', negate: false, operator: 'neq', value: 'rejected' },
        {
          type: 'logic',
          operator: 'and',
          negate: false,
          conditions: [
            { type: 'filter', column: 'name', negate: false, operator: 'eq', value: 'a,b' },
            { type: 'filter', column: 'created_by', negate: false, operator: 'eq', value: 'x' },
          ],
        },
      ],
    });
  });

  it('recusa operador desconhecido', () => {
    expect(() => parseFilterValue('id', 'regex.x')).toThrow();
  });
});

describe('outros', () => {
  it('divide só no nível de cima', () => {
    expect(splitTopLevel('a,b(c,d),"e,f"')).toEqual(['a', 'b(c,d)', '"e,f"']);
  });

  it('lê order', () => {
    expect(parseOrder('name,created_at.desc.nullslast')).toEqual([
      { column: 'name', descending: false },
      { column: 'created_at', descending: true, nulls: 'last' },
    ]);
  });
});
