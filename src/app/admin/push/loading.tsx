import { Skeleton } from '@/components/ui/Skeletons';

/** Fase 54: esqueleto de la sección de notificaciones push. */
export default function Loading() {
  return (
    <main className="mm-admin-main">
      <div className="flex flex-col justify-between items-start gap-5 md:flex-row md:items-end">
        <div>
          <Skeleton className="mb-3 h-8 w-64 rounded-lg" />
          <Skeleton className="h-4 w-80 rounded" />
        </div>
        <Skeleton className="h-11 w-36 rounded-2xl" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="mm-panel mm-panel-pad">
            <Skeleton className="mb-4 h-5 w-40 rounded" />
            <div className="flex flex-col gap-3">
              {Array.from({ length: 4 }).map((_, j) => (
                <Skeleton key={j} className="h-11 w-full rounded-xl" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
