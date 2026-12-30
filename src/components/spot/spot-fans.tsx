import { useQuery } from '@tanstack/react-query';
import { heart } from 'ionicons/icons';
import { useState } from 'react';

import { PersonRow } from '@/components/person-row';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { spotFansQuery } from '@/lib/queries';

function fansLabel(count: number) {
  return count === 1 ? '1 pessoa favoritou' : `${count} pessoas favoritaram`;
}

/** "3 pessoas favoritaram": tocando, a lista dessas pessoas (cada uma leva ao perfil). */
export function SpotFans({ spotId }: { spotId: string }) {
  const { data: fans } = useQuery(spotFansQuery(spotId));
  const [open, setOpen] = useState(false);
  if (!fans) return <p className="min-h-10 text-label text-muted">&nbsp;</p>;
  if (fans.length === 0) {
    return (
      <p className="flex min-h-10 items-center gap-2 text-label text-muted">
        <Icon icon={heart} className="size-4" />
        Ninguém favoritou ainda.
      </p>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-10 items-center gap-2 self-start rounded-full text-label font-medium underline underline-offset-2 pointer-coarse:min-h-11">
        <Icon icon={heart} className="size-4 text-spot" />
        {fansLabel(fans.length)}
      </button>
      <Dialog open={open} title={fansLabel(fans.length)} onClose={() => setOpen(false)}>
        {/* As linhas sobram 8px de cada lado (o fundo do hover): a lista dá esse espaço, sem rolar para o lado. */}
        <ul className="-mx-2 flex max-h-[60dvh] flex-col gap-1 overflow-x-hidden overflow-y-auto px-2">
          {fans.map((person) => (
            <li key={person.id}>
              <PersonRow person={person} onOpen={() => setOpen(false)} />
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
