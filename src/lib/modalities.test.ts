import { describe, expect, it } from 'vitest';

import { activeModalities, DEFAULT_MODALITIES, modalityChoices, modalityLabel, type Modality } from './modalities';

const list: Modality[] = [
  { value: 'street', label: 'Street', position: 2, archived: false },
  { value: 'passeio', label: 'Passeio', position: 1, archived: false },
  { value: 'hockey', label: 'Hockey', position: 3, archived: true },
  { value: 'derby', label: 'Roller derby', position: 4, archived: true },
];

describe('modalidades', () => {
  it('para escolher: só as ativas, na ordem da lista', () => {
    expect(activeModalities(list).map((option) => option.value)).toEqual(['passeio', 'street']);
  });

  it('o nome vale até para as arquivadas; sem a modalidade na lista, o próprio valor', () => {
    expect(modalityLabel(list, 'derby')).toBe('Roller derby');
    expect(modalityLabel(list, 'sumiu')).toBe('sumiu');
  });

  it('num formulário, as arquivadas que o item já tem aparecem no fim (para poder desmarcar)', () => {
    expect(modalityChoices(list, ['hockey', 'street']).map((option) => option.value)).toEqual([
      'passeio',
      'street',
      'hockey',
    ]);
    expect(modalityChoices(list, []).map((option) => option.value)).toEqual(['passeio', 'street']);
  });

  it('a lista de partida é a mesma do banco antes da mudança', () => {
    expect(DEFAULT_MODALITIES.map((modality) => modality.value)).toEqual([
      'passeio', 'street', 'park', 'slalom', 'velocidade', 'downhill', 'danca', 'artistico', 'hockey', 'derby', 'outra',
    ]);
  });
});
