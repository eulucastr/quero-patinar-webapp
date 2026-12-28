import { memo } from 'react';

/**
 * Ícone do Ionicons (importe de 'ionicons/icons', ex.: `import { people } from 'ionicons/icons'`).
 * Desenhado inline para herdar a cor do texto (currentColor). Tamanho pela className (ex.: size-5).
 */
export const Icon = memo(function Icon({ icon, className = 'size-5' }: { icon: string; className?: string }) {
  const svg = icon.slice(icon.indexOf('<svg'));
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 ${className}`}
      // O conteúdo vem do pacote ionicons, não de quem usa o app.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
});
