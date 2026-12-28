/** Iniciais da pessoa em um círculo, enquanto não há foto de perfil. */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full border-3 border-surface bg-accent text-on-accent"
      style={{ width: size, height: size, fontSize: size / 3 }}>
      {initials}
    </span>
  );
}
