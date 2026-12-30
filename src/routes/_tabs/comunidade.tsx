import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { add, chevronForward, closeCircle, map, people } from 'ionicons/icons';
import { useState } from 'react';

import { DistanceFilter, DistanceTag } from '@/components/distance';
import { GatedLink } from '@/components/gated-link';
import { GroupLogo } from '@/components/group/group-logo';
import { ReferenceNote } from '@/components/reference-note';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { CardListSkeleton } from '@/components/ui/skeleton';
import { Tag } from '@/components/ui/tag';
import { useAuth } from '@/lib/auth';
import { distanceTo, radiusLabel, withinRadius, type Radius } from '@/lib/distance';
import { logoImage, type Group } from '@/lib/groups';
import { allGroupsQuery, myGroupsQuery } from '@/lib/queries';
import { useReference } from '@/lib/reference-point';

export const Route = createFileRoute('/_tabs/comunidade')({
  component: ComunidadeScreen,
});

type View = 'mine' | 'all';

function CreateGroupLink({ className = '' }: { className?: string }) {
  return (
    <GatedLink
      to="/novo-grupo"
      className={buttonClass('group', className)}
      reason="Para criar um grupo, entre na sua conta.">
      <Icon icon={add} className="size-[18px]" />
      Criar grupo
    </GatedLink>
  );
}

function GroupCard({ group, distance }: { group: Group; distance: number | null }) {
  return (
    <Link to="/grupo/$id" params={{ id: group.id }} className="block h-full rounded-lg">
      <Card interactive className="h-full flex-row! items-center gap-4!">
        <GroupLogo image={logoImage(group.logo_path)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-subtitle">{group.name}</span>
          <span className="text-label text-muted">{group.city}</span>
          <div className="flex flex-wrap gap-1">
            <DistanceTag km={distance} />
            <Tag
              icon={people}
              tone="group"
              label={`${group.memberCount} ${group.memberCount === 1 ? 'participante' : 'participantes'}`}
            />
            {group.status === 'rejected' && <Tag icon={closeCircle} label="Recusado" />}
          </div>
        </div>
        <Icon icon={chevronForward} className="size-5 text-muted" />
      </Card>
    </Link>
  );
}

/** Mais perto primeiro; sem local vão para o fim, por nome. */
function byDistance(a: { group: Group; distance: number | null }, b: { group: Group; distance: number | null }) {
  if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
  if (a.distance !== null) return -1;
  if (b.distance !== null) return 1;
  return a.group.name.localeCompare(b.group.name, 'pt-BR');
}

function ComunidadeScreen() {
  // null para visitantes: veem todos os grupos (não têm "meus grupos").
  const userId = useAuth().session?.user.id ?? null;
  const [view, setView] = useState<View>(userId ? 'mine' : 'all');
  const [radius, setRadius] = useState<Radius>(null);
  const reference = useReference();
  const mine = useQuery({ ...myGroupsQuery(userId), enabled: !!userId });
  const all = useQuery({ ...allGroupsQuery(userId), enabled: view === 'all' });
  const query = view === 'mine' ? mine : all;
  const list = (query.data ?? [])
    .map((group) => ({ group, distance: distanceTo(reference.point, group) }))
    .filter(({ distance }) => withinRadius(distance, radius))
    .sort(byDistance);

  return (
    <TabPage title="Comunidade" width="wide" actions={<CreateGroupLink />}>
      <div className="mb-2 flex flex-col lg:hidden">
        <CreateGroupLink />
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {userId && (
          <div role="group" aria-label="Mostrar" className="flex gap-2">
            <Chip label="Meus grupos" tone="group" selected={view === 'mine'} onClick={() => setView('mine')} />
            <Chip label="Todos" tone="group" selected={view === 'all'} onClick={() => setView('all')} />
          </div>
        )}
        <DistanceFilter value={radius} onChange={setRadius} tone="group" disabled={!reference.point} />
      </div>
      <div className="mb-4">
        <ReferenceNote reference={reference} />
      </div>

      {query.isError ? (
        <div className="flex flex-col gap-4">
          <p className="text-danger">Não foi possível carregar os grupos.</p>
          <Button label="Tentar de novo" variant="accent" onClick={() => query.refetch()} className="sm:self-start" />
        </div>
      ) : !query.data ? (
        <CardListSkeleton count={4} />
      ) : list.length === 0 ? (
        radius !== null && query.data.length > 0 ? (
          <EmptyState
            icon={people}
            tone="group"
            title={`Nenhum grupo ${radiusLabel(radius).toLowerCase()}`}
            description="Aumente a distância para ver grupos um pouco mais longe.">
            <Button label="Ver qualquer distância" variant="accent" onClick={() => setRadius(null)} />
          </EmptyState>
        ) : view === 'mine' ? (
          <EmptyState
            icon={people}
            title="Você ainda não está em um grupo"
            description="Grupos se encontram em pontos públicos da cidade. Veja os que estão perto de você ou crie o seu.">
            <Button label="Ver grupos perto de mim" variant="group" onClick={() => setView('all')} />
            <Link to="/" className={buttonClass('accent')}>
              <Icon icon={map} className="size-[18px]" />
              Encontrar no mapa
            </Link>
          </EmptyState>
        ) : (
          <EmptyState
            icon={people}
            tone="group"
            title="Nenhum grupo ainda"
            description="Crie o primeiro grupo e marque um ponto de encontro.">
            <CreateGroupLink />
          </EmptyState>
        )
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map(({ group, distance }) => (
            <li key={group.id}>
              <GroupCard group={group} distance={distance} />
            </li>
          ))}
        </ul>
      )}
    </TabPage>
  );
}
