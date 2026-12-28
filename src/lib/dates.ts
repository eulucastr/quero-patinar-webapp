// Datas e horários dos eventos, sempre no fuso de quem usa o app e em português.

const TIME = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
});
const DAY = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const DAY_LONG = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Diferença em dias de calendário entre hoje e a data (0 = hoje, 1 = amanhã). */
export function daysFromToday(date: Date, now = new Date()) {
  return Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
}

/** "Hoje", "Amanhã" ou "sáb., 3 de jan." */
export function dayLabel(date: Date, now = new Date()) {
  const days = daysFromToday(date, now);
  if (days === 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  return DAY.format(date).replace(/\.$/, '');
}

/** "sábado, 3 de janeiro" (com maiúscula), para a página do evento. */
export function longDayLabel(date: Date, now = new Date()) {
  const days = daysFromToday(date, now);
  const text = days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : DAY_LONG.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "09:00 – 12:00" */
export function timeRange(start: Date, end: Date) {
  return `${TIME.format(start)} – ${TIME.format(end)}`;
}

export function isHappeningNow(start: Date, end: Date, now = new Date()) {
  return start <= now && now < end;
}

/** Valores para <input type="date"> e <input type="time">, no fuso local. */
export function toDateInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function toTimeInput(date: Date) {
  return TIME.format(date);
}

/** Junta data e hora digitadas (horário local) num instante. null se faltar algo. */
export function fromInputs(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const result = new Date(year, month - 1, day, hour, minute);
  return Number.isNaN(result.getTime()) ? null : result;
}

const SHORT_DATE = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias" ou "12 de dez". */
export function timeAgo(date: Date, now = new Date()) {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const days = -daysFromToday(date, now);
  if (days === 0) return `há ${Math.floor(minutes / 60)} h`;
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return SHORT_DATE.format(date).replace(/\.$/, '');
}

/** "45 min", "3 h", "1 h 30". */
export function durationLabel(start: Date, end: Date) {
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}
