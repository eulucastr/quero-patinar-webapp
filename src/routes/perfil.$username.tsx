import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { cloudOffline, person } from 'ionicons/icons';

import { PersonProfile, PersonProfileSkeleton } from '@/components/profile/person-profile';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { StackPage } from '@/components/ui/page';
import { useAuth } from '@/lib/auth';
import { publicProfileQuery } from '@/lib/queries';

// O perfil de alguém, pelo @usuário: é o link que se compartilha.
export const Route = createFileRoute('/perfil/$username')({ component: PessoaScreen });

function PessoaScreen() {
  const { username } = Route.useParams();
  const { profile, session } = useAuth();
  const { data, isError, refetch } = useQuery(publicProfileQuery(username, !!session));

  // O próprio link: a aba Perfil (com editar, tema e sair).
  if (profile?.username === username) return <Navigate to="/perfil" replace />;

  if (isError) {
    return (
      <StackPage title="Perfil" bare width="wide">
        <EmptyState icon={cloudOffline} title="Não foi possível carregar" description="Confira sua internet e tente de novo.">
          <Button label="Tentar de novo" onClick={() => refetch()} />
        </EmptyState>
      </StackPage>
    );
  }
  if (data === undefined) {
    return (
      <StackPage title="Perfil" bare width="wide">
        <PersonProfileSkeleton />
      </StackPage>
    );
  }
  if (!data) {
    return (
      <StackPage title="Perfil" bare width="wide">
        <EmptyState
          icon={person}
          title="Perfil não encontrado"
          description={`Ninguém usa @${username}. A pessoa pode ter trocado de nome de usuário.`}>
          <Link to="/comunidade" className={buttonClass('group')}>
            Ver a comunidade
          </Link>
        </EmptyState>
      </StackPage>
    );
  }

  return (
    <StackPage title={data.name} bare width="wide">
      <PersonProfile person={data} isMe={false} />
    </StackPage>
  );
}
