import type { ContentKind } from '@/lib/kinds';
import type { Profile } from '@/lib/profile';

/**
 * `kind`: o tipo mostrado. `modality`: só picos e eventos têm modalidades; com uma escolhida, os grupos somem.
 */
export type Filter = {
  kind: 'all' | ContentKind;
  modality: Profile['modalities'][number] | null;
};

export type SearchItem = { id: string; name: string; kind: ContentKind };

/** O que cada filtro mostra. */
export function matchesFilter(filter: Filter, kind: ContentKind, modalities: readonly string[] = []) {
  if (filter.kind !== 'all' && filter.kind !== kind) return false;
  if (!filter.modality) return true;
  return kind !== 'group' && modalities.includes(filter.modality);
}
