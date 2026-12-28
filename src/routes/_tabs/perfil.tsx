import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { createOutline, locationOutline, logOutOutline } from 'ionicons/icons';

import { MapHeader } from '@/components/map/map-header';
import { ThemeSelector } from '@/components/theme-selector';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { Stats } from '@/components/ui/stats';
import { useAuth } from '@/lib/auth';
import { labelFor, LEVELS, MODALITIES, skatesLabel } from '@/lib/profile';
import { cityViewQuery, statsQuery } from '@/lib/queries';

export const Route = createFileRoute('/_tabs/perfil')({ component: PerfilScreen });

function PerfilScreen() {
  const { profile, session, signOut } = useAuth();
  const userId = session!.user.id;
  const { data: view } = useQuery(cityViewQuery(profile!.city));
  const { data: stats } = useQuery(statsQuery(userId));
  if (!profile) return null;

  return (
    <TabPage title="Perfil" headerless bare>
      <MapHeader view={view ?? null} height={220} />
      <div className="mx-auto flex w-full max-w-xl flex-col lg:max-w-5xl">
        {/* O avatar sobe para cima do mapa. No computador, alinhado à esquerda com o nome ao lado. */}
        <div className="relative -mt-12 flex flex-col items-center px-4 text-center lg:flex-row lg:items-end lg:gap-4 lg:text-left">
          <Avatar name={profile.name} size={96} />
          <div className="flex flex-col items-center lg:items-start lg:pb-1">
            <p className="text-title">{profile.name}</p>
            <p className="flex flex-wrap items-center justify-center gap-x-3 text-muted">
              <span>@{profile.username}</span>
              <span className="flex items-center gap-1">
                <Icon icon={locationOutline} className="size-4" />
                {profile.city}
              </span>
            </p>
          </div>
          <div className="ml-auto hidden lg:block">
            <Link to="/editar-perfil" className={buttonClass('primary', '', 'sm')}>
              <Icon icon={createOutline} className="size-[18px]" />
              Editar perfil
            </Link>
          </div>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:pt-6">
          <div className="flex flex-col gap-4">
            <Stats
              items={[
                { label: 'Grupos', value: stats ? String(stats.groups) : '–', tone: 'group' },
                { label: 'Picos', value: stats ? String(stats.spots) : '–', tone: 'spot' },
                { label: 'Patins', value: skatesLabel(profile.skates), tone: 'primary' },
              ]}
            />
            <Card>
              <h2 className="text-subtitle">{labelFor(LEVELS, profile.level)}</h2>
              {profile.bio ? (
                <p className="whitespace-pre-line">{profile.bio}</p>
              ) : (
                <p className="text-muted">Conte um pouco sobre você em Editar perfil.</p>
              )}
              <div className="flex flex-wrap gap-2">
                {profile.modalities.map((modality) => (
                  <Chip key={modality} label={labelFor(MODALITIES, modality)} />
                ))}
              </div>
            </Card>
            <div className="flex flex-col lg:hidden">
              <Link to="/editar-perfil" className={buttonClass('primary')}>
                Editar perfil
              </Link>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <ThemeSelector />
            <Button label="Sair" icon={logOutOutline} variant="accent" onClick={signOut} />
          </div>
        </div>
      </div>
    </TabPage>
  );
}
