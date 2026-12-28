/** Espaço reservado enquanto carrega: mostra a forma do conteúdo em vez de só um indicador. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-md bg-accent ${className}`} />;
}

/** Lista de cartões carregando (grupos, moderação). */
export function CardListSkeleton({ count = 3, tall = false }: { count?: number; tall?: boolean }) {
  return (
    <div role="status" aria-label="Carregando" className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-center gap-4 rounded-lg border border-border bg-surface p-4">
          <Skeleton className={`shrink-0 rounded-full ${tall ? 'h-24 w-[72px]' : 'size-14'}`} />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
