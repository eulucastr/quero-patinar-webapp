import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import { GroupForm } from '@/components/group/group-form';
import { ModerationDelete } from '@/components/moderation-delete';
import { StackPage, useGoBack } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { deleteGroup, updateGroup } from '@/lib/groups';
import { groupQuery, refreshAll } from '@/lib/queries';

export const Route = createFileRoute('/editar-grupo/$id')({ component: EditarGrupoScreen });

function EditarGrupoScreen() {
  const { id } = Route.useParams();
  const goBack = useGoBack();
  const { session, isAdmin } = useAuth();
  const userId = session!.user.id;
  const toast = useToast();
  // Sem refetch: os dados de outra aba não devem apagar o que a pessoa está digitando.
  const { data, isError } = useQuery({ ...groupQuery(id), refetchOnWindowFocus: false });
  const group = data?.group;

  return (
    <StackPage title="Editar grupo">
      {group ? (
        <>
          <GroupForm
            userId={userId}
            ownerId={group.created_by ?? userId}
            initial={group}
            submitLabel="Salvar"
            onSubmit={async (input) => {
              await updateGroup(id, input);
              await refreshAll();
              toast(
                group.created_by && group.created_by !== session!.user.id
                  ? 'Alterações salvas. Quem criou foi avisado.'
                  : 'Alterações salvas.',
              );
              goBack();
            }}
          />
          {/* Só a moderação apaga por aqui; quem criou apaga na página do grupo. */}
          {isAdmin && (
            <section aria-label="Moderação" className="mt-6 flex flex-col gap-2 border-t border-border pt-6">
              <h2 className="text-label text-muted">Moderação</h2>
              <ModerationDelete
                kind="group"
                name={group.name}
                creatorId={group.created_by}
                onDelete={() => deleteGroup(group)}
              />
            </section>
          )}
        </>
      ) : isError || data ? (
        <p className="text-danger">Não foi possível carregar o grupo.</p>
      ) : (
        <LoadingArea />
      )}
    </StackPage>
  );
}
