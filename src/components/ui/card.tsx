import type { HTMLAttributes } from 'react';

type Props = HTMLAttributes<HTMLDivElement> & {
  /** Cartão clicável (dentro de um link): reage ao passar o mouse. */
  interactive?: boolean;
};

export function Card({ className = '', interactive = false, ...props }: Props) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-float ${
        interactive ? 'transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0' : ''
      } ${className}`}
      {...props}
    />
  );
}
