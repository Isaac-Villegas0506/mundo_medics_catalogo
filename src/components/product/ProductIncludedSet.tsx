'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { IncludedProductSummary } from '@/types/product';

interface ProductIncludedSetProps {
  expectedCount: number;
  items: IncludedProductSummary[];
  variant: 'modal' | 'detail';
  onItemNavigate?: () => void;
}

/**
 * Listado compartido de prendas incluidas en un "Set Completo" (Fase 6).
 */
export default function ProductIncludedSet({
  expectedCount,
  items,
  variant,
  onItemNavigate,
}: ProductIncludedSetProps) {
  const isModal = variant === 'modal';

  return (
    <div
      className={
        isModal
          ? 'mb-5 border-t border-line-subtle pt-4 md:mb-4 dark:border-zinc-800'
          : 'mb-7 border-t border-line pt-5'
      }
    >
      <div className="mb-3">
        {/* Fase 57 — Mismo lenguaje que «Color» y «Talla»: etiqueta pequeña y
            apagada, con aire arriba. Antes era un h3 grande pegado al bloque
            anterior. */}
        <h3
          className={`text-xs font-semibold text-ink-muted ${
            isModal ? 'dark:text-zinc-400' : ''
          }`}
        >
          Incluye {expectedCount} {expectedCount === 1 ? 'producto' : 'productos'}
        </h3>
      </div>
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className={`group flex items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-line-strong md:gap-3 md:p-4 ${
              isModal ? 'dark:border-zinc-700 dark:bg-zinc-800' : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
              <div
                className={`relative size-16 flex-shrink-0 overflow-hidden rounded-xl bg-surface-subtle md:size-20 ${
                  isModal ? 'dark:bg-zinc-700' : ''
                }`}
              >
                {item.image_url ? (
                  <Image
                    src={item.image_url}
                    alt={item.name}
                    fill
                    className={`${isModal ? 'img-reveal ' : ''}object-cover`}
                    sizes="80px"
                  />
                ) : (
                  <span
                    className="material-symbols-outlined flex h-full w-full items-center justify-center text-[20px] text-ink-subtle"
                    aria-hidden="true"
                  >
                    image
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col pr-1">
                <span
                  className={`line-clamp-2 text-[13px] font-semibold leading-snug text-ink md:text-sm ${
                    isModal ? 'dark:text-zinc-100' : ''
                  }`}
                >
                  {item.name}
                </span>
                {item.color_name && (
                  <span
                    className={`mt-1 text-[11px] text-ink-muted ${
                      isModal ? 'dark:text-zinc-400' : ''
                    }`}
                  >
                    {item.color_name}
                  </span>
                )}
              </div>
            </div>
            <Link
 href={`/product?id=${item.id}`}
 onClick={onItemNavigate}
 aria-label={`Ver producto ${item.name}`}
 className={`flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-line bg-surface text-ink transition-colors hover:bg-surface-control focus-visible:outline-offset-2 sm:w-auto sm:justify-between sm:px-3.5 ${
 isModal
 ? 'dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800'
 : 'dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800'
 }`}
>
 <span className="hidden text-[11px] font-semibold sm:inline">Ver producto</span>
 <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
 chevron_right
 </span>
</Link>
          </div>
        ))}
        {expectedCount > 0 && items.length === 0 ? (
          <p
            className={`text-sm italic text-ink-muted ${
              isModal ? 'dark:text-zinc-400' : ''
            }`}
          >
            Cargando productos incluidos...
          </p>
        ) : null}
      </div>
    </div>
  );
}
