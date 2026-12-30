import { navigate } from 'ionicons/icons';

import { ChipSelect } from '@/components/ui/chip-select';
import { Tag } from '@/components/ui/tag';
import { formatDistance, RADII, radiusLabel, type Radius } from '@/lib/distance';

const OPTIONS = [null, ...RADII].map((radius) => ({
  value: radius,
  label: radiusLabel(radius),
}));

/** "Até 10 km" etc. Desativado quando não há de onde medir. */
export function DistanceFilter({
  value,
  onChange,
  tone,
  disabled,
}: {
  value: Radius;
  onChange: (value: Radius) => void;
  tone: 'spot' | 'group' | 'event';
  disabled?: boolean;
}) {
  return (
    <ChipSelect
      value={value}
      options={OPTIONS}
      onChange={onChange}
      placeholder="Distância"
      title="Filtrar por distância"
      selectedName={(label) => `Distância: ${label}`}
      hint="Mostrar só o que estiver"
      tone={tone}
      disabled={disabled}
    />
  );
}

/** "2,4 km" num card. Nada quando não dá para medir. */
export function DistanceTag({ km }: { km: number | null }) {
  if (km === null) return null;
  return <Tag icon={navigate} label={formatDistance(km)} />;
}
