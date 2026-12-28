import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { GroupForm } from '@/components/group/group-form';
import { StackPage } from '@/components/ui/page';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { createGroup } from '@/lib/groups';
import { refreshAll } from '@/lib/queries';

export const Route = createFileRoute('/novo-grupo')({ component: NovoGrupoScreen });

function NovoGrupoScreen() {
  const navigate = useNavigate();
  const toast = useToast();
  const { session, profile } = useAuth();

  return (
    <StackPage title="Novo grupo">
      <GroupForm
        userId={session!.user.id}
        initial={{ name: '', city: profile!.city, description: null, logo_path: null, latitude: null, longitude: null }}
        submitLabel="Criar grupo"
        onSubmit={async (input) => {
          const id = await createGroup(input);
          refreshAll();
          toast('Grupo criado! Convide a galera para participar.');
          navigate({ to: '/grupo/$id', params: { id }, replace: true });
        }}
      />
    </StackPage>
  );
}
