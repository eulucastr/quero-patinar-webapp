import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import { EventForm } from '@/components/event/event-form';
import { ModerationDelete } from '@/components/moderation-delete';
import { StackPage, useGoBack } from '@/components/ui/page';
import { LoadingArea } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { deleteEvent, updateEvent } from '@/lib/events';
import { eventQuery, refreshAll } from '@/lib/queries';

export const Route = createFileRoute('/editar-evento/$id')({ component: EditarEventoScreen });

function EditarEventoScreen() {
  const { id } = Route.useParams();
  const goBack = useGoBack();
  const toast = useToast();
  const { session, isAdmin } = useAuth();
  // Sem refetch: os dados de outra aba não devem apagar o que a pessoa está digitando.
  const { data, isError } = useQuery({ ...eventQuery(id), refetchOnWindowFocus: false });
  const event = data?.event;

  return (
    <StackPage title="Editar evento">
      {event ? (
        <>
          <EventForm
            userId={session!.user.id}
            ownerId={event.created_by ?? session!.user.id}
            initial={event}
            submitLabel="Salvar"
            onSubmit={async (input) => {
              await updateEvent(id, input);
              await refreshAll();
              toast(
                event.created_by && event.created_by !== session!.user.id
                  ? 'Alterações salvas. Quem criou foi avisado.'
                  : 'Alterações salvas.',
              );
              goBack();
            }}
          />
          {/* Só a moderação apaga por aqui; quem criou apaga na página do evento. */}
          {isAdmin && (
            <section aria-label="Moderação" className="mt-6 flex flex-col gap-2 border-t border-border pt-6">
              <h2 className="text-label text-muted">Moderação</h2>
              <ModerationDelete
                kind="event"
                name={event.title}
                creatorId={event.created_by}
                onDelete={() => deleteEvent(id)}
              />
            </section>
          )}
        </>
      ) : isError || data ? (
        <p className="text-danger">Não foi possível carregar o evento.</p>
      ) : (
        <LoadingArea />
      )}
    </StackPage>
  );
}
