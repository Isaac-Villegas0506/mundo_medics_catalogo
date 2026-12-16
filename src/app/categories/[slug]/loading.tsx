import {
  Skeleton,
  SkeletonTopBar,
  SkeletonBottomNav,
  SkeletonProductGrid,
} from '@/components/ui/Skeletons';

/** Carga del catálogo de una categoría. */
export default function Loading() {
  return (
    <div className="min-h-screen bg-canvas pb-nav dark:bg-zinc-950">
      <SkeletonTopBar />

      <main className="mx-auto max-w-[1200px] px-4 pb-10 pt-4 md:px-6 md:pt-6">
        <Skeleton className="mb-2 h-5 w-40 rounded-lg" />
        <Skeleton className="mb-6 mt-3 h-9 w-64 rounded-xl" />
        <div className="mb-5 flex items-center justify-between gap-3">
          <Skeleton className="h-11 w-28 rounded-2xl" />
          <Skeleton className="h-11 w-44 rounded-xl" />
        </div>
        <SkeletonProductGrid count={8} />
      </main>

      <SkeletonBottomNav />
    </div>
  );
}
