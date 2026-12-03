'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { callPublicRpc } from '@/utils/supabase/publicRest';

/**
 * Fase 33 / Fase 2 — Registro ligero de visitas a la tienda pública.
 *
 * Usa `callPublicRpc` (fetch REST con `keepalive`) diferido tras el primer pintado
 * (`requestIdleCallback` / timeout) en lugar de importar `@supabase/supabase-js` (~261 KB),
 * liberando el bundle inicial y la hidratación crítica (LCP / INP) de todas las rutas públicas.
 */
export default function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;

    // No se registran las rutas del panel ni las de API.
    if (pathname.startsWith('/admin') || pathname.startsWith('/api')) return;

    const key = `pv:${pathname}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // Sin sessionStorage se registra igualmente: mejor contar de más que nada.
    }

    const send = () => {
      void callPublicRpc('log_page_view', { p_path: pathname });
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(send, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }

    const timer = setTimeout(send, 1200);
    return () => clearTimeout(timer);
  }, [pathname]);

  return null;
}
