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
import { sortSizes } from '@/utils/catalogConstants';
import { useProductViewTracker } from '@/hooks/useProductViewTracker';
import { logProductEvent, type ProductEventSource } from '@/utils/productEvents';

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
  /**
   * Fase 43: origen que se guarda con la visualización (catálogo, búsqueda,
   * categoría, favoritos, relacionados…). La vista se cuenta cuando la tarjeta
   * entra en pantalla, no al montar.
   */
  source?: ProductEventSource;
}

/** Etiquetas antiguas de género que ya no se pintan como badge. */
const LEGACY_GENDER_TAGS = ['Varón', 'Hombre', 'Mujer', 'Unisex'] as const;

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
  source = 'catalog',
}: ProductCardProps) {
  const viewRef = useProductViewTracker(product.id, source);
  const variants = normalizeColorVariants(product);
  const [colorIndex, setColorIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);

  /* Fase 48 — Clic en la tarjeta: se registra una vez por apertura. El modal
     registra aparte `modal_open`; aquí solo se anota la intención de clic. */
  const handleOpen = () => {
    logProductEvent(product.id, 'card_click', source);
    onClick(product, { size: selectedSize, colorIndex: safeColorIndex });
  };

  const safeColorIndex = Math.min(colorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants[safeColorIndex];
  const displayImage = selectedVariant?.image || product.image_url;
  const selectedColorLabel = selectedVariant?.name || product.color_name || '';
  const isOutOfStock = product.status === 'Agotado';

  /* El público objetivo ya no se pinta como etiqueta en la tarjeta: la foto
     de la modelo lo muestra. Se conserva el filtro por género en el catálogo. */

  const sizes = sortSizes(product.sizes);
  const shownSizes = sizes.slice(0, MAX_SIZES);
  const extraSizes = sizes.length - shownSizes.length;
  const shownColors = variants.slice(0, MAX_COLORS);
  const extraColors = variants.length - shownColors.length;

  /* Color único: la marca explícita del admin o un producto con una sola
     variante real. En ambos casos se muestra la etiqueta y nunca círculos. */
  const singleColor = isSingleColorProduct(product) || variants.length === 1;
  const showColorCircles = !singleColor && variants.length > 1;

  return (
    <article
      ref={viewRef}
      className="group flex h-full min-w-0 flex-col overflow-hidden bg-white p-2.5 shadow-[0_8px_26px_rgba(16,36,77,0.07)] ring-1 ring-line/70 transition-shadow duration-300 [@media(hover:hover)]:hover:shadow-[0_12px_32px_rgba(16,36,77,0.10)] dark:bg-zinc-900 dark:ring-white/[0.08] md:p-3"
    >
      <div className="relative -mx-2.5 -mt-2.5 aspect-[3/4] w-auto overflow-hidden bg-surface-subtle md:-mx-3 md:-mt-3 dark:bg-zinc-800">
        <button
          type="button"
          onClick={handleOpen}
          aria-label={`Ver ${product.name}${selectedColorLabel ? `, color ${selectedColorLabel}` : ''}`}
          className="absolute inset-0 z-0 cursor-zoom-in overflow-hidden focus-visible:outline-offset-[-4px]"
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
                'mm-fade-in object-contain object-center transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none',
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
          className="absolute right-2.5 top-2.5 z-20 flex size-9 items-center justify-center transition-transform active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
        >
          <span
            key={isFavorite ? 'on' : 'off'}
            className={`material-symbols-outlined mm-in-pop text-[24px] drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)] ${isFavorite ? 'text-heart' : 'text-ink dark:text-white'}`}
            style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 300" }}
            aria-hidden="true"
          >
            favorite
          </span>
        </button>
      </div>

      {/* Bloque inferior: nombre centrado, color y tallas sobre el mismo eje */}
      <div className="mt-3 flex min-w-0 flex-1 flex-col items-center px-0.5 pb-1 text-center">
        <button
          type="button"
          onClick={handleOpen}
          className="flex w-full items-start justify-center rounded-sm focus-visible:outline-offset-2"
        >
          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug tracking-[-0.01em] text-ink [overflow-wrap:break-word] md:text-base dark:text-zinc-100">
            {product.name}
          </h3>
        </button>

        <div className="mt-2 flex w-full flex-wrap items-center justify-center gap-1.5">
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
                    className={`aspect-square min-w-0 flex-1 basis-0 rounded-md border px-1 text-[11px] font-semibold leading-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2460DB] sm:h-10 sm:w-10 sm:flex-none sm:basis-auto sm:px-0 sm:text-[12px] ${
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
 * Tarjeta de sugerencias («También podría interesarte» del modal).
 *
 * Fase 53 — Misma composición centrada que la tarjeta del catálogo, adaptada
 * al ancho de dos columnas dentro del modal: foto protagonista, favorito
 * arriba a la derecha, nombre centrado, color (etiqueta o muestras) y tallas
 * en una fila propia. Antes el título y el color competían en la misma línea
 * y las tallas quedaban apretadas.
 */
function CompactProductCard({
  product,
  index,
  isFavorite,
  onToggleFavorite,
  onClick,
  source = 'related',
}: ProductCardProps) {
  const viewRef = useProductViewTracker(product.id, source);
  const variants = normalizeColorVariants(product);
  const [colorIndex, setColorIndex] = useState(0);
  const handleOpen = () => {
    logProductEvent(product.id, 'card_click', source);
    onClick(product);
  };

  const safeColorIndex = Math.min(colorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants[safeColorIndex];
  const displayImage = selectedVariant?.image || product.image_url;
  const selectedColorLabel = selectedVariant?.name || product.color_name || '';
  const isOutOfStock = product.status === 'Agotado';

  const sizes = sortSizes(product.sizes);
  const shownSizes = sizes.slice(0, MAX_SIZES);
  const extraSizes = sizes.length - shownSizes.length;
  const shownColors = variants.slice(0, MAX_COLORS);
  const extraColors = variants.length - shownColors.length;
  const singleColor = isSingleColorProduct(product) || variants.length === 1;
  const showColorCircles = !singleColor && variants.length > 1;

  return (
    <article
      ref={viewRef}
      className="group flex h-full min-w-0 flex-col overflow-hidden bg-white p-2 shadow-[0_6px_20px_rgba(16,36,77,0.07)] ring-1 ring-line/70 transition-shadow duration-300 [@media(hover:hover)]:hover:shadow-[0_10px_26px_rgba(16,36,77,0.10)] dark:bg-zinc-900 dark:ring-white/[0.08] md:p-2.5"
    >
      <div className="relative -mx-2 -mt-2 aspect-[3/4] w-auto overflow-hidden bg-surface-subtle md:-mx-2.5 md:-mt-2.5 dark:bg-zinc-800">
        <button
          type="button"
          onClick={handleOpen}
          aria-label={`Ver ${product.name}${selectedColorLabel ? `, color ${selectedColorLabel}` : ''}`}
          className="absolute inset-0 z-0 cursor-pointer overflow-hidden focus-visible:outline-offset-[-4px]"
        >
          {displayImage ? (
            <Image
              key={displayImage}
              alt={selectedColorLabel ? `${product.name} en ${selectedColorLabel}` : product.name}
              src={displayImage}
              fill
              sizes="(max-width: 768px) 50vw, 25vw"
              quality={90}
              preload={index === 0}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              loading={index < 4 ? 'eager' : 'lazy'}
              className={[
                'mm-fade-in object-contain object-center transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none',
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

        <ProductBadges
          tags={(product.tags || []).filter(
            (tag) =>
              !(LEGACY_GENDER_TAGS as readonly string[]).includes(tag) &&
              tag !== SINGLE_COLOR_TAG
          )}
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
          className="absolute right-2 top-2 z-20 flex size-8 items-center justify-center transition-transform active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
        >
          <span
            key={isFavorite ? 'on' : 'off'}
            className={`material-symbols-outlined mm-in-pop text-[21px] drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)] ${isFavorite ? 'text-heart' : 'text-ink dark:text-white'}`}
            style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 300" }}
            aria-hidden="true"
          >
            favorite
          </span>
        </button>
      </div>

      {/* Bloque inferior: nombre centrado, color y tallas sobre el mismo eje */}
      <div className="mt-2.5 flex min-w-0 flex-1 flex-col items-center px-0.5 pb-0.5 text-center">
        <button
          type="button"
          onClick={handleOpen}
          className="flex w-full items-start justify-center rounded-sm focus-visible:outline-offset-2"
        >
          <h3 className="line-clamp-2 text-[13px] font-bold leading-snug tracking-[-0.01em] text-ink [overflow-wrap:break-word] md:text-[14px] dark:text-zinc-100">
            {product.name}
          </h3>
        </button>

        <div className="mt-1.5 flex w-full flex-wrap items-center justify-center gap-1.5">
          {singleColor && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCE9FB] px-2.5 py-1 text-[10px] font-semibold leading-none text-ink dark:bg-zinc-800 dark:text-zinc-100">
              <span
                className="material-symbols-outlined text-[13px] text-[#2460DB] dark:text-zinc-300"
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
              className="flex items-center justify-center gap-1"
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
                    className="group/color flex size-7 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2460DB]"
                  >
                    <span
                      className={`block size-[16px] rounded-full transition-transform duration-150 group-hover/color:scale-110 group-active/color:scale-95 ${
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
            <p className="mb-1 text-left text-[10px] font-semibold leading-none text-ink">
              Tallas disponibles:
            </p>
            <div
              role="group"
              aria-label="Tallas disponibles"
              className="flex flex-wrap items-center justify-start gap-1"
            >
              {shownSizes.map((size) => (
                <span
                  key={size}
                  className="flex h-7 min-w-7 items-center justify-center rounded-md border border-[#DCE3F0] bg-white px-1.5 text-[10px] font-semibold leading-none text-ink dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  {size}
                </span>
              ))}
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
