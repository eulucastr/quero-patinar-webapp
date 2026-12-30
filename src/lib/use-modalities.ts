import { useQuery } from '@tanstack/react-query';

import { activeModalities, modalityChoices, modalityLabel } from '@/lib/modalities';
import { modalitiesQuery } from '@/lib/queries';

/** A lista de modalidades do banco, com o que as telas precisam. */
export function useModalities() {
  const { data: list } = useQuery(modalitiesQuery());
  return {
    list,
    /** Para filtros: só as ativas. */
    active: activeModalities(list),
    /** O nome, mesmo de uma arquivada. */
    label: (value: string) => modalityLabel(list, value),
    /** Para formulários: as ativas e as arquivadas que o item já tem. */
    choices: (selected: readonly string[]) => modalityChoices(list, selected),
  };
}
