import { camera, cropOutline, trashOutline } from 'ionicons/icons';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ImageInput } from '@/components/ui/image-input';
import { ImageViewer, StoredImage } from '@/components/ui/stored-image';
import type { ImageKind, PreparedImage } from '@/lib/image';
import type { ImageSources } from '@/lib/storage';

type Props = {
  kind: ImageKind;
  /** "foto", "logo": vai nos botões ("Trocar foto") e nos títulos. */
  noun: string;
  /** Título do recorte e nome da imagem para leitores de tela ("Foto do lugar"). */
  title: string;
  /** A imagem já guardada (null se não tem). */
  stored: ImageSources | null;
  /** A imagem nova escolhida agora (ainda não enviada). */
  picked: PreparedImage | null;
  /** A guardada vai sair ao salvar. */
  removed: boolean;
  onPick: (image: PreparedImage) => void;
  onRemove: () => void;
  disabled?: boolean;
  /** Sem imagem: um quadro grande com a câmera (foto do lugar) ou o lugar de uma imagem redonda. */
  placeholder: React.ReactNode;
};

/**
 * Campo de imagem dos formulários: a prévia (toque para ver em tela cheia e conferir o recorte) e os botões
 * de escolher / trocar, recortar de novo e tirar. Toda imagem é quadrada.
 */
export function ImageField({ kind, noun, title, stored, picked, removed, onPick, onRemove, disabled, placeholder }: Props) {
  const [viewing, setViewing] = useState(false);
  const current = picked ? { full: picked.preview, thumb: picked.preview } : removed ? null : stored;
  const round = kind !== 'place';

  return (
    <ImageInput kind={kind} title={title} onPicked={onPick}>
      {({ pick, recrop }) => (
        <div className="flex flex-col items-center gap-3">
          {current ? (
            <button
              type="button"
              aria-label={`Ver ${title.toLowerCase()} em tela cheia`}
              onClick={() => setViewing(true)}
              className={`block cursor-zoom-in overflow-hidden bg-accent ${
                round ? 'size-28 rounded-full' : 'aspect-[4/3] w-full rounded-lg'
              }`}>
              <StoredImage src={current} use={round ? 'thumb' : 'full'} alt="" className="size-full" />
            </button>
          ) : (
            <button
              type="button"
              aria-label={`Adicionar ${noun} (opcional)`}
              onClick={pick}
              disabled={disabled}
              className={round ? 'rounded-full' : 'w-full rounded-lg'}>
              {placeholder}
            </button>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              label={current ? `Trocar ${noun}` : `Escolher ${noun}`}
              icon={camera}
              variant="accent"
              size="sm"
              disabled={disabled}
              onClick={pick}
            />
            {current && (
              <Button
                label="Recortar"
                icon={cropOutline}
                variant="accent"
                size="sm"
                disabled={disabled}
                onClick={() => recrop(current.full)}
              />
            )}
            {current && (
              <Button
                label={`Remover ${noun}`}
                icon={trashOutline}
                variant="danger"
                size="sm"
                disabled={disabled}
                onClick={onRemove}
              />
            )}
          </div>
          {current && <ImageViewer src={current.full} alt={title} open={viewing} onClose={() => setViewing(false)} />}
        </div>
      )}
    </ImageInput>
  );
}
