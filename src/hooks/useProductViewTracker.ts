'use client';

import { useEffect, useRef } from 'react';
import { logProductEvent, type ProductEventSource } from '@/utils/productEvents';

/**
 * Fase 43 / Fase 48 — Registra una «visualización» cuando la tarjeta del
 * producto realmente entra en pantalla, y mide cuánto tiempo permanece visible.
 *
 * Por qué IntersectionObserver y no un efecto de montaje: el catálogo pinta
 * muchas tarjetas de golpe (y las que quedan fuera del viewport no las vio
 * nadie). Contar al montar inflaría las vistas con productos que el visitante
 * nunca miró. Aquí se cuenta una sola vez, cuando al menos la mitad de la
 * tarjeta es visible durante ~1 s.
 *
 * El tiempo visible se acumula mientras la tarjeta está en pantalla y se envía
 * como `metadata.visible_ms` en el evento de vista. Así el panel puede saber
 * qué productos retienen la atención sin contar renders.
 *
 * La deduplicación por sesión vive en `logProductEvent` (30 min por producto),
 * así que un scroll de ida y vuelta no vuelve a sumar.
 */
export function useProductViewTracker(
  productId: string | null | undefined,
  source: ProductEventSource = 'catalog'
) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !productId) return;
    if (typeof IntersectionObserver === 'undefined') {
      // Navegador antiguo: se cuenta al montar, que es lo mejor disponible.
      logProductEvent(productId, 'view', source);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let done = false;
    let visibleSince: number | null = null;
    let visibleMs = 0;

    const flushVisible = () => {
      if (visibleSince !== null) {
        visibleMs += Date.now() - visibleSince;
        visibleSince = null;
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (done) break;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            if (visibleSince === null) visibleSince = Date.now();
            if (timer) continue;
            timer = setTimeout(() => {
              done = true;
              flushVisible();
              logProductEvent(productId, 'view', source, {
                metadata: { visible_ms: Math.round(visibleMs) },
              });
              observer.disconnect();
            }, 1000);
          } else {
            flushVisible();
            if (timer) {
              clearTimeout(timer);
              timer = null;
            }
          }
        }
      },
      { threshold: [0, 0.5, 1] }
    );

    observer.observe(node);
    return () => {
      flushVisible();
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [productId, source]);

  return ref;
}
