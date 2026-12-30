import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import { SpotForm } from '@/components/spot/spot-form';
import { ModerationDelete } from '@/components/moderation-delete';
import { StackPage, useGoBack } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { refreshAll, spotQuery } from '@/lib/queries';
import { deleteSpot, updateSpot } from '@/lib/spots';

// Só a moderação edita lugares (a rota é só para quem administra; o banco também confere).
export const Route = createFileRoute('/editar-lugar/$id')({ component: EditarLugarScreen });

function EditarLugarScreen() {
  const { id } = Route.useParams();
  const goBack = useGoBack();
  const toast = useToast();
  const userId = useAuth().session!.user.id;
  // Sem refetch: os dados de outra aba não devem apagar o que a pessoa está digitando.
  const { data: spot, isError, isPending } = useQuery({ ...spotQuery(id), refetchOnWindowFocus: false });

  return (
    <StackPage title="Editar lugar">
      {spot ? (
        <>
          <SpotForm
            userId={userId}
            initial={spot}
            submitLabel="Salvar"
            onSubmit={async (input) => {
              await updateSpot(id, input);
              await refreshAll();
              toast(
                spot.created_by && spot.created_by !== userId
                  ? 'Alterações salvas. Quem criou foi avisado.'
                  : 'Alterações salvas.',
              );
              goBack();
            }}
          />
          {/* Só a moderação apaga por aqui; quem criou apaga na página do lugar. */}
          {
            <section aria-label="Moderação" className="mt-6 flex flex-col gap-2 border-t border-border pt-6">
              <h2 className="text-label text-muted">Moderação</h2>
              <ModerationDelete
                kind="spot"
                name={spot.name}
                creatorId={spot.created_by}
                onDelete={() => deleteSpot(spot)}
              />
            </section>
          }
        </>
      ) : isError || !isPending ? (
        <p className="text-danger">Não foi possível carregar o lugar.</p>
      ) : (
        <LoadingArea />
      )}
    </StackPage>
  );
}
