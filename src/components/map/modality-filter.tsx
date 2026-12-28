import { ChipSelect } from '@/components/ui/chip-select';
import { MODALITIES, type Profile } from '@/lib/profile';

type Modality = Profile['modalities'][number];

const OPTIONS = [{ value: null, label: 'Todas' }, ...MODALITIES];

/** Filtro de modalidade dos picos e eventos no mapa. */
export function ModalityFilter({
  value,
  onChange,
}: {
  value: Modality | null;
  onChange: (value: Modality | null) => void;
}) {
  return (
    <ChipSelect
      value={value}
      options={OPTIONS}
      onChange={onChange}
      placeholder="Modalidade"
      title="Filtrar por modalidade"
      selectedName={(label) => `Modalidade: ${label}`}
      hint="Mostrar picos e eventos de"
      tone="spot"
      elevated
    />
  );
}
