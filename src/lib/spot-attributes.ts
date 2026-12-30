import { supabase } from '@/lib/supabase';

// Atributos dos lugares (tipo de piso, bebedouro, iluminação…): a lista fica no banco e a moderação edita em
// /atributos. Dois tipos: sim/não ('bool') e lista de opções ('list', com uma ou mais escolhidas).
// O lugar guarda em `attributes` os ids do que foi marcado: o id do atributo sim/não, ou o de cada opção escolhida.
// Ids de atributos ou opções removidos podem sobrar num lugar: são ignorados (e somem na próxima edição dele).

export type AttributeOption = { id: string; label: string; position: number };
export type SpotAttribute = {
  id: string;
  name: string;
  kind: 'bool' | 'list';
  position: number;
  options: AttributeOption[];
};

export async function fetchSpotAttributes(): Promise<SpotAttribute[]> {
  const [attributes, options] = await Promise.all([
    supabase.from('spot_attributes').select('id, name, kind, position').order('position'),
    supabase.from('spot_attribute_options').select('id, attribute_id, label, position').order('position'),
  ]);
  if (attributes.error) throw attributes.error;
  if (options.error) throw options.error;
  const rows = options.data as (AttributeOption & { attribute_id: string })[];
  return (attributes.data as Omit<SpotAttribute, 'options'>[]).map((attribute) => ({
    ...attribute,
    options: rows
      .filter((option) => option.attribute_id === attribute.id)
      .map(({ id, label, position }) => ({ id, label, position })),
  }));
}

export type AttributeTag = { id: string; label: string; /** Para leitores de tela: "Tipo de piso: Asfalto". */ title: string };

/**
 * O que um lugar tem, como etiquetas, na ordem da lista: o nome do sim/não marcado ("Bebedouro") e cada opção
 * escolhida das listas ("Asfalto"). Sim/não desmarcado não aparece.
 */
export function attributeTags(list: readonly SpotAttribute[], chosen: readonly string[]): AttributeTag[] {
  return list.flatMap((attribute) =>
    attribute.kind === 'bool'
      ? chosen.includes(attribute.id)
        ? [{ id: attribute.id, label: attribute.name, title: attribute.name }]
        : []
      : attribute.options
          .filter((option) => chosen.includes(option.id))
          .map((option) => ({ id: option.id, label: option.label, title: `${attribute.name}: ${option.label}` })),
  );
}

/** Só os ids que valem: sim/não e opções que ainda existem (ao salvar um lugar, os de atributos removidos saem). */
export function knownAttributeIds(list: readonly SpotAttribute[], chosen: readonly string[]) {
  const known = new Set(
    list.flatMap((attribute) =>
      attribute.kind === 'bool' ? [attribute.id] : attribute.options.map((option) => option.id),
    ),
  );
  return chosen.filter((id) => known.has(id));
}

// Edição (só a moderação; o banco confere).

const ERRORS: Record<string, string> = {
  apenas_admin: 'Só a moderação pode editar os atributos.',
  nome_invalido: 'Use de 2 a 30 caracteres.',
  tipo_invalido: 'Escolha o tipo do atributo.',
  atributo_ja_existe: 'Já existe um atributo com esse nome.',
  opcao_ja_existe: 'Essa opção já existe nesse atributo.',
  lista_sem_opcoes: 'Uma lista precisa de pelo menos uma opção.',
  atributo_nao_encontrado: 'Esse atributo não existe mais. Atualize a página.',
  opcao_nao_encontrada: 'Essa opção não existe mais. Atualize a página.',
  ultima_opcao: 'Uma lista precisa de pelo menos uma opção. Para tirar todas, remova o atributo.',
};

export class AttributeError extends Error {}

function check(error: { message: string } | null) {
  if (error) throw new AttributeError(ERRORS[error.message] ?? 'Não foi possível concluir. Tente de novo.');
}

export async function addSpotAttribute(name: string, kind: SpotAttribute['kind'], options: string[]) {
  const { error } = await supabase.rpc('add_spot_attribute', {
    p_name: name,
    p_kind: kind,
    p_options: kind === 'list' ? options : null,
  });
  check(error);
}

export async function renameSpotAttribute(id: string, name: string) {
  check((await supabase.rpc('rename_spot_attribute', { p_id: id, p_name: name })).error);
}

export async function moveSpotAttribute(id: string, offset: -1 | 1) {
  check((await supabase.rpc('move_spot_attribute', { p_id: id, p_offset: offset })).error);
}

export async function removeSpotAttribute(id: string) {
  check((await supabase.rpc('remove_spot_attribute', { p_id: id })).error);
}

export async function addAttributeOption(attributeId: string, label: string) {
  check((await supabase.rpc('add_spot_attribute_option', { p_attribute_id: attributeId, p_label: label })).error);
}

export async function renameAttributeOption(id: string, label: string) {
  check((await supabase.rpc('rename_spot_attribute_option', { p_id: id, p_label: label })).error);
}

export async function moveAttributeOption(id: string, offset: -1 | 1) {
  check((await supabase.rpc('move_spot_attribute_option', { p_id: id, p_offset: offset })).error);
}

export async function removeAttributeOption(id: string) {
  check((await supabase.rpc('remove_spot_attribute_option', { p_id: id })).error);
}
