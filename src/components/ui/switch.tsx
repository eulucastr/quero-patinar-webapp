type Props = { label: string; checked: boolean; onChange: (checked: boolean) => void };

export function Switch({ label, checked, onChange }: Props) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-border'}`}>
        <span
          className={`absolute top-0.5 left-0.5 size-[27px] rounded-full shadow transition-transform ${
            checked ? 'translate-x-5 bg-on-primary' : 'bg-white'
          }`}
        />
      </button>
    </label>
  );
}
