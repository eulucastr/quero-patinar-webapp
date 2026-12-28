const WEEKDAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

/** Data do evento num bloco vermelho (a cor dos eventos): "SÁB · 3 · JAN". */
export function DateBadge({ date, size = 'md' }: { date: Date; size?: 'md' | 'lg' }) {
  const clean = (text: string) => text.replace('.', '').toUpperCase();
  return (
    <span
      aria-hidden
      className={`flex shrink-0 flex-col items-center justify-center rounded-md bg-event text-on-event ${
        size === 'lg' ? 'h-24 w-20' : 'h-[72px] w-14'
      }`}>
      <span className="text-[11px] leading-4 font-semibold tracking-wide opacity-85">
        {clean(WEEKDAY.format(date))}
      </span>
      <span className={`leading-none font-bold ${size === 'lg' ? 'text-[34px]' : 'text-[26px]'}`}>
        {date.getDate()}
      </span>
      <span className="text-[11px] leading-4 font-semibold tracking-wide opacity-85">{clean(MONTH.format(date))}</span>
    </span>
  );
}
