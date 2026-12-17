'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useModalDialog } from '@/hooks/useModalDialog';

interface ImageLightboxProps {
  isOpen: boolean;
  images: string[];
  index: number;
  alt: string;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;

/**
 * Visor de imagen a pantalla completa con zoom (Fase 8 / Fase 4).
 *
 * Controles con Pointer Events nativos:
 *   - Doble toque o doble clic: acerca/aleja en ese punto (sin conflicto con onDoubleClick).
 *   - Rueda del ratón: zoom progresivo.
 *   - Dos dedos: pellizcar para acercar/alejar.
 *   - Con zoom activo, arrastrar desplaza la imagen dentro de los límites.
 *   - Sin zoom, deslizar horizontalmente cambia de foto.
 *   - Escape cierra; flechas del teclado cambian de foto.
 */
export default function ImageLightbox(props: ImageLightboxProps) {
  if (!props.isOpen || props.images.length === 0) return null;
  return <ImageLightboxContent {...props} />;
}

function ImageLightboxContent({
  images,
  index,
  alt,
  onClose,
  onIndexChange,
}: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastPinchDist = useRef(0);
  const panStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const lastTapAt = useRef(0);

  const hasMany = images.length > 1;
  const isZoomed = scale > 1.01;
  const safeIndex = index >= 0 && index < images.length ? index : 0;

  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  const changeSlide = useCallback(
    (nextIndex: number) => {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      setIsPanning(false);
      onIndexChange(nextIndex);
    },
    [onIndexChange]
  );

  /* Flechas cambian de imagen; Escape lo gestiona el <dialog> nativo sin cerrar el modal padre. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && hasMany) changeSlide((safeIndex + 1) % images.length);
      if (e.key === 'ArrowLeft' && hasMany) changeSlide((safeIndex - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasMany, safeIndex, images.length, changeSlide]);

  /** Limita el desplazamiento para que la imagen no salga de la pantalla. */
  const clampOffset = useCallback(
    (x: number, y: number, nextScale: number) => {
      const el = containerRef.current;
      if (!el) return { x, y };
      const maxX = (el.clientWidth * (nextScale - 1)) / 2;
      const maxY = (el.clientHeight * (nextScale - 1)) / 2;
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    []
  );

  /** Zoom centrado en un punto concreto de la pantalla. */
  const zoomAtPoint = useCallback(
    (clientX: number, clientY: number, targetScale: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;

      if (targetScale <= 1) {
        setScale(1);
        setOffset({ x: 0, y: 0 });
        return;
      }

      const next = clampOffset(-dx * (targetScale - 1), -dy * (targetScale - 1), targetScale);
      setScale(targetScale);
      setOffset(next);
    },
    [clampOffset]
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      lastPinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
      panStart.current = null;
      swipeStart.current = null;
      setIsPanning(true);
    } else if (pointers.current.size === 1) {
      swipeStart.current = { x: e.clientX, y: e.clientY };
      if (isZoomed) {
        panStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
        setIsPanning(true);
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinchDist.current > 0) {
        const ratio = dist / lastPinchDist.current;
        const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * ratio));
        if (nextScale <= 1.01) {
          setScale(1);
          setOffset({ x: 0, y: 0 });
        } else {
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          zoomAtPoint(mid.x, mid.y, nextScale);
        }
      }
      lastPinchDist.current = dist;
      return;
    }

    if (panStart.current && isZoomed) {
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      const next = clampOffset(panStart.current.ox + dx, panStart.current.oy + dy, scale);
      setOffset(next);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);

    if (pointers.current.size < 2) lastPinchDist.current = 0;

    if (panStart.current) {
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      panStart.current = null;
      setIsPanning(false);

      // Si apenas se movió con zoom activo, permite doble toque para restablecer zoom.
      if (Math.hypot(dx, dy) < 12) {
        const now = Date.now();
        if (now - lastTapAt.current < 300) {
          lastTapAt.current = 0;
          zoomAtPoint(e.clientX, e.clientY, 1);
          return;
        }
        lastTapAt.current = now;
      }
      return;
    }

    setIsPanning(false);

