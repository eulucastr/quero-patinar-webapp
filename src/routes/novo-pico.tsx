import { createFileRoute } from '@tanstack/react-router';

import { StackPage, useGoBack } from '@/components/ui/page';
import { SpotForm } from '@/components/spot/spot-form';
import { useToast } from '@/components/ui/toasts';
import { useAuth } from '@/lib/auth';
import { refreshAll } from '@/lib/queries';
import { createSpot } from '@/lib/spots';

export const Route = createFileRoute('/novo-pico')({ component: NovoPicoScreen });

function NovoPicoScreen() {
  const goBack = useGoBack();
  const toast = useToast();
  const userId = useAuth().session!.user.id;

  return (
    <StackPage title="Novo pico">
      <SpotForm
        userId={userId}
        submitLabel="Adicionar pico"
        onSubmit={async (input) => {
          await createSpot(input);
          refreshAll();
          toast('Pico adicionado! Ele já está no mapa.');
          goBack();
        }}
      />
    </StackPage>
  );
}
