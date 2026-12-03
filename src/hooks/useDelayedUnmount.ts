'use client';

import { useEffect, useState } from 'react';

/**
 * Reemplazo ligero de `AnimatePresence` (Fase 10).
 *
 * `AnimatePresence` mantenía el nodo montado mientras corría la animación de
 * salida. Sin framer-motion, este hook hace lo mismo con CSS:
 *
 *   1. Cuando `open` pasa a false, marca `isLeaving`.
 *   2. El componente aplica la clase de salida (`.mm-out-*`).
 *   3. Al terminar `ms`, el nodo se desmonta de verdad.
 *
 * Devuelve `shouldRender` (montar o no) e `isLeaving` (qué clase usar).
 *
 * Ejemplo:
 *   const { shouldRender, isLeaving } = useDelayedUnmount(open, 240);
 *   if (!shouldRender) return null;
 *   <div className={isLeaving ? 'mm-out-sheet' : 'mm-in-sheet'} />
 */
export function useDelayedUnmount(open: boolean, durationMs = 220) {
  const [keepingMounted, setKeepingMounted] = useState(open);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => setKeepingMounted(true), 0);
      return () => clearTimeout(id);
    }

    const timer = setTimeout(() => setKeepingMounted(false), durationMs);
    return () => clearTimeout(timer);
  }, [open, durationMs]);

  return {
    shouldRender: open || keepingMounted,
    isLeaving: !open && keepingMounted,
  };
}
