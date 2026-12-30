type Props<T extends string> = {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onChange: (value: T) => void;
  multiple?: boolean;
  error?: string;
};

export function ChoiceGroup<T extends string>({ label, options, selected, onChange, multiple = false, error }: Props<T>) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-2 text-label">{label}</legend>
      <div role={multiple ? 'group' : 'radiogroup'} aria-label={label} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              role={multiple ? 'checkbox' : 'radio'}
              aria-checked={checked}
              onClick={() => onChange(option.value)}
              className={`min-h-11 rounded-full border px-4 text-label ${
                checked ? 'border-primary bg-primary text-on-primary' : 'border-border bg-surface text-fg'
              }`}>
              {option.label}
            </button>
          );
        })}
      </div>
      {!!error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
