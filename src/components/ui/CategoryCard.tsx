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
  /** Posición: las dos primeras imágenes se precargan (son el LCP). */
  index: number;
}

/**
 * Fase 12 / Fase 3 — Tarjeta de categoría con tokens visuales y feedback inmediato.
 */
export default function CategoryCard({ category, index }: CategoryCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const isLoading = loadingId === category.id || (isPending && loadingId === category.id);

  const handleClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;

    e.preventDefault();
    setLoadingId(category.id);

    const href = `/?category=${encodeURIComponent(category.name)}`;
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
      href={`/?category=${encodeURIComponent(category.name)}`}
      prefetch
      onClick={handleClick}
      aria-busy={isLoading}
      className="group relative aspect-[3/4] w-full min-w-0 overflow-hidden rounded-[20px] border border-line/70 bg-surface-media shadow-[0_2px_10px_rgba(26,26,26,0.04)] transition-transform duration-200 active:scale-[0.97] md:aspect-[4/5] dark:border-white/10 dark:bg-zinc-800 dark:shadow-[0_2px_10px_rgba(0,0,0,0.3)]"
    >
      {category.image_url ? (
        <Image
          src={category.image_url}
          alt={category.name}
          fill
          sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
          preload={index < 2}
          fetchPriority={index === 0 ? 'high' : 'auto'}
          loading={index < 4 ? 'eager' : 'lazy'}
          className="bg-surface object-cover transition-transform duration-700 [@media(hover:hover)]:group-hover:scale-105"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-skeleton transition-transform duration-700 [@media(hover:hover)]:group-hover:scale-105">
          <ClothingIcon name={category.name} className="h-[50px] w-[50px] text-ink-subtle" />
        </div>
      )}

      {/* Placa inferior translúcida: nombre legible sin degradados */}
      <div className="absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-2 rounded-(--radius) border border-white/55 bg-surface/88 px-3 py-2 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/85">
        <span className="min-w-0 truncate text-[12.5px] font-semibold leading-tight tracking-[-0.01em] text-ink dark:text-zinc-100">
          {category.name}
        </span>
        <span
          className="material-symbols-outlined shrink-0 text-[16px] text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 dark:text-zinc-300"
          style={{ fontVariationSettings: "'wght' 300" }}
          aria-hidden="true"
        >
          arrow_forward
        </span>
      </div>

      {/* Indicador de carga */}
      {isLoading && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/45 backdrop-blur-[1px]"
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
