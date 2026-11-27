import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/utils/supabase/requireAdmin';
import AdminShell from '@/components/admin/AdminShell';

/* Fase 8 (12.2): el panel nunca debe aparecer en buscadores. */
export const metadata: Metadata = {
  title: 'Panel | Mundo Medics',
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Protección real en el servidor — fail-closed.
  // (proxy.ts redirige antes, pero esto garantiza la verificación en cada render.)
  const auth = await requireAdmin();

  if (!auth.ok) {
    // Sin sesión → redirigir al login
    if (auth.status === 401) {
      redirect('/login');
    }

    // Con sesión pero sin permiso (403) o error de BD (503):
    // Mostrar pantalla de aviso en lugar de acceso parcial.
    const isDbError = auth.status === 503;
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-[#f8f8f6] px-5 text-center">
        <span className="material-symbols-outlined mb-4 text-[48px] text-[#ddd]">lock</span>
        <h1 className="mb-2 text-xl font-semibold text-[#1a1a1a]">
          {isDbError ? 'Error de verificación' : 'Sin permiso de administración'}
        </h1>
        <p className="mb-8 max-w-sm text-sm leading-relaxed text-[#888]">
          {isDbError
            ? 'No se pudo verificar tu permiso de administración. Intenta de nuevo en unos momentos.'
            : 'Tu cuenta está activa, pero no tiene permisos para administrar el catálogo. Si crees que es un error, contacta con el responsable del sitio.'}
        </p>
        <Link
          href="/"
          className="rounded-xl bg-[#1a1a1a] px-6 py-3 text-sm font-semibold text-white hover:bg-[#333]"
        >
          Volver al catálogo
        </Link>
      </div>
    );
  }

  /* Fase 10: framer-motion eliminado también del panel.
     El arrastre de listas lo hace ahora @/components/admin/Reorder
     (Pointer Events nativos), así que no queda ninguna dependencia de motion. */
  return <AdminShell>{children}</AdminShell>;
}
