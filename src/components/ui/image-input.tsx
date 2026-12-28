import { useState, type ReactNode } from 'react';

import { useDialogs } from '@/components/ui/dialogs';
import { prepareImage } from '@/lib/image';

type Props = {
  /** Corta em formato quadrado (logos). */
  square?: boolean;
  onPicked: (image: { blob: Blob; preview: string }) => void;
  children: (open: () => void) => ReactNode;
};

/** Escolha de imagem da galeria / arquivos, já reduzida para o envio. */
export function ImageInput({ square = false, onPicked, children }: Props) {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const { alert } = useDialogs();

  return (
    <>
      <input
        ref={setInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            const blob = await prepareImage(file, { square, maxSize: square ? 512 : 1600 });
            onPicked({ blob, preview: URL.createObjectURL(blob) });
          } catch {
            alert('Não deu para usar essa imagem', 'Tente outra foto, em JPG, PNG ou WebP.');
          }
        }}
      />
      {children(() => input?.click())}
    </>
  );
}
