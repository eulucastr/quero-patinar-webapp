import { describe, expect, it } from 'vitest';

import { formatWhatsapp, maskWhatsapp, parseWhatsapp, whatsappUrl } from './people';

describe('WhatsApp', () => {
  it('aceita celular e fixo com DDD, com ou sem +55, e guarda só os dígitos', () => {
    expect(parseWhatsapp('(21) 98765-4321')).toBe('5521987654321');
    expect(parseWhatsapp('+55 21 98765-4321')).toBe('5521987654321');
    expect(parseWhatsapp('11 3456-7890')).toBe('551134567890');
  });

  it('recusa o que não é um número brasileiro completo', () => {
    expect(parseWhatsapp('98765-4321')).toBeNull();
    expect(parseWhatsapp('(01) 98765-4321')).toBeNull();
    expect(parseWhatsapp('')).toBeNull();
  });

  it('mostra no formato de sempre e monta o link do wa.me', () => {
    expect(formatWhatsapp('5521987654321')).toBe('(21) 98765-4321');
    expect(formatWhatsapp('551134567890')).toBe('(11) 3456-7890');
    expect(whatsappUrl('5521987654321')).toBe('https://wa.me/5521987654321');
  });

  it('máscara enquanto digita', () => {
    expect(maskWhatsapp('2')).toBe('(2');
    expect(maskWhatsapp('2198')).toBe('(21) 98');
    expect(maskWhatsapp('21987654321')).toBe('(21) 98765-4321');
    expect(maskWhatsapp('1134567890')).toBe('(11) 3456-7890');
    expect(maskWhatsapp('219876543219999')).toBe('(21) 98765-4321');
  });
});
