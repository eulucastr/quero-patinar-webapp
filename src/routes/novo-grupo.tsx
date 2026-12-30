import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { GroupForm } from '@/components/group/group-form';
import { StackPage } from '@/components/ui/page';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { createGroup } from '@/lib/groups';
import { pointSearch, searchPoint } from '@/lib/location';
import { markCreateTipSeen } from '@/lib/create-tip';
import { refreshAll } from '@/lib/queries';

export const Route = createFileRoute('/novo-grupo')({
  // Vindo do mapa (segurando num ponto), o grupo já começa marcado ali.
  validateSearch: pointSearch,
  component: NovoGrupoScreen,
});

function NovoGrupoScreen() {
  const navigate = useNavigate();
  const toast = useToast();
  const { session, profile } = useAuth();
  const point = searchPoint(Route.useSearch());

  return (
    <StackPage title="Novo grupo">
      <GroupForm
        userId={session!.user.id}
        initial={{
          name: '',
          city: profile!.city,
          description: null,
          logo_path: null,
          latitude: point?.latitude ?? null,
          longitude: point?.longitude ?? null,
        }}
        submitLabel="Criar grupo"
        onSubmit={async (input) => {
          const id = await createGroup(input);
          refreshAll();
          // Criou algo marcado direto no mapa: já sabe como se faz, a dica some.
          if (point) markCreateTipSeen(session!.user.id);
          toast('Grupo criado! Convide a galera para participar.');
          navigate({ to: '/grupo/$id', params: { id }, replace: true });
        }}
      />
    </StackPage>
  );
}
