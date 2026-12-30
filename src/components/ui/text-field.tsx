import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react';

// 16px no celular: com menos que isso o Safari do iPhone dá zoom na página ao tocar no campo.
const FIELD =
  'min-h-12 w-full rounded-md border bg-accent read-only:bg-transparent read-only:border-border px-4 py-2 text-[16px] leading-6 text-fg placeholder:text-muted focus:outline-2 focus:outline-tint lg:text-body';

type Common = {
  label: string;
  error?: string;
  /** Botão dentro do campo, à direita (ex.: mostrar a senha). */
  trailing?: ReactNode;
};

// `ref` vai direto para o campo (no React 19, ref é uma prop comum).
type Props =
  | (Common & { multiline?: false; ref?: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>)
  | (Common & { multiline: true; ref?: Ref<HTMLTextAreaElement> } & TextareaHTMLAttributes<HTMLTextAreaElement>);

export function TextField({ label, error, multiline, trailing, className = '', ...props }: Props) {
  const id = useId();
  const fieldClass = `${FIELD} ${error ? 'border-danger' : 'border-accent'} ${className}`;
  const described = error ? `${id}-error` : undefined;

  return (
    // 8px entre o rótulo e o campo (com menos, o rótulo encosta, principalmente nos campos com borda).
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          rows={3}
          aria-invalid={!!error}
          aria-describedby={described}
          className={`${fieldClass} resize-y`}
          {...(props as TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <div className="relative">
          <input
            id={id}
            aria-invalid={!!error}
            aria-describedby={described}
            className={`${fieldClass} ${trailing ? 'pr-12' : ''}`}
            {...(props as InputHTMLAttributes<HTMLInputElement>)}
          />
          {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
        </div>
      )}
      {!!error && (
        <p id={described} role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
