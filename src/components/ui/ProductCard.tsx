'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import type { Product } from '@/types/product';
import ProductBadges from '@/components/ui/ProductBadges';
import {
  normalizeColorVariants,
  isLightHex,
  isSingleColorProduct,
  SINGLE_COLOR_TAG,
} from '@/utils/productColor';

/** Selección hecha en la tarjeta que se conserva al abrir la ficha. */
export interface ProductCardSelection {
  size?: string | null;
  /** Índice dentro de las variantes normalizadas del producto. */
  colorIndex?: number;
}

interface ProductCardProps {
  product: Product;
  index: number;
  isFavorite: boolean;
  onToggleFavorite: (e: React.MouseEvent, productId: string) => void;
  onClick: (product: Product, selection?: ProductCardSelection) => void;
  /**
   * `catalog` (por defecto): composición centrada y simétrica del catálogo.
   * `compact`: la tarjeta anterior, que se conserva para los productos
   * relacionados dentro del modal de detalles.
   */
  variant?: 'catalog' | 'compact';
}

/** Etiquetas antiguas de género que ya no se pintan como badge. */
const LEGACY_GENDER_TAGS = ['Varón', 'Hombre', 'Mujer', 'Unisex'] as const;

/**
 * Colores de género originales del catálogo: rosa para Mujer, azul para Hombre.
 * El valor sale de `product.audience` (clasificación real), no de `tags`.
 */
const GENDER_STYLES: Record<string, string> = {
  Mujer: 'bg-rose-soft text-rose border-rose/20',
  Hombre: 'bg-sky-soft text-sky border-sky/20',
  Unisex: 'bg-surface-muted text-ink-secondary border-line',
};

const MAX_COLORS = 4;
const MAX_SIZES = 4;

/**
 * Tarjeta de producto del catálogo.
 *
 * Composición centrada: foto protagonista, género arriba a la izquierda,
 * favorito arriba a la derecha, nombre, muestras de color y tallas, todos
 * alineados sobre el mismo eje vertical. El color tiene estado real: al
 * elegir una muestra se actualiza la foto sin abrir el modal.
 */
export default function ProductCard(props: ProductCardProps) {
  if (props.variant === 'compact') return <CompactProductCard {...props} />;
  return <CatalogProductCard {...props} />;
}

