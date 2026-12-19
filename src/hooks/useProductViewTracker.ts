'use client';

import { useEffect, useRef } from 'react';
import { logProductEvent, type ProductEventSource } from '@/utils/productEvents';

/**
 * Fase 43 — Registra una «visualización» cuando la tarjeta del producto
 * realmente entra en pantalla.
 *
 * Por qué IntersectionObserver y no un efecto de montaje: el catálogo pinta
 * muchas tarjetas de golpe (y las que quedan fuera del viewport no las vio
 * nadie). Contar al montar inflaría las vistas con productos que el visitante
 * nunca miró. Aquí se cuenta una sola vez, cuando al menos la mitad de la
 * tarjeta es visible durante ~1 s.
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

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (done) break;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            if (timer) continue;
            timer = setTimeout(() => {
              done = true;
              logProductEvent(productId, 'view', source);
              observer.disconnect();
            }, 1000);
          } else if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        }
      },
      { threshold: [0, 0.5, 1] }
    );

    observer.observe(node);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [productId, source]);

  return ref;
}
