import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Página no encontrada | Mundo Medics',
  robots: { index: false, follow: false },
};

/**
 * 404 con identidad visual unificada (Fase 7 / Fase 3).
 */
export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-canvas px-5 text-center">
      <span className="material-symbols-outlined mb-4 text-[56px] text-line-strong" aria-hidden="true">
        search_off
      </span>
      <h1 className="mb-2 text-2xl font-semibold tracking-tight text-ink">
        No encontramos esta página
      </h1>
      <p className="mb-8 max-w-sm text-sm leading-relaxed text-ink-muted">
        El producto que buscas ya no existe, fue ocultado, o el enlace está mal escrito.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="rounded-xl bg-[#2460DB] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98]"
        >
          Volver al catálogo
        </Link>
        <Link
          href="/categories"
          className="rounded-xl border border-[#E5EAF5] bg-surface px-6 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted active:scale-[0.98]"
        >
          Ver colecciones
        </Link>
      </div>
    </div>
  );
}
