import { useNavigate } from '@tanstack/react-router';
import { close } from 'ionicons/icons';
import { Popup, type PopupProps } from 'react-map-gl/maplibre';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import type { Point } from '@/lib/location';

const TITLE = 'O que vamos criar?';

/**
 * Onde a caixa fica em volta do pino marcado (que sobe 56px acima do ponto, com 60px de largura),
 * para nunca cobri-lo. O MapLibre escolhe o lado com espaço na tela.
 */
const AROUND_PIN: PopupProps['offset'] = {
  bottom: [0, -64],
  'bottom-left': [12, -64],
  'bottom-right': [-12, -64],
  top: [0, 8],
  'top-left': [12, 8],
  'top-right': [-12, 8],
  left: [36, -28],
  right: [-36, -28],
  center: [0, 0],
};

function useCreate(point: Point | null, onClose: () => void) {
  const navigate = useNavigate();
  const search = point ? { lat: point.latitude, lng: point.longitude } : {};
  return (to: '/novo-lugar' | '/novo-grupo' | '/novo-evento') => {
    onClose();
    navigate({ to, search });
  };
}

function Choices({ point, onClose }: { point: Point | null; onClose: () => void }) {
  const create = useCreate(point, onClose);
  return (
    <>
      <p className="text-muted">{point ? 'No ponto que você marcou no mapa.' : 'Coloque no mapa para a galera achar.'}</p>
      <Button label="Novo lugar" variant="spot" onClick={() => create('/novo-lugar')} />
      <Button label="Novo grupo" variant="group" onClick={() => create('/novo-grupo')} />
      <Button label="Novo evento" variant="event" onClick={() => create('/novo-evento')} />
    </>
  );
}

type Props = {
  open: boolean;
  /** Lugar marcado no mapa: o formulário já começa com ele. */
  point?: Point | null;
  onClose: () => void;
};

/** "O que vamos criar?" num painel: sobe da base no celular, no centro em telas largas. */
export function CreateDialog({ open, point = null, onClose }: Props) {
  return (
    <Dialog open={open} title={TITLE} onClose={onClose}>
      <Choices point={point} onClose={onClose} />
    </Dialog>
  );
}

/**
 * "O que vamos criar?" numa caixinha ao lado do ponto marcado, sem escurecer o mapa: em telas largas um
 * painel no centro cairia bem em cima do pino (a maioria marca perto do meio da tela).
 * Vai dentro do mapa. Esc e clique no mapa fecham (quem usa cuida disso).
 */
export function CreatePopover({ point, onClose }: { point: Point; onClose: () => void }) {
  return (
    <Popup
      latitude={point.latitude}
      longitude={point.longitude}
      offset={AROUND_PIN}
      closeButton={false}
      closeOnClick={false}
      focusAfterOpen
      maxWidth="none"
      className="create-popover">
      <div
        role="dialog"
        aria-label={TITLE}
        className="relative flex w-72 animate-slide-up flex-col gap-2 rounded-lg bg-surface p-4 text-fg shadow-lift">
        <h2 className="pr-8 text-subtitle">{TITLE}</h2>
        <Choices point={point} onClose={onClose} />
        {/* Por último no código: ao abrir, o foco vai para a primeira escolha, não para o fechar. */}
        <button
          type="button"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={onClose}
          className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-accent">
          <Icon icon={close} className="size-[18px]" />
        </button>
      </div>
    </Popup>
  );
}
