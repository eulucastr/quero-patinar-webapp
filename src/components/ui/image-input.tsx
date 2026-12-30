import { useState, type ReactNode } from 'react';

import { ImageCropper } from '@/components/ui/image-cropper';
import { useDialogs } from '@/components/ui/dialogs';
import { ASPECT, prepareImage, type ImageKind, type PreparedImage } from '@/lib/image';

type Actions = {
  /** Escolher uma imagem nova (galeria / arquivos), que abre no recorte. */
  pick: () => void;
  /** Recortar de novo uma imagem já enviada (o endereço do arquivo inteiro). */
  recrop: (url: string) => void;
};

type Props = {
  kind: ImageKind;
  /** Título do recorte ("Foto do lugar"). */
  title: string;
  onPicked: (image: PreparedImage) => void;
  children: (actions: Actions) => ReactNode;
};

/**
 * Escolha de imagem: a pessoa escolhe (ou pede para recortar de novo), recorta num quadrado e recebe o arquivo
 * inteiro e a miniatura já prontos para o envio.
 */
export function ImageInput({ kind, title, onPicked, children }: Props) {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const [source, setSource] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { alert } = useDialogs();

  /** Só abre o recorte se o navegador consegue ler a imagem (arquivo corrompido ou de outro tipo: explica na hora). */
  async function open(blob: Blob) {
    try {
      (await createImageBitmap(blob)).close();
    } catch {
      alert('Não deu para usar essa imagem', 'Tente outra foto, em JPG, PNG ou WebP.');
      return;
    }
    setSource({ blob, url: URL.createObjectURL(blob) });
  }

  function close() {
    if (source) URL.revokeObjectURL(source.url);
    setSource(null);
  }

  async function recrop(url: string) {
    try {
      // Baixada como arquivo (e não pelo endereço direto) para o navegador deixar ler os pixels.
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      void open(blob);
    } catch {
      alert('Não deu para abrir a imagem', 'Confira sua internet e tente de novo.');
    }
  }

  return (
    <>
      <input
        ref={setInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void open(file);
        }}
      />
      {children({ pick: () => input?.click(), recrop })}
      {/* Uma imagem nova começa sem zoom e no centro. */}
      <ImageCropper
        key={source?.url ?? 'fechado'}
        source={source?.url ?? null}
        title={title}
        aspect={ASPECT[kind]}
        round={kind === 'avatar'}
        busy={busy}
        onCancel={close}
        onConfirm={async (area) => {
          if (!source) return;
          setBusy(true);
          try {
            onPicked(await prepareImage(source.blob, kind, area));
            close();
          } catch {
            close();
            alert('Não deu para usar essa imagem', 'Tente outra foto, em JPG, PNG ou WebP.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
