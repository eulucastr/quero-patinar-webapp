import { lockClosed, map, navigate } from 'ionicons/icons';
import { useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { answerLocationConsent, isLocationConsentOpen, subscribeLocationConsent } from '@/lib/location-consent';

/** O que a localização faz no app, cada item com o seu ícone (alinhado ao texto). */
const REASONS = [
  { icon: map, text: 'O mapa abre onde você está.' },
  { icon: navigate, text: 'Mostramos a distância até cada lugar, grupo e evento.' },
  { icon: lockClosed, text: 'Fica só no seu aparelho: não salvamos nem mostramos para ninguém.' },
];

/** A explicação antes do pedido de localização do navegador. Fica na raiz do app; abre quando alguém pede. */
export function LocationConsent() {
  const open = useSyncExternalStore(subscribeLocationConsent, isLocationConsentOpen);

  return (
    // Fechar (Esc, tocar fora) vale como "Agora não".
    <Dialog open={open} title="Usar sua localização?" onClose={() => answerLocationConsent(false)}>
      <ul className="flex flex-col gap-3 py-1">
        {REASONS.map(({ icon, text }) => (
          <li key={text} className="flex items-center gap-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
              <Icon icon={icon} className="size-5" />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <p className="text-label text-muted">Em seguida, o navegador vai pedir para você confirmar.</p>
      <div className="mt-2 flex flex-col gap-2">
        <Button label="Usar minha localização" onClick={() => answerLocationConsent(true)} />
        <Button label="Agora não" variant="accent" onClick={() => answerLocationConsent(false)} />
      </div>
    </Dialog>
  );
}
