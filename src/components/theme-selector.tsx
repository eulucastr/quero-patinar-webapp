import { Card } from '@/components/ui/card';
import { saveThemePreference, useThemePreference, type ThemePreference } from '@/lib/theme';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' },
];

export function ThemeSelector() {
  const preference = useThemePreference();

  return (
    <Card>
      <h2 className="text-subtitle">Aparência</h2>
      <div role="radiogroup" aria-label="Aparência" className="flex gap-2">
        {OPTIONS.map(({ value, label }) => {
          const selected = value === preference;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => saveThemePreference(value)}
              className={`min-h-11 flex-1 rounded-full border text-label ${
                selected ? 'border-primary bg-primary text-on-primary' : 'border-border text-fg'
              }`}>
              {label}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
