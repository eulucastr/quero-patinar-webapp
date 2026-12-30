import { describe, expect, it } from 'vitest';

import { attributeTags, knownAttributeIds, type SpotAttribute } from './spot-attributes';

const LIST: SpotAttribute[] = [
  {
    id: 'piso',
    name: 'Tipo de piso',
    kind: 'list',
    position: 1,
    options: [
      { id: 'asfalto', label: 'Asfalto', position: 1 },
      { id: 'granito', label: 'Granito', position: 2 },
    ],
  },
  { id: 'bebedouro', name: 'Bebedouro', kind: 'bool', position: 2, options: [] },
  { id: 'banheiro', name: 'Banheiro', kind: 'bool', position: 3, options: [] },
];

describe('atributos dos lugares', () => {
  it('viram etiquetas na ordem da lista: as opções escolhidas e só os sim/não marcados', () => {
    expect(attributeTags(LIST, ['bebedouro', 'granito', 'asfalto'])).toEqual([
      { id: 'asfalto', label: 'Asfalto', title: 'Tipo de piso: Asfalto' },
      { id: 'granito', label: 'Granito', title: 'Tipo de piso: Granito' },
      { id: 'bebedouro', label: 'Bebedouro', title: 'Bebedouro' },
    ]);
  });

  it('ignoram ids de atributos ou opções removidos', () => {
    expect(attributeTags(LIST, ['removido', 'banheiro']).map((tag) => tag.label)).toEqual(['Banheiro']);
    expect(knownAttributeIds(LIST, ['removido', 'banheiro', 'asfalto'])).toEqual(['banheiro', 'asfalto']);
    // O id de uma lista não é uma escolha (só as opções dela).
    expect(knownAttributeIds(LIST, ['piso'])).toEqual([]);
  });
});
