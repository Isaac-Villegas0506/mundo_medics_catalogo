import { Skeleton, SkeletonAdminList } from '@/components/ui/Skeletons';

/** Fase 13: esqueleto de la gestión de categorías del panel. */
export default function Loading() {
  return (
    <main className="mm-admin-main">
      <div>
        <Skeleton className="h-8 w-60 rounded-lg mb-3" />
        <Skeleton className="h-4 w-72 rounded" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Formulario */}
        <div className="mm-panel mm-panel-pad">
          <Skeleton className="h-5 w-32 rounded mb-5" />
          <Skeleton className="h-11 w-full rounded-xl mb-4" />
          <Skeleton className="h-11 w-full rounded-xl mb-4" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>

        {/* Lista */}
        <div className="mm-panel md:col-span-2 overflow-hidden">
          <div className="p-4 md:p-5 border-b border-[#E5EAF5] bg-[#F5F7FC]">
            <Skeleton className="h-3 w-36 rounded" />
          </div>
          <SkeletonAdminList count={5} />
        </div>
      </div>
    </main>
  );
}
