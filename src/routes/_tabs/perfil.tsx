import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { createOutline, logOutOutline } from 'ionicons/icons';

import { PersonProfile, PersonProfileSkeleton } from '@/components/profile/person-profile';
import { ThemeSelector } from '@/components/theme-selector';
import { Button, buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { TabPage } from '@/components/ui/page';
import { useAuth } from '@/lib/auth';
import { publicProfileQuery } from '@/lib/queries';

export const Route = createFileRoute('/_tabs/perfil')({ component: PerfilScreen });

/** O próprio perfil, como as outras pessoas o veem, mais editar, tema e sair. */
function PerfilScreen() {
  const { profile, signOut } = useAuth();
  const { data } = useQuery({ ...publicProfileQuery(profile!.username, true), enabled: !!profile });
  if (!profile) return null;

  return (
    <TabPage title="Perfil" headerless bare>
      {!data ? (
        <PersonProfileSkeleton />
      ) : (
        <PersonProfile
          person={data}
          isMe
          actions={
            <Link to="/editar-perfil" className={buttonClass('primary', '', 'sm')}>
              <Icon icon={createOutline} className="size-[18px]" />
              Editar perfil
            </Link>
          }
          aside={
            <>
              <ThemeSelector />
              <Button label="Sair" icon={logOutOutline} variant="accent" onClick={signOut} />
            </>
          }
        />
      )}
    </TabPage>
  );
}