function CatalogProductCard({
  product,
  index,
  isFavorite,
  onToggleFavorite,
  onClick,
}: ProductCardProps) {
  const variants = normalizeColorVariants(product);
  const [colorIndex, setColorIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);

  const safeColorIndex = Math.min(colorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants[safeColorIndex];
  const displayImage = selectedVariant?.image || product.image_url;
  const selectedColorLabel = selectedVariant?.name || product.color_name || '';
  const isOutOfStock = product.status === 'Agotado';

  /* El público objetivo es una clasificación (`audience`), no una etiqueta.
     Se cae a las etiquetas antiguas solo si el producto aún no tiene audience. */
  const legacyGender = (product.tags || []).find((tag) =>
    (LEGACY_GENDER_TAGS as readonly string[]).includes(tag)
  );
  const gender =
    product.audience || (legacyGender === 'Varón' ? 'Hombre' : legacyGender) || null;

  const sizes = product.sizes || [];
  const shownSizes = sizes.slice(0, MAX_SIZES);
  const extraSizes = sizes.length - shownSizes.length;
  const shownColors = variants.slice(0, MAX_COLORS);
  const extraColors = variants.length - shownColors.length;

  /* Color único: la marca explícita del admin o un producto con una sola
     variante real. En ambos casos se muestra la etiqueta y nunca círculos. */
  const singleColor = isSingleColorProduct(product) || variants.length === 1;
  const showColorCircles = !singleColor && variants.length > 1;

  return (
    <article className="group flex h-full min-w-0 flex-col rounded-[26px] bg-white p-2.5 shadow-[0_8px_26px_rgba(16,36,77,0.07)] ring-1 ring-line/70 transition-shadow duration-300 [@media(hover:hover)]:hover:shadow-[0_12px_32px_rgba(16,36,77,0.10)] dark:bg-zinc-900 dark:ring-white/[0.08] md:p-3">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[20px] bg-surface-subtle dark:bg-zinc-800">
        <button
          type="button"
          onClick={() => onClick(product, { size: selectedSize, colorIndex: safeColorIndex })}
          aria-label={`Ver ${product.name}${selectedColorLabel ? `, color ${selectedColorLabel}` : ''}`}
          className="absolute inset-0 z-0 cursor-zoom-in overflow-hidden rounded-[20px] focus-visible:outline-offset-[-4px]"
        >
          {displayImage ? (
            <Image
              key={displayImage}
              alt={selectedColorLabel ? `${product.name} en ${selectedColorLabel}` : product.name}
              src={displayImage}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              quality={90}
              preload={index === 0}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              loading={index < 4 ? 'eager' : 'lazy'}
              className={[
                'mm-fade-in object-cover object-center transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none',
                '[@media(hover:hover)]:group-hover:scale-[1.03]',
                isOutOfStock ? 'opacity-80' : '',
              ].join(' ')}
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center bg-surface-media text-xs font-medium text-ink-muted dark:bg-zinc-700 dark:text-zinc-400">
              {product.status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
            </span>
          )}
        </button>

        {gender && GENDER_STYLES[gender] && (
          <span
            className={`pointer-events-none absolute left-2.5 top-2.5 z-20 rounded-full border px-3 py-1 text-[11px] font-bold leading-none ${GENDER_STYLES[gender]}`}
          >
            {gender}
          </span>
        )}

        <ProductBadges
          tags={[]}
          status={product.status}
          isFeatured={product.is_featured}
          size="sm"
          max={1}
          direction="row"
          className="bottom-2 left-2 right-2"
        />

        <button
          type="button"
          onClick={(event) => onToggleFavorite(event, product.id)}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar producto'}
          aria-pressed={isFavorite}
          className="absolute right-2 top-2 z-20 flex size-10 items-center justify-center rounded-full transition-transform active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2460DB]"
        >
          <span
            className={[
              'flex size-9 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(16,36,77,0.12)] transition-colors dark:bg-zinc-900',
              isFavorite ? 'text-heart' : 'text-[#2460DB] dark:text-zinc-200',
            ].join(' ')}
          >
            <span
              key={isFavorite ? 'on' : 'off'}
              className={`material-symbols-outlined mm-in-pop text-[18px] ${isFavorite ? 'text-heart' : ''}`}
              style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 400" }}
              aria-hidden="true"
            >
              favorite
            </span>
          </span>
        </button>
      </div>

      {/* Bloque inferior: nombre centrado, color y tallas sobre el mismo eje */}
      <div className="mt-3 flex min-w-0 flex-1 flex-col items-center px-0.5 pb-1 text-center">
        <button
          type="button"
          onClick={() => onClick(product, { size: selectedSize, colorIndex: safeColorIndex })}
          className="flex min-h-[2.8em] w-full items-start justify-center rounded-sm focus-visible:outline-offset-2"
        >
          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug tracking-[-0.01em] text-ink [overflow-wrap:break-word] md:text-base dark:text-zinc-100">
            {product.name}
          </h3>
        </button>

        {/* Altura reservada para que todas las tarjetas queden alineadas */}
        <div className="mt-2 flex min-h-[30px] w-full items-center justify-center">
          {singleColor && (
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
          )}

          {showColorCircles && (
            <div
              role="group"
              aria-label="Colores disponibles"
              className="flex items-center justify-center gap-1.5"
            >
              {shownColors.map((variant, idx) => {
                const active = idx === safeColorIndex;
                const light = isLightHex(variant.hex);
                return (
                  <button
                    key={`${variant.hex}-${idx}`}
                    type="button"
                    onClick={() => setColorIndex(idx)}
                    aria-label={`Mostrar color ${variant.name}`}
                    aria-pressed={active}
                    title={variant.name}
                    className="group/color flex size-8 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2460DB]"
                  >
                    <span
                      className={`block size-[18px] rounded-full transition-transform duration-150 group-hover/color:scale-110 group-active/color:scale-95 ${
                        active
                          ? 'ring-2 ring-[#2460DB] ring-offset-2 ring-offset-white dark:ring-zinc-100 dark:ring-offset-zinc-900'
                          : light
                            ? 'ring-1 ring-black/[0.14] dark:ring-white/[0.28]'
                            : ''
                      }`}
                      style={{ backgroundColor: variant.hex }}
                    />
                  </button>
                );
              })}
              {extraColors > 0 && (
                <span className="text-[10px] font-semibold tabular-nums leading-none text-ink-subtle">
                  +{extraColors}
                </span>
              )}
            </div>
          )}
        </div>

        {sizes.length > 0 && (
          <div className="mt-1.5 w-full">
            <p className="mb-1.5 text-left text-[11px] font-semibold leading-none text-ink">
              Tallas disponibles:
            </p>
            <div
              role="group"
              aria-label="Tallas disponibles"
              className="flex flex-wrap items-center justify-start gap-1 sm:gap-1.5"
            >
              {shownSizes.map((size) => {
                const active = size === selectedSize;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(active ? null : size)}
                    aria-pressed={active}
                    aria-label={`Talla ${size}`}
                    className={`min-h-8 min-w-0 flex-1 basis-0 rounded-xl border px-1 text-[11px] font-semibold leading-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2460DB] sm:min-h-9 sm:min-w-9 sm:basis-auto sm:px-2 sm:text-[12px] ${
                      active
                        ? 'border-[#2460DB] bg-[#2460DB] text-white dark:border-white dark:bg-white dark:text-zinc-900'
                        : 'border-[#DCE3F0] bg-white text-ink hover:border-[#C3CCDC] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
              {extraSizes > 0 && (
                <span className="text-[10px] font-semibold tabular-nums leading-none text-ink-subtle">
                  +{extraSizes}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * Tarjeta anterior, intacta. Se usa en los productos relacionados del modal
 * de detalles, que no forma parte de este rediseño.
 */
function CompactProductCard({
  product,
  index,
  isFavorite,
  onToggleFavorite,
  onClick,
}: ProductCardProps) {
  const variants = normalizeColorVariants(product);
  const [colorIndex, setColorIndex] = useState(0);
  const safeColorIndex = Math.min(colorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants[safeColorIndex];
  const displayImage = selectedVariant?.image || product.image_url;
  const selectedColorLabel = selectedVariant?.name || product.color_name || '';
  const isOutOfStock = product.status === 'Agotado';

  return (
    <article className="group flex h-full min-w-0 flex-col">
      <div className="relative mb-3 aspect-[3/4] w-full overflow-hidden rounded-[20px] bg-surface-subtle ring-1 ring-line/80 dark:bg-zinc-800 dark:ring-white/[0.08]">
        <button
          type="button"
          onClick={() => onClick(product)}
          aria-label={`Ver ${product.name}${selectedColorLabel ? `, color ${selectedColorLabel}` : ''}`}
          className="absolute inset-0 z-0 cursor-zoom-in overflow-hidden rounded-2xl focus-visible:outline-offset-[-4px]"
        >
          {displayImage ? (
            <Image
              key={displayImage}
              alt={selectedColorLabel ? `${product.name} en ${selectedColorLabel}` : product.name}
              src={displayImage}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              quality={90}
              preload={index === 0}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              loading={index < 4 ? 'eager' : 'lazy'}
              className={[
                'mm-fade-in object-cover object-[center_32%] transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none',
                '[@media(hover:hover)]:group-hover:scale-[1.025]',
                isOutOfStock ? 'opacity-80' : '',
              ].join(' ')}
            />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center bg-surface-media text-xs font-medium text-ink-muted dark:bg-zinc-700 dark:text-zinc-400">
              {product.status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
            </span>
          )}
        </button>

        <ProductBadges
          tags={(product.tags || []).filter(
            (tag) =>
              !(LEGACY_GENDER_TAGS as readonly string[]).includes(tag) &&
              tag !== SINGLE_COLOR_TAG
          )}
          status={product.status}
          isFeatured={product.is_featured}
          size="sm"
          max={2}
          className="left-2 top-2"
        />

        <button
          type="button"
          onClick={(event) => onToggleFavorite(event, product.id)}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar producto'}
          aria-pressed={isFavorite}
          className="absolute right-1 top-1 z-20 flex size-11 items-center justify-center rounded-full transition-transform active:scale-90"
        >
          <span
            className={[
              'flex size-8 items-center justify-center rounded-full bg-surface/85 shadow-sm backdrop-blur-sm transition-colors dark:bg-zinc-900/80',
              isFavorite ? 'text-heart' : 'text-ink-secondary dark:text-zinc-300',
            ].join(' ')}
          >
            <span
              key={isFavorite ? 'on' : 'off'}
              className={`material-symbols-outlined mm-in-pop text-[16px] ${isFavorite ? 'text-heart' : ''}`}
              style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 300" }}
              aria-hidden="true"
            >
              favorite
            </span>
          </span>
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => onClick(product)}
            className="min-w-0 flex-1 rounded-sm text-left focus-visible:outline-offset-2"
          >
            <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug tracking-[-0.015em] text-ink [overflow-wrap:break-word] md:text-sm dark:text-zinc-100">
              {product.name}
            </h3>
          </button>
          <span
            className="mt-0.5 max-w-[45%] shrink-0 truncate text-right text-[11px] font-medium leading-tight text-ink-muted dark:text-zinc-400"
            aria-live="polite"
          >
            {selectedColorLabel}
          </span>
        </div>

        {(variants.length > 0 || (product.sizes && product.sizes.length > 0)) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            {variants.length > 1 && (
              <div role="group" aria-label="Colores disponibles" className="flex items-center gap-1">
                {variants.slice(0, 3).map((variant, idx) => {
                  const active = idx === safeColorIndex;
                  const light = isLightHex(variant.hex);
                  return (
                    <button
                      key={`${variant.hex}-${idx}`}
                      type="button"
                      onClick={() => setColorIndex(idx)}
                      aria-label={`Mostrar color ${variant.name}`}
                      aria-pressed={active}
                      title={variant.name}
                      className="group/color flex size-8 items-center justify-center rounded-full transition-colors hover:bg-surface-control dark:hover:bg-zinc-800"
                    >
                      <span
                        className={`block rounded-full transition-transform duration-150 group-hover/color:scale-110 group-active/color:scale-95 ${
                          active
                            ? 'ring-1 ring-[#2460DB] ring-offset-2 ring-offset-surface dark:ring-zinc-100 dark:ring-offset-zinc-900'
                            : light
                              ? 'ring-1 ring-black/[0.14] dark:ring-white/[0.28]'
                              : ''
                        }`}
                        style={{
                          width: active ? 18 : 16,
                          height: active ? 18 : 16,
                          backgroundColor: variant.hex,
                        }}
                      />
                    </button>
                  );
                })}
                {variants.length > 3 && (
                  <span className="ml-0.5 text-[10px] font-medium tabular-nums text-ink-subtle">
                    +{variants.length - 3}
                  </span>
                )}
              </div>
            )}

            {product.sizes && product.sizes.length > 0 && (
              <div
                role="group"
                aria-label="Tallas disponibles"
                className="inline-flex h-6 min-w-0 items-stretch divide-x divide-line/80 overflow-hidden rounded-md border border-line/90 bg-surface text-[10px] font-medium leading-none text-ink-muted dark:divide-white/10 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-400"
              >
                {product.sizes.slice(0, 2).map((size, idx) => (
                  <span key={idx} className="flex items-center px-1.5">
                    {size}
                  </span>
                ))}
                {product.sizes.length > 2 && (
                  <span className="flex items-center px-1.5 tabular-nums text-ink-subtle">
                    +{product.sizes.length - 2}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
