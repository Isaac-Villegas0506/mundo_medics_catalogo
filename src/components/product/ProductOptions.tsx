'use client';

import React, { useEffect, useRef } from 'react';
import { isLightHex } from '@/utils/productColor';
import { sortSizes } from '@/utils/catalogConstants';
import type { ColorVariant } from '@/utils/productColor';

interface ProductOptionsProps {
  variants: ColorVariant[];
  safeColorIndex: number;
  selectedColorLabel: string;
  onSelectColor: (index: number) => void;
  sizes?: string[];
  selectedSize: string | null;
  onSelectSize: (size: string) => void;
  onOpenSizeGuide: () => void;
  variant: 'modal' | 'detail';
  /** Mensaje de error cuando falta elegir talla. */
  sizeError?: string | null;
  /** Producto de color único: se muestra la etiqueta en vez de las muestras. */
  singleColor?: boolean;
}

/**
 * Selectores compartidos de color y talla para modal rápido y ficha de producto (Fase 6).
 */
export default function ProductOptions({
  variants,
  safeColorIndex,
  selectedColorLabel,
  onSelectColor,
  sizes,
  selectedSize,
  onSelectSize,
  onOpenSizeGuide,
  variant,
  sizeError,
  singleColor = false,
}: ProductOptionsProps) {
  const isModal = variant === 'modal';
  /* Color único: no hay muestras que elegir, pero el cliente debe ver que la
     prenda viene en un solo color. Se pinta la misma etiqueta que la tarjeta. */
  const showSingleColor = singleColor && variants.length <= 1;

  /* Cuando aparece el aviso de talla pendiente (el cliente pulsó Consultar sin
     elegir talla), se lleva la vista hasta él: en móvil la talla suele quedar
     fuera de pantalla y no se entiende por qué el botón no responde. */
  const sizeSectionRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!sizeError) return;
    const target = errorRef.current ?? sizeSectionRef.current;
    if (!target) return;
    target.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: 'center',
    });
  }, [sizeError]);

  return (
    <>
      {showSingleColor && (
        <div className={isModal ? 'mb-5 md:mb-3 md:flex md:items-center md:gap-3' : 'mb-7'}>
          <span
            className={`block text-xs font-semibold text-ink-muted ${
              isModal ? 'mb-1.5 md:mb-0 dark:text-zinc-400' : 'mb-2'
            }`}
          >
            Color
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCE9FB] px-3 py-1.5 text-[11px] font-semibold leading-none text-ink dark:bg-zinc-800 dark:text-zinc-100">
            <span
              className="material-symbols-outlined text-[15px] text-[#2460DB] dark:text-zinc-300"
              style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
              aria-hidden="true"
            >
              palette
            </span>
            Color único
          </span>
        </div>
      )}
      {variants.length > 1 && (
 <div className={isModal ? 'mb-5' : 'mb-7'}>
 <span
 className={`block text-xs font-semibold text-ink-muted ${
 isModal ? 'mb-1.5 dark:text-zinc-400' : 'mb-2'
 }`}
 >
 Color:{' '}
 <span
 className={
 isModal
 ? 'ml-1 font-normal text-ink dark:text-zinc-200'
 : 'font-normal text-ink'
 }
 >
 {selectedColorLabel || '—'}
 </span>
 </span>
 <div role="group" aria-label="Colores disponibles" className="flex flex-wrap gap-1">
 {variants.map((v, i) => {
 const hasOwnImage = Boolean(v.image);
 const isActive = i === safeColorIndex;
 const light = isLightHex(v.hex);

 return (
 <button
 key={`${v.hex}-${i}`}
 type="button"
 onClick={() => onSelectColor(i)}
 aria-label={
 isModal && hasOwnImage ? `${v.name} (con foto propia)` : `Color ${v.name}`
 }
 aria-pressed={isActive}
 title={v.name}
 className="group/color relative flex size-11 items-center justify-center rounded-full transition-colors hover:bg-surface-control dark:hover:bg-zinc-800"
 >
 <span
 className={`block rounded-full transition-transform duration-150 group-hover/color:scale-110 group-active/color:scale-95 ${
 isActive
 ? 'ring-1 ring-[#2460DB] ring-offset-2 ring-offset-surface dark:ring-zinc-100 dark:ring-offset-zinc-900'
 : light
 ? 'ring-1 ring-black/[0.16] dark:ring-white/[0.28]'
 : ''
 }`}
 style={{
 width: isActive ? 22 : 20,
 height: isActive ? 22 : 20,
 backgroundColor: v.hex,
 }}
 />
 {isModal && hasOwnImage && (
 <span
 className="absolute bottom-1 right-1 flex size-4 items-center justify-center rounded-full bg-surface shadow-sm dark:bg-zinc-900"
 aria-hidden="true"
 >
 <span className="material-symbols-outlined text-[10px] text-ink dark:text-zinc-200">image</span>
 </span>
 )}
 </button>
 );
 })}
 </div>
 </div>
)}
{sizes && sizes.length > 0 && (
        <div
          ref={sizeSectionRef}
          className={`${isModal ? 'mb-6 md:mb-3' : 'mb-7'} ${
            sizeError ? 'rounded-2xl ring-2 ring-danger/35 ring-offset-4 ring-offset-surface' : ''
          }`}
        >
          <div className={`flex items-center justify-between ${isModal ? 'mb-2.5' : 'mb-3'}`}>
            <span
              className={`block text-xs font-semibold ${
                sizeError ? 'text-danger' : 'text-ink-muted'
              } ${isModal ? 'dark:text-zinc-400' : ''}`}
            >
              Talla
            </span>
            <button
              type="button"
              onClick={onOpenSizeGuide}
              className={`text-xs font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink ${
                isModal ? 'dark:text-zinc-400 dark:hover:text-zinc-100' : ''
              }`}
            >
              Guía de tallas
            </button>
          </div>

          <div className={`flex flex-wrap ${isModal ? 'gap-2' : 'gap-2.5'}`}>
            {sortSizes(sizes).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSize(s)}
                aria-pressed={s === selectedSize}
                className={
                  isModal
                    ? `mm-tap h-11 min-w-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
                        s === selectedSize
                          ? 'bg-[#2460DB] text-white dark:bg-white dark:text-zinc-900'
                          : 'bg-surface-control text-ink-secondary hover:bg-surface-hover dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`
                    : `min-w-[44px] rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors active:scale-95 md:py-3 ${
                        s === selectedSize
                          ? 'bg-[#2460DB] text-white shadow-sm'
                          : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'
                      }`
                }
              >
                {s}
              </button>
            ))}
          </div>

          {sizeError && (
            <p
              ref={errorRef}
              role="alert"
              className={`mt-2 flex items-start gap-1.5 text-xs font-medium text-danger ${
                isModal ? '' : 'text-[13px]'
              }`}
            >
              <span className="material-symbols-outlined mt-px text-[15px] shrink-0" aria-hidden="true">
                error
              </span>
              <span>{sizeError}</span>
            </p>
          )}
        </div>
      )}
    </>
  );
}
