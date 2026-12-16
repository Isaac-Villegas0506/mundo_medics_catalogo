import { Skeleton, SkeletonAdminList } from '@/components/ui/Skeletons';

/** Fase 13: esqueleto de la lista de productos del panel. */
export default function Loading() {
  return (
    <main className="mm-admin-main">
      {/* Cabecera con botón */}
      <div className="flex justify-between items-end gap-4">
        <div>
          <Skeleton className="h-8 w-56 rounded-lg mb-3" />
          <Skeleton className="h-4 w-72 rounded" />
        </div>
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>

      {/* Tabla */}
      <div className="mm-panel overflow-hidden">
        <div className="p-4 md:p-5 border-b border-[#E5EAF5] bg-[#F5F7FC] flex justify-between items-center gap-4">
          <Skeleton className="h-3 w-40 rounded" />
          <Skeleton className="h-9 w-60 rounded-xl" />
        </div>
        <SkeletonAdminList count={6} />
      </div>
    </main>
  );
}
