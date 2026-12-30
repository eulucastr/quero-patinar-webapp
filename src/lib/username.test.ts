import { describe, expect, it } from 'vitest';

import { USERNAME_PATTERN } from './use-username-availability';
import { pickUsername, usernameBase, usernameVariant } from './username';

describe('usuário a partir do nome', () => {
  it('tira acentos, usa minúsculas e liga as palavras com _', () => {
    expect(usernameBase('Júlia Rodas')).toBe('julia_rodas');
    expect(usernameBase('  João  da Silva-Néto ')).toBe('joao_da_silva_neto');
    expect(usernameBase("D'Ávila & Cia.")).toBe('d_avila_cia');
  });

  it('corta em 20 caracteres, sem terminar em _', () => {
    const base = usernameBase('Maria Aparecida dos Santos Oliveira');
    expect(base).toBe('maria_aparecida_dos');
    expect(base.length).toBeLessThanOrEqual(20);
  });

  it('nome curto demais vira um usuário válido; sem letras, nenhuma sugestão', () => {
    expect(usernameBase('Li')).toBe('li_patins');
    expect(USERNAME_PATTERN.test(usernameBase('Li'))).toBe(true);
    expect(usernameBase('   ')).toBe('');
    expect(usernameBase('!!!')).toBe('');
  });
});

describe('variações com número', () => {
  it('1 é a própria base; depois o número vai no fim, cabendo nos 20', () => {
    expect(usernameVariant('ana', 1)).toBe('ana');
    expect(usernameVariant('ana', 2)).toBe('ana2');
    expect(usernameVariant('maria_aparecida_dos', 12)).toBe('maria_aparecida_do12');
    expect(usernameVariant('maria_aparecida_dos', 12).length).toBeLessThanOrEqual(20);
    // O corte não deixa "_" antes do número.
    expect(usernameVariant('abcdefghijklmnopqr_s', 2)).toBe('abcdefghijklmnopqr2');
  });

  it('escolhe a primeira livre', () => {
    expect(pickUsername('ana', new Set())).toBe('ana');
    expect(pickUsername('ana', new Set(['ana']))).toBe('ana2');
    expect(pickUsername('ana', new Set(['ana', 'ana2', 'ana3']))).toBe('ana4');
  });

  it('todas em uso: nenhuma sugestão', () => {
    expect(pickUsername('ana', new Set(['ana', 'ana2', 'ana3']), 3)).toBeNull();
  });
});
