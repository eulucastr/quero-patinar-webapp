import { useState } from 'react';
import Cropper, { type Area as CropArea } from 'react-easy-crop';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Area } from '@/lib/image';

type Props = {
  /** Endereço (objeto local) da imagem a recortar; null fecha. */
  source: string | null;
  title: string;
  /** Formato (largura / altura): 1 para fotos de perfil e logos, 4/3 para lugares. */
  aspect: number;
  /** Fotos de perfil aparecem em círculo: o recorte mostra o círculo (o arquivo continua quadrado). */
  round?: boolean;
  busy?: boolean;
  onConfirm: (area: Area) => void;
  onCancel: () => void;
};

/**
 * Recorte no formato do tipo de imagem: arrastar posiciona, pinça / roda do mouse / barra aproximam. As setas do teclado também
 * movem a imagem (com o recorte em foco), e a barra de zoom funciona pelo teclado.
 */
export function ImageCropper({ source, title, aspect, round = false, busy = false, onConfirm, onCancel }: Props) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(null);

  return (
    <Dialog open={source !== null} title={title} onClose={onCancel}>
      <p className="text-label text-muted">Arraste para ajustar. Use dois dedos, a roda do mouse ou a barra para aproximar.</p>
      <div className="relative mt-1 w-full overflow-hidden rounded-md bg-near-black" style={{ aspectRatio: aspect }}>
        {source && (
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape={round ? 'round' : 'rect'}
            showGrid={!round}
            objectFit="cover"
            keyboardStep={10}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />
        )}
      </div>
      <label className="mt-2 flex items-center gap-3 text-label">
        <span>Zoom</span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          className="flex-1 accent-[var(--color-primary)]"
        />
      </label>
      <div className="mt-2 flex flex-col gap-2">
        <Button
          label={busy ? 'Preparando…' : 'Usar foto'}
          disabled={!area || busy}
          onClick={() => area && onConfirm(area)}
        />
        <Button label="Cancelar" variant="accent" disabled={busy} onClick={onCancel} />
      </div>
    </Dialog>
  );
}
