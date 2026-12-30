import { Link } from '@tanstack/react-router';
import { locate, navigate } from 'ionicons/icons';

import { Icon } from '@/components/ui/icon';
import { formatCep } from '@/lib/cep';
import type { useReference } from '@/lib/reference-point';

const LINK = 'font-medium text-fg underline underline-offset-2';

/** Diz de onde as distâncias são medidas e, quando for o CEP, como usar a localização atual. */
export function ReferenceNote({ reference }: { reference: ReturnType<typeof useReference> }) {
  let text;
  let action = null;

  if (reference.source === 'gps') {
    text = 'Distâncias a partir de onde você está agora.';
  } else if (reference.source === 'cep') {
    const cep = formatCep(reference.cep);
    if (reference.gps === 'locating')
      text = `Distâncias a partir do seu CEP ${cep} enquanto procuramos sua localização.`;
    else if (reference.gps === 'declined') {
      text = `Distâncias a partir do seu CEP ${cep}.`;
      action = (
        <button type="button" className={LINK} onClick={reference.retryGps}>
          Usar minha localização
        </button>
      );
    } else if (reference.gps === 'denied')
      text = `Distâncias a partir do seu CEP ${cep}. Para usar onde você está, permita a localização nas configurações do navegador.`;
    else {
      text = `Distâncias a partir do seu CEP ${cep}: não conseguimos sua localização agora.`;
      action = (
        <button type="button" className={LINK} onClick={reference.retryGps}>
          Tentar de novo
        </button>
      );
    }
  } else if (reference.gps === 'locating') {
    text = 'Procurando sua localização…';
  } else if (reference.gps === 'declined') {
    text = 'Sem sua localização nem o ponto do seu CEP, não dá para calcular as distâncias.';
    action = (
      <button type="button" className={LINK} onClick={reference.retryGps}>
        Usar minha localização
      </button>
    );
  } else {
    text = 'Não foi possível calcular as distâncias: sem localização e sem o ponto do seu CEP.';
    action = (
      <Link to="/editar-perfil" className={LINK}>
        Revisar CEP
      </Link>
    );
  }

  return (
    <p role="status" className="flex items-start gap-2 text-label text-muted">
      <Icon icon={reference.source === 'gps' ? navigate : locate} className="mt-0.5 size-4 shrink-0" />
      <span>
        {text} {action}
      </span>
    </p>
  );
}
