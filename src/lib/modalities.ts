import { supabase } from '@/lib/supabase';

// Modalidades: a lista fica no banco (public.modalities) e a superadmin edita em /modalidades.
// `value` é o que fica gravado nos perfis, lugares e eventos (nunca muda); `label` é o nome mostrado.
// Arquivadas não aparecem para escolher nem nos filtros, mas quem já tem continua mostrando o nome.

export type Modality = { value: string; label: string; position: number; archived: boolean };

type Option = { value: string; label: string };

/** As de sempre: o ponto de partida até a lista do banco chegar (e o que o banco tinha antes de virar lista). */
export const DEFAULT_MODALITIES: Modality[] = [
  ['passeio', 'Passeio'],
  ['street', 'Street'],
  ['park', 'Park'],
  ['slalom', 'Slalom'],
  ['velocidade', 'Velocidade'],
  ['downhill', 'Downhill'],
  ['danca', 'Dança'],
  ['artistico', 'Artístico'],
  ['hockey', 'Hockey'],
  ['derby', 'Roller derby'],
  ['outra', 'Outra'],
].map(([value, label], index) => ({ value, label, position: index + 1, archived: false }));

/** As que podem ser escolhidas, na ordem da lista. */
export function activeModalities(list: Modality[]): Option[] {
  return list
    .filter((modality) => !modality.archived)
    .sort((a, b) => a.position - b.position)
    .map(({ value, label }) => ({ value, label }));
}

/** O nome de uma modalidade, mesmo arquivada. Sem ela na lista, o próprio valor. */
export function modalityLabel(list: Modality[], value: string) {
  return list.find((modality) => modality.value === value)?.label ?? value;
}

/**
 * As opções de um formulário: as ativas e, no fim, as arquivadas que o item já tem (para a pessoa ver e poder
 * desmarcar; arquivadas que ele não tem não aparecem).
 */
export function modalityChoices(list: Modality[], selected: readonly string[]): Option[] {
  const kept = list
    .filter((modality) => modality.archived && selected.includes(modality.value))
    .sort((a, b) => a.position - b.position)
    .map(({ value, label }) => ({ value, label }));
  return [...activeModalities(list), ...kept];
}

export async function fetchModalities(): Promise<Modality[]> {
  const { data, error } = await supabase
    .from('modalities')
    .select('value, label, position, archived_at')
    .order('position');
  if (error) throw error;
  return (data as { value: string; label: string; position: number; archived_at: string | null }[]).map(
    ({ archived_at, ...modality }) => ({ ...modality, archived: archived_at !== null }),
  );
}

// Edição (só superadmin; o banco confere).

const ERRORS: Record<string, string> = {
  apenas_superadmin: 'Só superadmin pode editar as modalidades.',
  nome_invalido: 'Use de 2 a 30 caracteres.',
  modalidade_ja_existe: 'Já existe uma modalidade com esse nome.',
  modalidade_nao_encontrada: 'Essa modalidade não existe mais. Atualize a página.',
  ultima_modalidade: 'Precisa sobrar pelo menos uma modalidade para escolher.',
};

export class ModalityError extends Error {}

function check(error: { message: string } | null) {
  if (error) throw new ModalityError(ERRORS[error.message] ?? 'Não foi possível concluir. Tente de novo.');
}

export async function addModality(label: string) {
  const { error } = await supabase.rpc('add_modality', { p_label: label });
  check(error);
}

export async function renameModality(value: string, label: string) {
  const { error } = await supabase.rpc('rename_modality', { p_value: value, p_label: label });
  check(error);
}

export async function moveModality(value: string, offset: -1 | 1) {
  const { error } = await supabase.rpc('move_modality', { p_value: value, p_offset: offset });
  check(error);
}

export async function setModalityArchived(value: string, archived: boolean) {
  const { error } = await supabase.rpc('set_modality_archived', { p_value: value, p_archived: archived });
  check(error);
}
