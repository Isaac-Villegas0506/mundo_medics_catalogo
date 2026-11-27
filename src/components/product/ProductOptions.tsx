'use client';

import React from 'react';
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
}: ProductOptionsProps) {
  const isModal = variant === 'modal';

  return (
    <>
      {variants.length > 0 && (
        <div className={isModal ? 'mb-5' : 'mb-7'}>
          <span
            className={`block text-xs font-semibold text-ink-muted ${
              isModal ? 'mb-2.5 dark:text-zinc-400' : 'mb-3'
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
          <div className={`flex flex-wrap ${isModal ? 'gap-2.5' : 'gap-3'}`}>
            {variants.map((v, i) => {
              const hasOwnImage = Boolean(v.image);
              const isActive = i === safeColorIndex;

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
                  className={
                    isModal
                      ? `mm-tap relative size-11 rounded-full border transition-colors ${
                          isActive
                            ? 'border-ink ring-2 ring-ink/20 ring-offset-1 dark:border-white dark:ring-white/20 dark:ring-offset-zinc-900'
                            : 'border-line-strong hover:border-ink-muted dark:border-zinc-700 dark:hover:border-zinc-500'
                        }`
                      : `h-11 w-11 rounded-full border transition-transform hover:scale-110 ${
                          isActive
                            ? 'border-transparent ring-2 ring-ink/25 ring-offset-2'
                            : 'border-line-strong'
                        }`
                  }
                  style={{ background: v.hex }}
                >
                  {isModal && hasOwnImage && (
                    <span
                      className="absolute bottom-0.5 right-0.5 flex size-3 items-center justify-center rounded-full bg-surface shadow-sm"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[9px] text-ink">image</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {sizes && sizes.length > 0 && (
        <div className={isModal ? undefined : 'mb-7'}>
          <div className={`flex items-center justify-between ${isModal ? 'mb-2.5' : 'mb-3'}`}>
            <span
              className={`block text-xs font-semibold text-ink-muted ${
                isModal ? 'dark:text-zinc-400' : ''
              }`}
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
            {sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSelectSize(s)}
                aria-pressed={s === selectedSize}
                className={
                  isModal
                    ? `mm-tap h-11 min-w-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
                        s === selectedSize
                          ? 'bg-ink text-white dark:bg-white dark:text-zinc-900'
                          : 'bg-surface-control text-ink-secondary hover:bg-surface-hover dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`
                    : `min-w-[44px] rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors active:scale-95 md:py-3 ${
                        s === selectedSize
                          ? 'bg-ink text-white shadow-sm'
                          : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'
                      }`
                }
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
