'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

interface UseDragToCloseOptions {
  onClose: () => void;
  /** Distancia mínima en px hacia abajo para disparar el cierre. */
  distanceThreshold?: number;
  /** Velocidad mínima en px/ms para disparar cierre rápido. */
  velocityThreshold?: number;
}

/**
 * Arrastre vertical con Pointer Events para hojas inferiores móviles.
 * Devuelve desplazamiento actual (`dragY`), estado de retorno (`settling`)
 * y `onDragStart` para el asa.
 */
export function useDragToClose({
  onClose,
  distanceThreshold = 80,
  velocityThreshold = 0.35,
}: UseDragToCloseOptions) {
  const [dragY, setDragY] = useState(0);
  const [settling, setSettling] = useState(false);
  const dragState = useRef<{ startY: number; startAt: number; lastDy: number } | null>(null);

  const resetDrag = useCallback(() => {
    dragState.current = null;
    setDragY(0);
    setSettling(false);
  }, []);

  const onDragStart = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragState.current = { startY: e.clientY, startAt: Date.now(), lastDy: 0 };
    setSettling(false);
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragState.current) return;
      const dy = Math.max(0, e.clientY - dragState.current.startY);
      dragState.current.lastDy = dy;
      setDragY(dy);
    };

    const onUp = () => {
      const state = dragState.current;
      if (!state) return;
      dragState.current = null;

      const elapsed = Math.max(Date.now() - state.startAt, 1);
      const distance = state.lastDy;
      const velocity = distance / elapsed;

      if (distance > distanceThreshold || velocity > velocityThreshold) {
        setSettling(false);
        onClose();
        return;
      }

      setSettling(true);
      setDragY(0);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [distanceThreshold, velocityThreshold, onClose]);

  return { dragY, settling, onDragStart, resetDrag };
}
