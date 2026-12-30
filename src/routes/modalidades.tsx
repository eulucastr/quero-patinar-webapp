import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { add, archiveOutline, arrowDown, arrowUp, arrowUndoOutline, createOutline } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDialogs } from '@/components/ui/dialogs';
import { Icon } from '@/components/ui/icon';
import { StackPage } from '@/components/ui/page';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toasts';
import {
  addModality,
  ModalityError,
  moveModality,
  renameModality,
  setModalityArchived,
  type Modality,
} from '@/lib/modalities';
import { modalitiesQuery, refreshAll } from '@/lib/queries';

// Lista de modalidades do app: só superadmin chega aqui (a rota é protegida e o banco confere de novo).
export const Route = createFileRoute('/modalidades')({ component: ModalidadesScreen });

const ICON_BUTTON =
  'flex size-10 shrink-0 items-center justify-center rounded-full text-fg transition-colors hover:bg-accent disabled:opacity-30 disabled:hover:bg-transparent pointer-coarse:size-11';

function messageOf(cause: unknown) {
  return cause instanceof ModalityError ? cause.message : 'Não foi possível concluir. Tente de novo.';
}

function AddModality() {
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (label.trim().length < 2) return setError('Use de 2 a 30 caracteres.');
    setSaving(true);
    setError(undefined);
    try {
      await addModality(label.trim());
      await refreshAll();
      toast(`${label.trim()} já aparece para escolher.`);
      setLabel('');
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h2 className="text-subtitle">Nova modalidade</h2>
      <form noValidate onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <TextField
            label="Nome"
            value={label}
            onChange={(event) => {
              setLabel(event.target.value);
              setError(undefined);
            }}
            error={error}
            maxLength={30}
            placeholder="ex.: Patinação artística"
          />
        </div>
        <Button type="submit" label={saving ? 'Adicionando…' : 'Adicionar'} icon={add} disabled={saving} className="sm:mt-6" />
      </form>
    </Card>
  );
}

/** Uma linha da lista ativa: renomear (no lugar), subir, descer e arquivar. */
function ActiveRow({
  modality,
  first,
  last,
  busy,
  run,
}: {
  modality: Modality;
  first: boolean;
  last: boolean;
  busy: boolean;
  run: (action: () => Promise<void>, done?: string, undo?: () => Promise<void>) => Promise<boolean>;
}) {
  const { confirm } = useDialogs();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(modality.label);
  const [error, setError] = useState<string>();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (label.trim() === modality.label) return setEditing(false);
    if (label.trim().length < 2) return setError('Use de 2 a 30 caracteres.');
    try {
      await renameModality(modality.value, label.trim());
      await run(async () => {}, `Agora se chama ${label.trim()}.`);
      setEditing(false);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  async function archive() {
    const ok = await confirm({
      title: `Arquivar “${modality.label}”?`,
      message: `Ela sai das escolhas e dos filtros. Perfis, lugares e eventos que já têm ${modality.label} continuam com ela. Dá para restaurar depois.`,
      confirmLabel: 'Arquivar',
    });
    if (ok)
      run(
        () => setModalityArchived(modality.value, true),
        `${modality.label} foi arquivada.`,
        () => setModalityArchived(modality.value, false),
      );
  }

  if (editing) {
    return (
      <li className="py-2">
        <form noValidate onSubmit={save} className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex-1">
            <TextField
              label={`Novo nome de ${modality.label}`}
              value={label}
              onChange={(event) => {
                setLabel(event.target.value);
                setError(undefined);
              }}
              error={error}
              maxLength={30}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.stopPropagation();
                  setEditing(false);
                  setLabel(modality.label);
                }
              }}
            />
          </div>
          <div className="flex gap-2 sm:mt-6">
            <Button type="submit" label="Salvar" size="sm" />
            <Button
              label="Cancelar"
              variant="accent"
              size="sm"
              onClick={() => {
                setEditing(false);
                setLabel(modality.label);
                setError(undefined);
              }}
            />
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-1 py-1">
      <span className="min-w-0 flex-1 truncate">{modality.label}</span>
      <button
        type="button"
        aria-label={`Renomear ${modality.label}`}
        title="Renomear"
        disabled={busy}
        onClick={() => setEditing(true)}
        className={ICON_BUTTON}>
        <Icon icon={createOutline} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Subir ${modality.label}`}
        title="Subir"
        disabled={busy || first}
        onClick={() => run(() => moveModality(modality.value, -1))}
        className={ICON_BUTTON}>
        <Icon icon={arrowUp} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Descer ${modality.label}`}
        title="Descer"
        disabled={busy || last}
        onClick={() => run(() => moveModality(modality.value, 1))}
        className={ICON_BUTTON}>
        <Icon icon={arrowDown} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Arquivar ${modality.label}`}
        title="Arquivar"
        disabled={busy}
        onClick={archive}
        className={ICON_BUTTON}>
        <Icon icon={archiveOutline} className="size-5" />
      </button>
    </li>
  );
}

function ModalidadesScreen() {
  const toast = useToast();
  const { data } = useQuery(modalitiesQuery());
  const [busy, setBusy] = useState(false);
  const sorted = [...data].sort((a, b) => a.position - b.position);
  const active = sorted.filter((modality) => !modality.archived);
  const archived = sorted.filter((modality) => modality.archived);

  /** Faz a mudança, atualiza as telas e confirma (com Desfazer quando dá). false se deu erro. */
  async function run(action: () => Promise<void>, done?: string, undo?: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await refreshAll();
      if (done)
        toast(done, undo && { action: { label: 'Desfazer', onClick: () => undo().then(refreshAll, (cause) => toast(messageOf(cause), { tone: 'error' })) } });
      return true;
    } catch (cause) {
      toast(messageOf(cause), { tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <StackPage title="Modalidades">
      <p className="text-muted">
        Aparecem para escolher nos perfis, lugares e eventos, e nos filtros, nesta ordem. Arquivar tira das escolhas,
        mas quem já tem a modalidade continua com ela.
      </p>
      <AddModality />

      <section aria-labelledby="ativas" className="flex flex-col gap-1">
        <h2 id="ativas" className="text-subtitle">
          Para escolher ({active.length})
        </h2>
        <Card className="gap-0! py-2!">
          <ul className="flex flex-col divide-y divide-border">
            {active.map((modality, index) => (
              // A key com o nome recria a linha depois de renomear (o campo começa com o nome novo).
              <ActiveRow
                key={`${modality.value}-${modality.label}`}
                modality={modality}
                first={index === 0}
                last={index === active.length - 1}
                busy={busy}
                run={run}
              />
            ))}
          </ul>
        </Card>
      </section>

      {archived.length > 0 && (
        <section aria-labelledby="arquivadas" className="flex flex-col gap-1">
          <h2 id="arquivadas" className="text-subtitle">
            Arquivadas ({archived.length})
          </h2>
          <Card className="gap-0! py-2!">
            <ul className="flex flex-col divide-y divide-border">
              {archived.map((modality) => (
                <li key={modality.value} className="flex items-center gap-2 py-1">
                  <span className="min-w-0 flex-1 truncate text-muted">{modality.label}</span>
                  <Button
                    label="Restaurar"
                    icon={arrowUndoOutline}
                    variant="accent"
                    size="sm"
                    disabled={busy}
                    aria-label={`Restaurar ${modality.label}`}
                    onClick={() =>
                      run(() => setModalityArchived(modality.value, false), `${modality.label} voltou para a lista.`)
                    }
                  />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </StackPage>
  );
}