    if (swipeStart.current) {
      const dx = e.clientX - swipeStart.current.x;
      const dy = e.clientY - swipeStart.current.y;
      const moved = Math.hypot(dx, dy);
      swipeStart.current = null;

      if (moved < 12) {
        const now = Date.now();
        if (now - lastTapAt.current < 300) {
          lastTapAt.current = 0;
          zoomAtPoint(e.clientX, e.clientY, isZoomed ? 1 : 2.5);
          return;
        }
        lastTapAt.current = now;
        return;
      }

      if (!isZoomed && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && hasMany) {
        if (dx < 0) changeSlide((safeIndex + 1) % images.length);
        else changeSlide((safeIndex - 1 + images.length) % images.length);
      }
    }
  };

  /* Rueda del ratón: zoom. */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.25 : 0.25;
      const target = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale + delta));
      zoomAtPoint(e.clientX, e.clientY, target);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scale, zoomAtPoint]);

  return (
    <dialog
      {...dialogProps}
      aria-label={`Vista ampliada de ${alt}`}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#0b0b0c] p-0 text-white backdrop:bg-black"
    >
      <div className="flex h-full w-full flex-col md:relative">
        {/* Barra superior: contexto y cierre, fuera del área de la foto. */}
        <div className="shrink-0 border-b border-white/10 pt-safe md:absolute md:inset-x-0 md:top-0 md:z-20 md:border-b-0 md:pt-0">
          <div className="flex h-16 items-center justify-between gap-3 px-4 md:h-[72px] md:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
                Vista ampliada
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-white/90">{alt}</p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar visor"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/15 focus-visible:outline-white active:scale-95"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Lienzo: la foto es la única protagonista. */}
        <div className="relative flex min-h-0 flex-1 bg-[#0b0b0c] p-3 md:p-3">
          {/* Escritorio: la misma foto desenfocada llena los laterales para que
              no queden franjas negras muertas alrededor de una foto vertical. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden overflow-hidden md:block"
          >
            <Image
              src={images[safeIndex]}
              alt=""
              fill
              sizes="100vw"
              quality={75}
              draggable={false}
              className="scale-110 object-cover opacity-30 blur-2xl"
            />
            <div className="absolute inset-0 bg-[#0b0b0c]/55" />
          </div>

          <div
            ref={containerRef}
            className={`relative z-10 h-full w-full touch-none select-none overflow-hidden bg-black/40 md:bg-transparent ${
              isPanning ? 'cursor-grabbing' : isZoomed ? 'cursor-grab' : 'cursor-zoom-in'
            }`}
            onClick={onClose}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ touchAction: isZoomed ? 'none' : 'pan-y' }}
          >
            <div
              className={`absolute inset-0 flex items-center justify-center ${
                isPanning ? '' : 'transition-transform duration-150 ease-out motion-reduce:transition-none'
              }`}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              }}
            >
              <Image
                src={images[safeIndex]}
                alt={`${alt}, imagen ${safeIndex + 1} de ${images.length}`}
                fill
                sizes="100vw"
                quality={90}
                draggable={false}
                onClick={(event) => event.stopPropagation()}
                className="pointer-events-auto select-none object-contain"
              />
            </div>
          </div>
        </div>

        {/* Barra inferior: ayudas discretas y navegación sin tapar la imagen. */}
        <div className="shrink-0 border-t border-white/10 pb-safe md:absolute md:inset-x-0 md:bottom-0 md:z-20 md:border-t-0 md:pb-0">
          <div className="flex h-16 items-center justify-between gap-3 px-4 md:h-[72px] md:px-6">
            <div className="flex min-w-0 items-center gap-2 text-[11px] text-white/45">
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ fontVariationSettings: "'wght' 300" }}
                aria-hidden="true"
              >
                zoom_in
              </span>
              <span className="truncate">Pellizca para acercar</span>
              {isZoomed && (
                <span className="tabular-nums text-white/80">{scale.toFixed(1)}×</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {hasMany && (
                <button
                  type="button"
                  onClick={() => changeSlide((safeIndex - 1 + images.length) % images.length)}
                  aria-label="Imagen anterior"
                  className="flex size-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
              )}
              <span className="min-w-12 text-center text-[11px] font-medium tabular-nums text-white/60">
                {safeIndex + 1} / {images.length}
              </span>
              {hasMany && (
                <button
                  type="button"
                  onClick={() => changeSlide((safeIndex + 1) % images.length)}
                  aria-label="Imagen siguiente"
                  className="flex size-11 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
