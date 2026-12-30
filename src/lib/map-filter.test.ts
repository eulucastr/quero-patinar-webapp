import { describe, expect, it } from 'vitest';

import { matchesFilter } from './map-filter';

describe('matchesFilter', () => {
  it('"Tudo" mostra todos os tipos', () => {
    const all = { kind: 'all', modality: null } as const;
    expect(matchesFilter(all, 'spot', ['slalom'])).toBe(true);
    expect(matchesFilter(all, 'group')).toBe(true);
    expect(matchesFilter(all, 'event', ['passeio'])).toBe(true);
  });

  it('um tipo esconde os outros', () => {
    const events = { kind: 'event', modality: null } as const;
    expect(matchesFilter(events, 'event', ['passeio'])).toBe(true);
    expect(matchesFilter(events, 'spot', ['passeio'])).toBe(false);
    expect(matchesFilter(events, 'group')).toBe(false);
  });

  it('modalidade vale para lugares e eventos; grupos não têm modalidade', () => {
    const slalom = { kind: 'all', modality: 'slalom' } as const;
    expect(matchesFilter(slalom, 'spot', ['slalom', 'street'])).toBe(true);
    expect(matchesFilter(slalom, 'event', ['slalom'])).toBe(true);
    expect(matchesFilter(slalom, 'event', ['passeio'])).toBe(false);
    expect(matchesFilter(slalom, 'group')).toBe(false);
  });

  it('tipo e modalidade juntos', () => {
    const filter = { kind: 'event', modality: 'slalom' } as const;
    expect(matchesFilter(filter, 'event', ['slalom'])).toBe(true);
    expect(matchesFilter(filter, 'spot', ['slalom'])).toBe(false);
  });
});
