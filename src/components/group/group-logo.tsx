import { people } from 'ionicons/icons';
import { useState } from 'react';

import { Icon } from '@/components/ui/icon';
import { ImageViewer, StoredImage } from '@/components/ui/stored-image';
import type { ImageSources } from '@/lib/storage';

type Props = {
  image: ImageSources | null;
  size?: number;
  /** Tocar abre o logo em tela cheia (na página do grupo). */
  viewable?: boolean;
};

export function GroupLogo({ image, size = 56, viewable = false }: Props) {
  const [open, setOpen] = useState(false);
  if (!image) {
    return (
      <span
        aria-hidden
        className="flex shrink-0 items-center justify-center rounded-full bg-group text-on-group"
        style={{ width: size, height: size }}>
        <Icon icon={people} className="size-1/2" />
      </span>
    );
  }
  const logo = (
    <span className="block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size }}>
      <StoredImage src={image} alt="Logo do grupo" className="size-full" />
    </span>
  );
  if (!viewable) return logo;
  return (
    <>
      <button
        type="button"
        aria-label="Ampliar o logo do grupo"
        onClick={() => setOpen(true)}
        className="shrink-0 cursor-zoom-in rounded-full">
        {logo}
      </button>
      <ImageViewer src={image.full} alt="Logo do grupo" open={open} onClose={() => setOpen(false)} />
    </>
  );
}
