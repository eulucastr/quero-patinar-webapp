import { Link } from '@tanstack/react-router';
import { chevronForward } from 'ionicons/icons';
import type { ReactNode } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import { useAuth } from '@/lib/auth';
import { avatarImage, type Person } from '@/lib/people';

/** Uma pessoa numa lista (participantes, quem vai, quem favoritou): leva ao perfil dela (ou ao seu). */
export function PersonRow({ person, extra, onOpen }: { person: Person; extra?: ReactNode; onOpen?: () => void }) {
  const me = useAuth().session?.user.id === person.id;
  const content = (
    <>
      <Avatar name={person.name} image={avatarImage(person.avatar_path)} />
      <div className="min-w-0 flex-1">
        <p className="truncate">
          {person.name}
          {me && <span className="text-muted"> (você)</span>}
        </p>
        <p className="truncate text-label text-muted">@{person.username}</p>
      </div>
      {extra}
      <Icon icon={chevronForward} className="size-5 shrink-0 text-muted" />
    </>
  );
  const className = '-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-accent';
  return me ? (
    <Link to="/perfil" onClick={onOpen} className={className}>
      {content}
    </Link>
  ) : (
    <Link to="/perfil/$username" params={{ username: person.username }} onClick={onOpen} className={className}>
      {content}
    </Link>
  );
}
