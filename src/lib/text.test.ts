import { describe, expect, it } from 'vitest';

import { normalize } from './text';

describe('normalize', () => {
  it('ignora acentos, cedilha e maiúsculas', () => {
    expect(normalize('Praça da Liberdade')).toBe('praca da liberdade');
    expect(normalize('SÃO JOÃO')).toBe('sao joao');
    expect(normalize('Niterói')).toContain('niteroi');
  });

  it('encontra com ou sem acento nos dois lados', () => {
    expect(normalize('Pista do Aterro').includes(normalize('ATÉRRO'.replace('É', 'E')))).toBe(true);
    expect(normalize('Dança').includes(normalize('danc'))).toBe(true);
  });
});
