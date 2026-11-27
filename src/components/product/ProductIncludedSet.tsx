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
    <div className={isModal ? 'mb-5' : 'mb-7'}>
      <h3
        className={`mb-4 text-[15px] font-semibold text-ink ${
          isModal ? 'dark:text-zinc-100' : ''
        }`}
      >
        Incluye {expectedCount} productos
      </h3>
      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <div
            key={item.id}
            className={`group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm transition-shadow hover:shadow-md md:p-4 ${
              isModal ? 'dark:border-zinc-700 dark:bg-zinc-800' : ''
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
              <div
                className={`relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-canvas md:h-20 md:w-20 ${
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
                  className={`truncate text-sm font-semibold leading-tight text-ink md:text-base ${
                    isModal ? 'dark:text-zinc-100' : ''
                  }`}
                >
                  {item.name}
                </span>
                {item.color_name && (
                  <span
                    className={`mt-1 truncate text-xs text-ink-muted ${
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
              className={`flex-shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-ink-secondary active:scale-95 ${
                isModal ? 'dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200' : ''
              }`}
            >
              {isModal ? 'Ver' : 'Ver producto'}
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
