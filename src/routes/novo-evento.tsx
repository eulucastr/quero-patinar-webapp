import { createFileRoute, useNavigate } from '@tanstack/react-router';

import { EventForm } from '@/components/event/event-form';
import { StackPage } from '@/components/ui/page';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { createEvent } from '@/lib/events';
import { pointSearch, searchPoint, type PointSearch } from '@/lib/location';
import { markCreateTipSeen } from '@/lib/create-tip';
import { refreshAll } from '@/lib/queries';

type Search = PointSearch & { grupo?: string };

export const Route = createFileRoute('/novo-evento')({
  // Vindo da página de um grupo, o evento já começa ligado a ele; vindo do mapa, já marcado no ponto.
  validateSearch: (search): Search => ({
    ...pointSearch(search),
    grupo: typeof search.grupo === 'string' ? search.grupo : undefined,
  }),
  component: NovoEventoScreen,
});

function NovoEventoScreen() {
  const search = Route.useSearch();
  const { grupo } = search;
  const point = searchPoint(search);
  const navigate = useNavigate();
  const toast = useToast();
  const { session, profile } = useAuth();

  return (
    <StackPage title="Novo evento">
      <EventForm
        userId={session!.user.id}
        initial={{ city: profile!.city, group_id: grupo ?? null, ...(point ?? {}) }}
        submitLabel="Criar evento"
        onSubmit={async (input) => {
          const id = await createEvent(input);
          refreshAll();
          // Criou algo marcado direto no mapa: já sabe como se faz, a dica some.
          if (point) markCreateTipSeen(session!.user.id);
          toast('Evento criado! Compartilhe para chamar a galera.');
          navigate({ to: '/evento/$id', params: { id }, replace: true });
        }}
      />
    </StackPage>
  );
}
