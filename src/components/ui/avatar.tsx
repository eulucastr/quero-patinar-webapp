import { useState } from 'react';

import { ImageViewer } from '@/components/ui/stored-image';
import type { ImageSources } from '@/lib/storage';

type Props = {
  name: string;
  image?: ImageSources | null;
  size?: number;
  /** Tocar abre a foto em tela cheia (na página do perfil). */
  viewable?: boolean;
};

/**
 * A foto da pessoa num círculo; sem foto (ou se ela não carregar), as iniciais. Decorativa: o nome sempre
 * aparece ao lado. Usa sempre a miniatura (256px: nítida em todos os tamanhos do app, e leve); o arquivo inteiro só
 * abre na tela cheia. Sem miniatura (fotos antigas), usa o arquivo inteiro.
 */
export function Avatar({ name, image, size = 44, viewable = false }: Props) {
  const wanted = image?.thumb ?? null;
  const [failed, setFailed] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const candidates = image ? [wanted!, image.full].filter((url, i, all) => all.indexOf(url) === i) : [];
  const photo = candidates.find((url) => !failed.includes(url)) ?? null;
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

  const circle = (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-3 border-surface bg-accent text-on-accent"
      style={{ width: size, height: size, fontSize: size / 3 }}>
      {photo ? (
        <img
          src={photo}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          draggable={false}
          onError={() => setFailed((current) => [...current, photo])}
        />
      ) : (
        initials
      )}
    </span>
  );

  if (!viewable || !photo || !image) return circle;
  return (
    <>
      <button
        type="button"
        aria-label={`Ampliar a foto de ${name}`}
        onClick={() => setOpen(true)}
        className="shrink-0 cursor-zoom-in rounded-full">
        {circle}
      </button>
      <ImageViewer src={image.full} alt={`Foto de ${name}`} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
