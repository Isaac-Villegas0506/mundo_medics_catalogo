'use client';

import React from 'react';
import Image from 'next/image';
import type { Product } from '@/types/product';
import ProductBadges from '@/components/ui/ProductBadges';
import { normalizeColorVariants } from '@/utils/productColor';

interface ProductCardProps {
  product: Product;
  index: number;
  isFavorite: boolean;
  onToggleFavorite: (e: React.MouseEvent, productId: string) => void;
  onClick: (product: Product) => void;
}

export default function ProductCard({
  product,
  index,
  isFavorite,
  onToggleFavorite,
  onClick,
}: ProductCardProps) {
  const variants = normalizeColorVariants(product);
  const isOutOfStock = product.status === 'Agotado';

  const colorLabel =
    variants.length === 1
      ? variants[0].name
      : variants.length > 1
      ? product.color_name || `${variants.length} colores`
      : product.color_name || '';

  return (
    <article
      className="group flex h-full min-w-0 cursor-pointer flex-col transition-transform duration-200 ease-out active:scale-[0.98]"
      onClick={() => onClick(product)}
    >
      {/* Image Card */}
      <div className="relative mb-3 aspect-[3/4] w-full overflow-hidden rounded-[18px] border border-black/[0.07] bg-surface shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition-shadow duration-300 [@media(hover:hover)]:group-hover:shadow-[0_8px_28px_rgba(0,0,0,0.11)] dark:border-white/[0.07] dark:bg-zinc-800 dark:shadow-[0_2px_10px_rgba(0,0,0,0.3)] [@media(hover:hover)]:dark:group-hover:shadow-[0_8px_28px_rgba(0,0,0,0.4)]">
        {product.image_url ? (
          <Image
            alt={product.name}
            className={`${index < 4 ? 'object-contain' : 'object-contain img-reveal'} ${isOutOfStock ? 'opacity-80' : ''}`}
            src={product.image_url}
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
            preload={index === 0}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            loading={index < 4 ? 'eager' : 'lazy'}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-media dark:bg-zinc-700">
            <span className="text-xs font-medium text-ink-muted dark:text-zinc-400">
              {product.status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
            </span>
          </div>
        )}

        {/* Hover overlay sutil (solo puntero con hover) */}
        <div className="pointer-events-none absolute inset-0 bg-black/[0.04] opacity-0 transition-opacity duration-200 [@media(hover:hover)]:group-hover:opacity-100 dark:bg-white/[0.04]" />

        {/* Badges de disponibilidad y etiquetas */}
        <ProductBadges
          tags={product.tags}
          status={product.status}
          isFeatured={product.is_featured}
          size="sm"
        />

        {/* Favorite button (44x44 mínimo táctil) */}
        <button
          type="button"
          onClick={(e) => onToggleFavorite(e, product.id)}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar producto'}
          aria-pressed={isFavorite}
          className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 shadow-sm transition-transform duration-150 hover:bg-surface active:scale-90 dark:bg-zinc-800/90 dark:hover:bg-zinc-700"
        >
          <span
            className={`material-symbols-outlined text-[18px] transition-colors ${isFavorite ? 'text-heart' : 'text-ink-muted dark:text-zinc-400'}`}
            style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 300" : "'FILL' 0, 'wght' 300" }}
            aria-hidden="true"
          >
            favorite
          </span>
        </button>
      </div>

      {/* Text Content */}
      <div className="flex min-w-0 flex-1 flex-col px-0.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug tracking-[-0.01em] text-ink dark:text-zinc-100 [overflow-wrap:break-word]">
          {product.name}
        </h3>

        {/* Colors */}
        {variants.length > 0 ? (
          <div className="mt-2 flex min-w-0 items-center gap-1">
            {variants.slice(0, 4).map((variant, idx) => (
              <span
                key={`${variant.hex}-${idx}`}
                title={variant.name}
                className="h-3.5 w-3.5 flex-shrink-0 rounded-full border border-black/[0.14] shadow-sm dark:border-white/[0.14]"
                style={{ backgroundColor: variant.hex }}
              />
            ))}
            {variants.length > 4 && (
              <span className="ml-0.5 text-[11px] font-medium text-ink-muted dark:text-zinc-400">
                +{variants.length - 4}
              </span>
            )}
            {colorLabel && (
              <span className="ml-1 truncate text-[11px] font-normal text-ink-muted dark:text-zinc-400">
                {colorLabel}
              </span>
            )}
          </div>
        ) : product.color_name ? (
          <p className="mt-1 truncate text-[11px] font-normal text-ink-muted dark:text-zinc-400">
            {product.color_name}
          </p>
        ) : null}

        {/* Sizes */}
        {product.sizes && product.sizes.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {product.sizes.slice(0, 4).map((size, idx) => (
              <span
                key={idx}
                className="rounded-[5px] border border-line bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-secondary dark:border-white/[0.08] dark:bg-zinc-800 dark:text-zinc-300"
              >
                {size}
              </span>
            ))}
            {product.sizes.length > 4 && (
              <span className="text-[11px] font-medium text-ink-muted dark:text-zinc-400">
                +{product.sizes.length - 4}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
