import { ChipSelect } from '@/components/ui/chip-select';
import { useModalities } from '@/lib/use-modalities';

/** Filtro de modalidade dos lugares e eventos no mapa (só as modalidades ativas). */
export function ModalityFilter({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const options = [{ value: null, label: 'Todas' }, ...useModalities().active];
  return (
    <ChipSelect
      value={value}
      options={options}
      onChange={onChange}
      placeholder="Modalidade"
      title="Filtrar por modalidade"
      selectedName={(label) => `Modalidade: ${label}`}
      hint="Mostrar lugares e eventos de"
      tone="spot"
      elevated
    />
  );
}
