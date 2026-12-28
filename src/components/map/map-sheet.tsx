import { close, navigate } from 'ionicons/icons';
import type { ReactNode } from 'react';

import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Tag } from '@/components/ui/tag';
import { KIND, type ContentKind } from '@/lib/kinds';
import type { Point } from '@/lib/location';
import type { ReviewStatus } from '@/lib/review';

type Props = {
  kind: ContentKind;
  title: string;
  subtitle?: string;
  image?: ReactNode;
  status: ReviewStatus;
  point: Point;
  /** "2,4 km" de quem usa o app. */
  distance?: string | null;
  onClose: () => void;
  children?: ReactNode;
};

/** Rota até o local no app de mapas do aparelho (ou no Google Maps, no computador). */
function directionsUrl({ latitude, longitude }: Point) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/** Detalhes do pino escolhido, subindo da base do mapa (no computador, no painel lateral). */
export function MapSheet({ kind, title, subtitle, image, status, point, distance, onClose, children }: Props) {
  const noun = KIND[kind].label.toLowerCase();

  return (
    <Card className="animate-slide-up shadow-lift" role="region" aria-label={title}>
      <div className="flex items-start gap-4">
        {image}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-1">
            <span className={`rounded-full px-2 text-label ${KIND[kind].fill}`}>{KIND[kind].label}</span>
            {distance && <Tag icon={navigate} label={distance} />}
          </span>
          <h2 className="text-subtitle">{title}</h2>
          {!!subtitle && <p className="text-label text-muted">{subtitle}</p>}
        </div>
        <button
          type="button"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={onClose}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-colors hover:bg-border">
          <Icon icon={close} className="size-[18px]" />
        </button>
      </div>
      {status === 'rejected' && <p className="text-label text-danger">Recusado: só você vê este {noun}.</p>}
      {children}
      <a href={directionsUrl(point)} target="_blank" rel="noreferrer" className={buttonClass('accent')}>
        <Icon icon={navigate} className="size-[18px]" />
        Como chegar
      </a>
    </Card>
  );
}
