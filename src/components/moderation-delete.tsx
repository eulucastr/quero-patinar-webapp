import { useNavigate } from '@tanstack/react-router';

import { useAuth } from '@/lib/auth';
import { trashOutline } from 'ionicons/icons';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { useDialogs } from '@/components/ui/dialogs';
import { useToast } from '@/components/ui/toasts';
import type { ContentKind } from '@/lib/kinds';
import { refreshAll } from '@/lib/queries';

const TEXT: Record<ContentKind, { noun: string; done: string; message: string }> = {
  spot: { noun: 'lugar', done: 'Lugar apagado.', message: 'O lugar sai do mapa para todo mundo, com a foto.' },
  group: {
    noun: 'grupo',
    done: 'Grupo apagado.',
    message: 'O grupo sai do mapa e da lista de quem participa. Os eventos dele continuam, sem o grupo.',
  },
  event: { noun: 'evento', done: 'Evento apagado.', message: 'O evento sai do mapa e da lista de quem ia.' },
};

/**
 * "Apagar" da moderação (nas telas de edição e na revisão). Pede confirmação e, depois de apagar,
 * volta para a fila da Moderação (a página do item não existe mais).
 */
export function ModerationDelete({
  kind,
  name,
  creatorId,
  onDelete,
}: {
  kind: ContentKind;
  name: string;
  /** Quem criou: se for outra pessoa, ela recebe um aviso (o toast conta isso). */
  creatorId?: string | null;
  onDelete: () => Promise<void>;
}) {
  const { confirm } = useDialogs();
  const toast = useToast();
  const navigate = useNavigate();
  const userId = useAuth().session?.user.id;
  const [busy, setBusy] = useState(false);
  const { noun, done, message } = TEXT[kind];

  async function remove() {
    const ok = await confirm({
      title: `Apagar “${name}”?`,
      message: `${message} Isso não pode ser desfeito.`,
      confirmLabel: `Apagar ${noun}`,
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await onDelete();
      // Sai da tela antes de atualizar: a página do item apagado não deve tentar buscá-lo de novo.
      await navigate({ to: '/moderacao', replace: true });
      await refreshAll();
      toast(creatorId && creatorId !== userId ? `${done} Quem criou foi avisado.` : done);
    } catch {
      toast('Não foi possível apagar. Tente de novo.', { tone: 'error' });
      setBusy(false);
    }
  }

  return <Button label={`Apagar ${noun}`} icon={trashOutline} variant="danger" onClick={remove} disabled={busy} />;
}
