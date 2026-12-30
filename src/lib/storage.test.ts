import { describe, expect, it } from 'vitest';

import { thumbPath } from './storage';

describe('miniatura', () => {
  it('fica ao lado do inteiro, com .thumb antes da extensão', () => {
    expect(thumbPath('abc/123.webp')).toBe('abc/123.thumb.webp');
    expect(thumbPath('abc/123.jpeg')).toBe('abc/123.thumb.jpeg');
    expect(thumbPath('abc/semextensao')).toBe('abc/semextensao.thumb');
  });
});
