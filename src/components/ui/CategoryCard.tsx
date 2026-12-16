'use client';

import React, { useState, useEffect, useTransition } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ClothingIcon } from '@/components/ui/ClothingIcon';

interface CategoryCardProps {
  category: {
    id: string;
    name: string;
    image_url: string | null;
  };
  /** Ruta del catálogo propio de esta categoría. */
  href: string;
  /** Posición: las dos primeras imágenes se precargan (son el LCP). */
  index: number;
}

/**
 * Tarjeta del directorio de categorías.
 *
 * Reproduce la referencia visual: tarjeta blanca de esquinas muy redondeadas,
 * fotografía circular sobre fondo azul muy claro y nombre centrado debajo.
 */
export default function CategoryCard({ category, href, index }: CategoryCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const isLoading = loadingId === category.id || (isPending && loadingId === category.id);

  const handleClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;

    e.preventDefault();
    setLoadingId(category.id);

    startTransition(() => {
      router.push(href);
    });
  };

  useEffect(() => {
    if (!isPending && loadingId) {
      const t = setTimeout(() => setLoadingId(null), 2000);
      return () => clearTimeout(t);
    }
  }, [isPending, loadingId]);

  return (
    <Link
      href={href}
      prefetch
      onClick={handleClick}
      aria-busy={isLoading}
      className="group relative flex w-full min-w-0 flex-col items-center rounded-[26px] bg-surface px-3 pb-4 pt-4 shadow-[0_6px_20px_rgba(24,55,110,0.07)] transition-[transform,box-shadow] duration-150 ease-out active:scale-[0.98] active:shadow-[0_2px_10px_rgba(24,55,110,0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] dark:bg-zinc-800 sm:px-5 sm:pb-5 sm:pt-5"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-full bg-[#E8F0FF]">
        {category.image_url ? (
          <Image
            src={category.image_url}
            alt={category.name}
            fill
            sizes="(max-width: 768px) 45vw, 220px"
            preload={index < 2}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            loading={index < 6 ? 'eager' : 'lazy'}
            className="object-contain transition-transform duration-300 [@media(hover:hover)]:group-hover:scale-[1.04]"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <ClothingIcon name={category.name} className="h-[46%] w-[46%] text-ink-subtle" />
          </div>
        )}
      </div>

      <span className="mt-3 w-full text-balance text-center text-[15px] font-semibold leading-tight text-ink dark:text-zinc-100 sm:text-base">
        {category.name}
      </span>

      {/* Indicador de carga */}
      {isLoading && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[26px] bg-black/45 backdrop-blur-[1px]"
          role="status"
          aria-live="polite"
        >
          <span
            className="h-7 w-7 animate-spin rounded-full border-2 border-white/40 border-t-white"
            aria-hidden="true"
          />
          <span className="text-[11px] font-medium text-white/95">Abriendo…</span>
        </div>
      )}
    </Link>
  );
}
