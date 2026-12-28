import { Icon } from '@/components/ui/icon';
import { KIND, type ContentKind } from '@/lib/kinds';

type Props = {
  kind: ContentKind;
  uri?: string | null;
  selected?: boolean;
  /** "2,4 km" de quem usa o app, numa etiqueta logo abaixo da ponta. */
  distance?: string | null;
};

/** Pino do mapa: anel e ponta na cor do tipo, conteúdo neutro (foto ou ícone). */
export function MapPin({ kind, uri, selected = false, distance }: Props) {
  const { icon, ring, pointer } = KIND[kind];
  const size = selected ? 60 : 48;

  return (
    <div className="relative flex flex-col items-center px-1.5">
      <div
        className={`flex items-center justify-center overflow-hidden rounded-full border-4 bg-surface text-fg transition-[width,height] ${ring}`}
        style={{ width: size, height: size }}>
        {uri ? (
          <img src={uri} alt="" className="size-full object-cover" draggable={false} />
        ) : (
          <Icon icon={icon} className={selected ? 'size-[30px]' : 'size-6'} />
        )}
      </div>
      {uri && (
        <span
          className={`absolute top-0 right-0 flex size-5 items-center justify-center rounded-full border-2 bg-surface text-fg ${ring}`}>
          <Icon icon={icon} className="size-[11px]" />
        </span>
      )}
      <span className={`h-0 w-0 border-x-[6px] border-t-8 border-x-transparent ${pointer}`} />
      {/* Fora do fluxo: a ponta continua sendo o ponto exato no mapa. */}
      {distance && (
        <span className="pointer-events-none absolute top-full left-1/2 mt-0.5 -translate-x-1/2 rounded-full bg-surface px-1.5 text-[11px] leading-4 font-medium whitespace-nowrap text-fg shadow-chip">
          {distance}
        </span>
      )}
    </div>
  );
}
