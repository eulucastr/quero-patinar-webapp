export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="Carregando"
      className={`inline-block size-6 animate-spin rounded-full border-2 border-tint border-t-transparent ${className}`}
    />
  );
}

/** Ocupa a área disponível com o indicador no centro. */
export function LoadingArea() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <Spinner />
    </div>
  );
}
