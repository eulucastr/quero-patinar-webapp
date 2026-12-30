import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { add, arrowDown, arrowUp, createOutline, trashOutline } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { useDialogs } from '@/components/ui/dialogs';
import { Icon } from '@/components/ui/icon';
import { StackPage } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toasts';
import { refreshAll, spotAttributesQuery } from '@/lib/queries';
import {
  addAttributeOption,
  addSpotAttribute,
  AttributeError,
  moveAttributeOption,
  moveSpotAttribute,
  removeAttributeOption,
  removeSpotAttribute,
  renameAttributeOption,
  renameSpotAttribute,
  type SpotAttribute,
} from '@/lib/spot-attributes';

// Atributos dos lugares (tipo de piso, bebedouro…): toda a moderação chega aqui (a rota é protegida e o banco
// confere de novo).
export const Route = createFileRoute('/atributos')({ component: AtributosScreen });

// Sem a cor do texto: cada botão escolhe (remover é vermelho).
const ICON_BUTTON =
  'flex size-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent disabled:opacity-30 disabled:hover:bg-transparent pointer-coarse:size-11';

const KINDS = [
  { value: 'bool', label: 'Sim ou não' },
  { value: 'list', label: 'Lista de opções' },
] as const;

function messageOf(cause: unknown) {
  return cause instanceof AttributeError ? cause.message : 'Não foi possível concluir. Tente de novo.';
}

/** "Asfalto, Granito ,, Madeira" → ["Asfalto", "Granito", "Madeira"]. */
const splitOptions = (text: string) =>
  text
    .split(',')
    .map((option) => option.trim())
    .filter(Boolean);

type Run = (action: () => Promise<void>, done?: string) => Promise<boolean>;

function AddAttribute({ run }: { run: Run }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SpotAttribute['kind']>('bool');
  const [options, setOptions] = useState('');
  const [errors, setErrors] = useState<{ name?: string; options?: string }>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (name.trim().length < 2) found.name = 'Use de 2 a 30 caracteres.';
    if (kind === 'list' && splitOptions(options).length === 0) found.options = 'Escreva pelo menos uma opção.';
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      await addSpotAttribute(name.trim(), kind, splitOptions(options));
      await run(async () => {}, `${name.trim()} já aparece nos lugares.`);
      setName('');
      setOptions('');
    } catch (cause) {
      setErrors({ name: messageOf(cause) });
    }
  }

  return (
    <Card>
      <h2 className="text-subtitle">Novo atributo</h2>
      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        <TextField
          label="Nome"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
          error={errors.name}
          maxLength={30}
          placeholder={kind === 'bool' ? 'ex.: Bicicletário' : 'ex.: Sombra'}
        />
        <ChoiceGroup label="Tipo" options={KINDS} selected={[kind]} onChange={setKind} />
        {kind === 'bool' ? (
          <p className="text-label text-muted">Aparece como etiqueta só nos lugares que têm.</p>
        ) : (
          <TextField
            label="Opções, separadas por vírgula"
            value={options}
            onChange={(event) => {
              setOptions(event.target.value);
              setErrors((current) => ({ ...current, options: undefined }));
            }}
            error={errors.options}
            placeholder="ex.: Muita sombra, Pouca sombra, Sem sombra"
          />
        )}
        <Button type="submit" label="Adicionar" icon={add} className="self-start" />
      </form>
    </Card>
  );
}

/** Uma linha com nome: renomear (no lugar), subir, descer e remover. Vale para atributos e para opções. */
function EditableRow({
  name,
  what,
  first,
  last,
  busy,
  onRename,
  onMove,
  onRemove,
  detail,
}: {
  name: string;
  /** "atributo" ou "opção", para os rótulos. */
  what: string;
  first: boolean;
  last: boolean;
  busy: boolean;
  onRename: (name: string) => Promise<void>;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
  detail?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();

  function cancel() {
    setEditing(false);
    setValue(name);
    setError(undefined);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (value.trim() === name) return setEditing(false);
    if (value.trim().length < 2) return setError('Use de 2 a 30 caracteres.');
    try {
      await onRename(value.trim());
      setEditing(false);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  if (editing) {
    return (
      <form noValidate onSubmit={save} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-start">
        <div className="flex-1">
          <TextField
            label={`Novo nome de ${name}`}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(undefined);
            }}
            error={error}
            maxLength={30}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation();
                cancel();
              }
            }}
          />
        </div>
        <div className="flex gap-2 sm:mt-6">
          <Button type="submit" label="Salvar" size="sm" />
          <Button label="Cancelar" variant="accent" size="sm" onClick={cancel} />
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-center gap-1 py-1">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        {detail && <span className="text-label text-muted">{detail}</span>}
      </span>
      <button
        type="button"
        aria-label={`Renomear ${name}`}
        title="Renomear"
        disabled={busy}
        onClick={() => setEditing(true)}
        className={`${ICON_BUTTON} text-fg`}>
        <Icon icon={createOutline} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Subir ${name}`}
        title="Subir"
        disabled={busy || first}
        onClick={() => onMove(-1)}
        className={`${ICON_BUTTON} text-fg`}>
        <Icon icon={arrowUp} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Descer ${name}`}
        title="Descer"
        disabled={busy || last}
        onClick={() => onMove(1)}
        className={`${ICON_BUTTON} text-fg`}>
        <Icon icon={arrowDown} className="size-5" />
      </button>
      <button
        type="button"
        aria-label={`Remover ${what} ${name}`}
        title="Remover"
        disabled={busy}
        onClick={onRemove}
        className={`${ICON_BUTTON} text-danger`}>
        <Icon icon={trashOutline} className="size-5" />
      </button>
    </div>
  );
}

