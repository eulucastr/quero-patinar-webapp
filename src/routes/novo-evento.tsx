import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { EventForm } from '@/components/event/event-form';
import { StackPage } from '@/components/ui/page';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { createEvent } from '@/lib/events';
import { refreshAll } from '@/lib/queries';

type Search = { grupo?: string };

export const Route = createFileRoute('/novo-evento')({
  // Vindo da página de um grupo, o evento já começa ligado a ele.
  validateSearch: (search): Search => ({ grupo: typeof search.grupo === 'string' ? search.grupo : undefined }),
  component: NovoEventoScreen,
});

function NovoEventoScreen() {
  const { grupo } = Route.useSearch();
  const navigate = useNavigate();
  const toast = useToast();
  const { session, profile } = useAuth();

  return (
    <StackPage title="Novo evento">
      <EventForm
        userId={session!.user.id}
        initial={{ city: profile!.city, group_id: grupo ?? null }}
        submitLabel="Criar evento"
        onSubmit={async (input) => {
          const id = await createEvent(input);
          refreshAll();
          toast('Evento criado! Compartilhe para chamar a galera.');
          navigate({ to: '/evento/$id', params: { id }, replace: true });
        }}
      />
    </StackPage>
  );
}
