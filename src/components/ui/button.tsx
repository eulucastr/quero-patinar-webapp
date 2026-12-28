import type { ButtonHTMLAttributes } from 'react';

import { Icon } from '@/components/ui/icon';

// Cor de fundo e cor do texto de cada variação.
const VARIANTS = {
  primary: 'bg-primary text-on-primary',
  accent: 'bg-accent text-on-accent',
  spot: 'bg-spot text-on-spot',
  group: 'bg-group text-on-group',
  event: 'bg-event text-on-event',
  // Ações que apagam algo: sempre com ícone e texto claro, porque vermelho também é de eventos.
  danger: 'bg-accent text-danger',
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

/** Classes do botão, para usar também em links que parecem botões. */
export function buttonClass(variant: ButtonVariant = 'primary', className = '', size: 'md' | 'sm' = 'md') {
  const dimensions = size === 'md' ? 'min-h-[50px] px-6 text-[15px]' : 'min-h-10 px-4 pointer-coarse:min-h-11';
  return `inline-flex ${dimensions} items-center justify-center gap-2 rounded-full text-label transition-[opacity,filter] hover:brightness-[0.94] active:opacity-70 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:brightness-110 ${VARIANTS[variant]} ${className}`;
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  label: string;
  variant?: ButtonVariant;
  icon?: string;
  size?: 'md' | 'sm';
};

export function Button({ label, variant = 'primary', icon, className, size = 'md', type = 'button', ...props }: Props) {
  return (
    <button type={type} className={buttonClass(variant, className, size)} {...props}>
      {icon && <Icon icon={icon} className="size-[18px]" />}
      {label}
    </button>
  );
}