function AddOption({ attribute, run }: { attribute: SpotAttribute; run: Run }) {
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (label.trim().length < 2) return setError('Use de 2 a 30 caracteres.');
    try {
      await addAttributeOption(attribute.id, label.trim());
      await run(async () => {}, `${label.trim()} entrou em ${attribute.name}.`);
      setLabel('');
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-start">
      <div className="flex-1">
        <TextField
          label={`Nova opção em ${attribute.name}`}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setError(undefined);
          }}
          error={error}
          maxLength={30}
        />
      </div>
      <Button type="submit" label="Adicionar opção" icon={add} variant="accent" size="sm" className="sm:mt-7" />
    </form>
  );
}

function AttributeCard({
  attribute,
  first,
  last,
  busy,
  run,
}: {
  attribute: SpotAttribute;
  first: boolean;
  last: boolean;
  busy: boolean;
  run: Run;
}) {
  const { confirm } = useDialogs();

  async function remove() {
    const ok = await confirm({
      title: `Remover “${attribute.name}”?`,
      message:
        attribute.kind === 'list'
          ? `${attribute.name} e as opções dele saem do formulário e de todos os lugares. Isso não pode ser desfeito.`
          : `${attribute.name} sai do formulário e de todos os lugares. Isso não pode ser desfeito.`,
      confirmLabel: 'Remover',
      destructive: true,
    });
    if (ok) run(() => removeSpotAttribute(attribute.id), `${attribute.name} foi removido.`);
  }

  async function removeOption(option: SpotAttribute['options'][number]) {
    const ok = await confirm({
      title: `Remover “${option.label}”?`,
      message: `A opção sai de ${attribute.name} e dos lugares que a tinham. Isso não pode ser desfeito.`,
      confirmLabel: 'Remover',
      destructive: true,
    });
    if (ok) run(() => removeAttributeOption(option.id), `${option.label} foi removida.`);
  }

  return (
    <li>
      <Card className="gap-0! py-2!">
        {/* A key com o nome recria a linha depois de renomear (o campo começa com o nome novo). */}
        <EditableRow
          key={attribute.name}
          name={attribute.name}
          what="atributo"
          detail={attribute.kind === 'bool' ? 'Sim ou não' : `Lista · ${attribute.options.length} opções`}
          first={first}
          last={last}
          busy={busy}
          onRename={async (name) => {
            await renameSpotAttribute(attribute.id, name);
            await run(async () => {}, `Agora se chama ${name}.`);
          }}
          onMove={(offset) => run(() => moveSpotAttribute(attribute.id, offset))}
          onRemove={remove}
        />
        {attribute.kind === 'list' && (
          <div className="mt-1 border-t border-border pt-1 pl-4">
            <ul aria-label={`Opções de ${attribute.name}`} className="flex flex-col divide-y divide-border">
              {attribute.options.map((option, index) => (
                <li key={`${option.id}-${option.label}`}>
                  <EditableRow
                    name={option.label}
                    what="opção"
                    first={index === 0}
                    last={index === attribute.options.length - 1}
                    busy={busy}
                    onRename={async (label) => {
                      await renameAttributeOption(option.id, label);
                      await run(async () => {}, `Agora se chama ${label}.`);
                    }}
                    onMove={(offset) => run(() => moveAttributeOption(option.id, offset))}
                    onRemove={() => removeOption(option)}
                  />
                </li>
              ))}
            </ul>
            <AddOption attribute={attribute} run={run} />
          </div>
        )}
      </Card>
    </li>
  );
}

function AtributosScreen() {
  const toast = useToast();
  const { data, isError, refetch } = useQuery(spotAttributesQuery());
  const [busy, setBusy] = useState(false);

  /** Faz a mudança, atualiza as telas e confirma. false se deu erro. */
  async function run(action: () => Promise<void>, done?: string) {
    setBusy(true);
    try {
      await action();
      await refreshAll();
      if (done) toast(done);
      return true;
    } catch (cause) {
      toast(messageOf(cause), { tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <StackPage title="Atributos dos lugares">
      <p className="text-muted">
        Aparecem para marcar no formulário dos lugares e como etiquetas na página de cada lugar, ao lado das
        modalidades, nesta ordem. Os de sim ou não só aparecem nos lugares que têm; nas listas, dá para marcar mais de
        uma opção.
      </p>
      <AddAttribute run={run} />

      <section aria-labelledby="atributos" className="flex flex-col gap-2">
        <h2 id="atributos" className="text-subtitle">
          Atributos{data ? ` (${data.length})` : ''}
        </h2>
        {isError ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-danger">Não foi possível carregar os atributos.</p>
            <Button label="Tentar de novo" variant="accent" size="sm" onClick={() => refetch()} />
          </div>
        ) : !data ? (
          <div role="status" aria-label="Carregando" className="flex flex-col gap-2">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        ) : data.length === 0 ? (
          <p className="text-muted">Nenhum atributo ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.map((attribute, index) => (
              <AttributeCard
                key={attribute.id}
                attribute={attribute}
                first={index === 0}
                last={index === data.length - 1}
                busy={busy}
                run={run}
              />
            ))}
          </ul>
        )}
      </section>
    </StackPage>
  );
}
