import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatBirthDate,
  fromSkateList,
  isAdult,
  labelFor,
  MODALITIES,
  parseBirthDate,
  skatesLabel,
  toSkateList,
} from './profile';

describe('parseBirthDate', () => {
  it.each([
    ['15/03/1995', '1995-03-15'],
    ['29/02/2000', '2000-02-29'], // ano bissexto
    ['01/01/1900', '1900-01-01'],
  ])('aceita %s', (text, iso) => expect(parseBirthDate(text)).toBe(iso));

  it.each([
    ['31/02/2000', 'dia que não existe'],
    ['29/02/2001', '29 de fevereiro fora de ano bissexto'],
    ['00/01/2000', 'dia zero'],
    ['15/13/2000', 'mês 13'],
    ['31/12/1899', 'antes de 1900'],
    ['1995-03-15', 'formato ISO'],
    ['5/3/1995', 'sem zeros à esquerda'],
    ['', 'vazio'],
  ])('recusa %s (%s)', (text) => expect(parseBirthDate(text)).toBeNull());

  it('formatBirthDate é o caminho de volta', () => {
    expect(formatBirthDate('1995-03-15')).toBe('15/03/1995');
    expect(parseBirthDate(formatBirthDate('2004-12-31'))).toBe('2004-12-31');
  });
});

describe('isAdult', () => {
  afterEach(() => vi.useRealTimers());

  it('vale a partir do dia em que faz 18 anos', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
    expect(isAdult('2008-12-28')).toBe(true);
    expect(isAdult('2008-12-29')).toBe(false);
    expect(isAdult('1950-06-01')).toBe(true);
  });

  it('quem nasceu em 29/02 faz 18 anos em 01/03 nos anos comuns', () => {
    vi.useFakeTimers({ now: new Date(2026, 1, 28, 12) });
    expect(isAdult('2008-02-29')).toBe(false);
    vi.setSystemTime(new Date(2026, 2, 1, 12));
    expect(isAdult('2008-02-29')).toBe(true);
  });
});

describe('patins', () => {
  it('converte entre a lista do formulário e o valor do banco', () => {
    expect(toSkateList('ambos')).toEqual(['inline', 'quad']);
    expect(toSkateList('quad')).toEqual(['quad']);
    expect(toSkateList(undefined)).toEqual([]);
    expect(fromSkateList(['inline', 'quad'])).toBe('ambos');
    expect(fromSkateList(['inline'])).toBe('inline');
    expect(fromSkateList([])).toBeUndefined();
  });

  it('escreve os rótulos em português', () => {
    expect(skatesLabel('ambos')).toBe('Inline e Quad');
    expect(labelFor(MODALITIES, 'danca')).toBe('Dança');
    expect(labelFor(MODALITIES, 'desconhecida')).toBe('desconhecida');
  });
});
