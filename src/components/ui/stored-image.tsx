import { useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';

import type { ImageSources } from '@/lib/storage';

const LABELS = {
  Close: 'Fechar',
  Previous: 'Anterior',
  Next: 'Próxima',
  Lightbox: 'Imagem em tela cheia',
  Carousel: 'Imagens',
  Slide: 'Imagem',
  'Zoom in': 'Aproximar',
  'Zoom out': 'Afastar',
  'Photo gallery': 'Imagens',
  '{index} of {total}': '{index} de {total}',
};

type ImageProps = {
  src: ImageSources;
  /** `thumb` para coisas pequenas (listas, pinos); `full` para as grandes. */
  use?: 'thumb' | 'full';
  alt: string;
  className?: string;
};

/** Uma imagem guardada. Sem miniatura (imagens antigas), cai no arquivo inteiro. */
export function StoredImage({ src, use = 'thumb', alt, className = '' }: ImageProps) {
  const first = use === 'thumb' ? src.thumb : src.full;
  const [current, setCurrent] = useState(first);
  // Trocou de imagem: começa de novo pela versão pedida.
  const [shown, setShown] = useState(first);
  if (shown !== first) {
    setShown(first);
    setCurrent(first);
  }
  return (
    <img
      src={current}
      alt={alt}
      // Nas listas longas, só baixa as imagens que aparecem na tela.
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`object-cover ${className}`}
      onError={() => {
        if (current !== src.full) setCurrent(src.full);
      }}
    />
  );
}

/** Abre uma imagem em tela cheia, com zoom (pinça, dois toques, roda do mouse) e Esc / arrastar para fechar. */
export function ImageViewer({ src, alt, open, onClose }: { src: string; alt: string; open: boolean; onClose: () => void }) {
  return (
    <Lightbox
      open={open}
      close={onClose}
      slides={[{ src, alt }]}
      plugins={[Zoom]}
      labels={LABELS}
      // Aproxima até 2x o tamanho real da imagem: além disso, só ficaria borrado.
      zoom={{ maxZoomPixelRatio: 2, scrollToZoom: true }}
      carousel={{ finite: true }}
      controller={{ closeOnPullDown: true, closeOnBackdropClick: true }}
      render={{ buttonPrev: () => null, buttonNext: () => null }}
    />
  );
}

/**
 * Uma imagem que abre em tela cheia ao tocar (onde ela é o assunto: a página do lugar, a foto de perfil, o logo
 * do grupo, o painel do mapa, a prévia dos formulários). Mostra `use` e abre sempre o arquivo inteiro.
 */
export function ViewableImage({ src, use = 'full', alt, className = '' }: ImageProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Ampliar: ${alt}`}
        onClick={() => setOpen(true)}
        className={`block cursor-zoom-in overflow-hidden ${className}`}>
        <StoredImage src={src} use={use} alt="" className="size-full" />
      </button>
      <ImageViewer src={src.full} alt={alt} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
