import { describe, expect, it } from 'vitest';

import {
  dayLabel,
  durationLabel,
  daysFromToday,
  fromInputs,
  isHappeningNow,
  longDayLabel,
  timeAgo,
  timeRange,
  toDateInput,
  toTimeInput,
} from './dates';

// Datas montadas no horário local, para o teste valer em qualquer fuso.
const now = new Date(2026, 11, 28, 22, 0); // segunda, 28 de dezembro, 22:00

describe('dias', () => {
  it('conta dias de calendário, não períodos de 24 horas', () => {
    expect(daysFromToday(new Date(2026, 11, 29, 0, 30), now)).toBe(1);
    expect(daysFromToday(new Date(2026, 11, 28, 6, 0), now)).toBe(0);
    expect(daysFromToday(new Date(2027, 0, 2, 9, 0), now)).toBe(5);
  });

  it('chama de "Hoje" e "Amanhã" e depois mostra a data curta', () => {
    expect(dayLabel(new Date(2026, 11, 28, 23, 0), now)).toBe('Hoje');
    expect(dayLabel(new Date(2026, 11, 29, 9, 0), now)).toBe('Amanhã');
    const later = dayLabel(new Date(2027, 0, 2, 9, 0), now);
    expect(later).toMatch(/^sáb\.?, 2 de jan$/);
  });

  it('a data longa começa com maiúscula', () => {
    expect(longDayLabel(new Date(2027, 0, 2, 9, 0), now)).toMatch(/^Sábado, 2 de janeiro$/);
    expect(longDayLabel(new Date(2026, 11, 29, 9, 0), now)).toBe('Amanhã');
  });
});

describe('horários', () => {
  it('mostra o intervalo no formato de 24 horas', () => {
    expect(timeRange(new Date(2027, 0, 2, 9, 0), new Date(2027, 0, 2, 12, 30))).toBe('09:00 – 12:30');
  });

  it('sabe quando o evento está acontecendo', () => {
    const start = new Date(2026, 11, 28, 21, 0);
    const end = new Date(2026, 11, 28, 23, 0);
    expect(isHappeningNow(start, end, now)).toBe(true);
    expect(isHappeningNow(start, now, now)).toBe(false); // terminou agora
    expect(isHappeningNow(now, end, now)).toBe(true); // começou agora
  });
});

describe('campos do formulário', () => {
  it('ida e volta entre data e campos de data e hora', () => {
    const date = new Date(2027, 2, 5, 7, 45);
    expect(toDateInput(date)).toBe('2027-03-05');
    expect(toTimeInput(date)).toBe('07:45');
    expect(fromInputs('2027-03-05', '07:45')?.getTime()).toBe(date.getTime());
  });

  it('devolve null quando falta ou está errado', () => {
    expect(fromInputs('', '10:00')).toBeNull();
    expect(fromInputs('2027-03-05', '')).toBeNull();
    expect(fromInputs('05/03/2027', '10:00')).toBeNull();
  });
});

describe('timeAgo', () => {
  it('minutos e horas no mesmo dia, depois dias e a data', () => {
    expect(timeAgo(new Date(2026, 11, 28, 21, 59, 40), now)).toBe('agora');
    expect(timeAgo(new Date(2026, 11, 28, 21, 55), now)).toBe('há 5 min');
    expect(timeAgo(new Date(2026, 11, 28, 19, 0), now)).toBe('há 3 h');
    expect(timeAgo(new Date(2026, 11, 27, 23, 0), now)).toBe('ontem');
    expect(timeAgo(new Date(2026, 11, 24, 10, 0), now)).toBe('há 4 dias');
    expect(timeAgo(new Date(2026, 11, 12, 10, 0), now)).toMatch(/^12 de dez$/);
  });
});

describe('durationLabel', () => {
  it('minutos, horas cheias e horas com minutos', () => {
    const start = new Date(2027, 0, 2, 9, 0);
    expect(durationLabel(start, new Date(2027, 0, 2, 9, 45))).toBe('45 min');
    expect(durationLabel(start, new Date(2027, 0, 2, 12, 0))).toBe('3 h');
    expect(durationLabel(start, new Date(2027, 0, 2, 10, 30))).toBe('1 h 30');
  });
});
