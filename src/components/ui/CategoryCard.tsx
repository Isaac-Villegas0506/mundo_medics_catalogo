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
      className="group relative aspect-[3/4] md:aspect-[4/5] w-full min-w-0 overflow-hidden rounded-[24px] border border-black/5 shadow-[0_4px_16px_rgba(0,0,0,0.03)] transition-transform duration-200 active:scale-[0.97]"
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

      {/* Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 transition-opacity [@media(hover:hover)]:group-hover:opacity-90" />

      {/* Category Name */}
      <div className="absolute bottom-0 left-0 right-0 z-10 flex flex-col items-start p-5 text-left">
        <span className="text-[18px] font-semibold tracking-tight text-white drop-shadow-sm [overflow-wrap:break-word]">
          {category.name}
        </span>
        <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-white/90 transition-[opacity,transform] duration-300 [@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100">
          Explorar <span className="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>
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
