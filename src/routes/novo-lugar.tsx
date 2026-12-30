import { createFileRoute } from '@tanstack/react-router';

import { StackPage, useGoBack } from '@/components/ui/page';
import { SpotForm } from '@/components/spot/spot-form';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { pointSearch, searchPoint } from '@/lib/location';
import { markCreateTipSeen } from '@/lib/create-tip';
import { refreshAll } from '@/lib/queries';
import { createSpot } from '@/lib/spots';

export const Route = createFileRoute('/novo-lugar')({
  // Vindo do mapa (segurando num ponto), o lugar já começa marcado ali.
  validateSearch: pointSearch,
  component: NovoLugarScreen,
});

function NovoLugarScreen() {
  const goBack = useGoBack();
  const toast = useToast();
  const userId = useAuth().session!.user.id;
  const point = searchPoint(Route.useSearch());

  return (
    <StackPage title="Novo lugar">
      <SpotForm
        userId={userId}
        initialPoint={point}
        submitLabel="Adicionar lugar"
        onSubmit={async (input) => {
          await createSpot(input);
          refreshAll();
          // Criou algo marcado direto no mapa: já sabe como se faz, a dica some.
          if (point) markCreateTipSeen(userId);
          toast('Lugar adicionado! Ele já está no mapa.');
          goBack();
        }}
      />
    </StackPage>
  );
}
