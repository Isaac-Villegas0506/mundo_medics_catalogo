'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reemplazo de `<Reorder>` de framer-motion (Fase 10, corregido en Fase 34).
 *
 * Permite reordenar arrastrando, con Pointer Events nativos y sin
 * dependencias. Mantiene la misma forma de uso que el original:
 *
 *   <ReorderGroup values={items} onReorder={setItems} className="flex flex-col">
 *     {items.map(item => (
 *       <ReorderItem key={item.id} value={item}>...contenido...</ReorderItem>
 *     ))}
 *   </ReorderGroup>
 *
 * Correcciones de la Fase 34:
 *   - El arrastre se identifica por el ELEMENTO DOM que se pulsó, no por la
 *     identidad del objeto `value`. Antes la galería del producto crea objetos
 *     nuevos (`{ url, i }`) en cada render y el arrastre se rompía.
 *   - El índice de destino se calcula comparando con la posición real de cada
 *     tarjeta (sirve para listas verticales, horizontales y galerías con salto
 *     de línea). Antes se dividía por una altura fija y `axis="x"` se ignoraba.
 */

const ReorderContext = React.createContext<{
  draggingEl: HTMLElement | null;
  startDrag: (el: HTMLElement, e: React.PointerEvent) => void;
}>({ draggingEl: null, startDrag: () => {} });

interface ReorderGroupProps<T> {
  values: T[];
  onReorder: (values: T[]) => void;
  className?: string;
  axis?: 'y' | 'x';
  children: React.ReactNode;
}

export function ReorderGroup<T>({
  values,
  onReorder,
  className = '',
  children,
}: ReorderGroupProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const valuesRef = useRef(values);
  const dragElRef = useRef<HTMLElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [draggingEl, setDraggingEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const getItems = useCallback((): HTMLElement[] => {
    const el = containerRef.current;
    if (!el) return [];
    return Array.from(el.querySelectorAll<HTMLElement>('[data-reorder-item]'));
  }, []);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      if (pointerIdRef.current !== e.pointerId) return;
      const dragged = dragElRef.current;
      if (!dragged) return;

      const items = getItems();
      if (items.length < 2) return;

      // Índice cuya tarjeta está más cerca del puntero (distancia al centro).
      let target = 0;
      let best = Number.POSITIVE_INFINITY;
      items.forEach((item, idx) => {
        const r = item.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (d < best) {
          best = d;
          target = idx;
        }
      });

      const from = items.indexOf(dragged);
      if (from === -1 || target === from) return;

      const current = valuesRef.current;
      if (from >= current.length || target >= current.length) return;

      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      // Se actualiza la referencia ya para que los siguientes movimientos
      // partan del orden nuevo (el render llega un instante después).
      valuesRef.current = next;
      onReorder(next);
    },
    [getItems, onReorder]
  );

  const endDrag = useCallback(() => {
    pointerIdRef.current = null;
    dragElRef.current = null;
    setDraggingEl(null);
  }, []);

  useEffect(() => {
    if (!draggingEl) return;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, [draggingEl, onPointerMove, endDrag]);

  const startDrag = useCallback((el: HTMLElement, e: React.PointerEvent) => {
    pointerIdRef.current = e.pointerId;
    dragElRef.current = el;
    setDraggingEl(el);
  }, []);

  return (
    <div ref={containerRef} className={className} aria-busy={draggingEl ? true : undefined}>
      <ReorderContext.Provider value={{ draggingEl, startDrag }}>
        {children}
      </ReorderContext.Provider>
    </div>
  );
}

interface ReorderItemProps {
  value: unknown;
  className?: string;
  children: React.ReactNode;
}

/** Fila reordenable: añade el manejador de arrastre y el resaltado. */
export function ReorderItem({ value, className = '', children }: ReorderItemProps) {
  const { startDrag, draggingEl } = React.useContext(ReorderContext);
  const ref = useRef<HTMLDivElement>(null);
  // `value` se conserva en la firma por compatibilidad con las páginas.
  void value;
  const isDragging = draggingEl !== null && draggingEl === ref.current;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // No iniciar arrastre al pulsar un control interactivo.
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea, [role="button"]')) return;
    if (!ref.current) return;
    startDrag(ref.current, e);
  };

  return (
    <div
      ref={ref}
      data-reorder-item=""
      className={`${className} ${isDragging ? 'relative z-10 opacity-80 ring-2 ring-[#1a1a1a]/25' : ''}`}
      onPointerDown={onPointerDown}
      style={{ touchAction: 'pan-y' }}
    >
      {children}
    </div>
  );
}
