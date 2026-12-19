'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { IncludedProductSummary, Product } from '@/types/product';
import ProductBadges, { AvailabilityNotice, CustomizationLabel } from '@/components/ui/ProductBadges';
import ProductGallery from '@/components/product/ProductGallery';
import ProductOptions from '@/components/product/ProductOptions';
import EmbroiderySelector from '@/components/product/EmbroiderySelector';
import ProductIncludedSet from '@/components/product/ProductIncludedSet';
import WhatsappIcon from '@/components/product/WhatsappIcon';
import InquiryPanel from '@/components/ui/InquiryPanel';
import SizeGuideModal from '@/components/modals/SizeGuideModal';
import { useBackToCatalog } from '@/hooks/useBackToCatalog';
import { useProductDetails } from '@/hooks/useProductDetails';
import { useEmbroideryPrice } from '@/hooks/useEmbroideryPrice';
import { seedSettingsCache, type StoreSettings } from '@/utils/settingsCache';
import { isSingleColorProduct } from '@/utils/productColor';
import { callPublicRpc } from '@/utils/supabase/publicRest';
import { logProductEvent } from '@/utils/productEvents';

const ImageLightbox = dynamic(() => import('@/components/ui/ImageLightbox'), {
  ssr: false,
});

interface ProductDetailClientProps {
  product: Product;
  initialSettings?: StoreSettings;
  initialIncludedProducts?: IncludedProductSummary[];
}

export default function ProductDetailClient({
  product,
  initialSettings,
  initialIncludedProducts,
}: ProductDetailClientProps) {
  const goBack = useBackToCatalog();

  // Sembrar settingsCache desde SSR antes de montar useWhatsappNumber dentro de useProductDetails.
  useState(() => {
    if (typeof window !== 'undefined' && initialSettings) {
      seedSettingsCache(initialSettings);
    }
    return null;
  });

  /* Bordado: el precio viene de `settings.embroidery_price` y la selección es
     local a esta ficha. Se cobra UNA vez por prenda, no por ubicación.
     Se declara ANTES de useProductDetails porque el hook lo consume. */
  const embroideryPrice = useEmbroideryPrice();
  const [embroideryLocations, setEmbroideryLocations] = useState<string[]>([]);

  const {
    selectedSize,
    selectSize,
    sizeMissing,
    sizeError,
    setSizeError,
    variants,
    safeColorIndex,
    selectedColorLabel,
    selectColor,
    galleryImages,
    currentImageIndex,
    setCurrentImageIndex,
    goNextImage,
    goPrevImage,
    swipeHandlers,
    includedProducts,
    isFavorite,
    toggleFavorite,
    inInquiry,
    toggleInquiry,
    whatsappUrl,
    isLightboxOpen,
    setIsLightboxOpen,
    isSizeGuideOpen,
    setIsSizeGuideOpen,
  } = useProductDetails({ product, initialIncludedProducts, embroideryLocations, embroideryPrice });

  /* Registrar vista de producto via REST keepalive tras idle sin arrastrar el SDK de Supabase. */
  useEffect(() => {
    if (!product.id) return;
    const key = `pv_prod:${product.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // Sin sessionStorage se registra igualmente.
    }

    const send = () => {
      void callPublicRpc('log_product_view', { p_product_id: product.id });
      /* Fase 43 — La ficha completa también es una visualización del producto
         en el sistema de popularidad (además de la tabla histórica
         `product_views` que ya usa el dashboard). */
      logProductEvent(product.id, 'view', 'product_detail');
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(send, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(send, 1200);
    return () => clearTimeout(timer);
  }, [product.id]);

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-surface md:flex-row">
      {/* Header móvil con despeje de notch / barra de estado */}
      <header className="pointer-events-none absolute top-0 z-40 flex w-full items-center justify-between px-4 pb-4 pt-safe-overlay md:hidden">
        <button
          type="button"
          onClick={goBack}
          aria-label="Volver al catálogo"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm transition-transform active:scale-95"
        >
          <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
            arrow_back
          </span>
        </button>
        <button
          type="button"
          onClick={toggleFavorite}
          aria-label={isFavorite ? 'Quitar de guardados' : 'Guardar producto'}
          aria-pressed={isFavorite}
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm transition-transform active:scale-95"
        >
          <span
            className={`material-symbols-outlined text-[20px] ${isFavorite ? 'text-heart' : ''}`}
            style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 300" : "'FILL' 0, 'wght' 300" }}
            aria-hidden="true"
          >
            favorite
          </span>
        </button>
      </header>

      {/* Botón atrás escritorio */}
      <button
        type="button"
        onClick={goBack}
        aria-label="Volver al catálogo"
        className="fixed left-6 top-6 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-[#E5EAF5] bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface md:flex"
      >
        <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
          arrow_back
        </span>
      </button>

      {/* Izquierda: galería */}
      <ProductGallery
        variant="detail"
        images={galleryImages}
        currentIndex={currentImageIndex}
        productName={product.name}
        status={product.status}
        embroideryImages={product.embroidery_reference_images || []}
        onZoom={() => setIsLightboxOpen(true)}
        onPrev={goPrevImage}
        onNext={goNextImage}
        onSelectImage={setCurrentImageIndex}
        swipeHandlers={swipeHandlers}
      >
        <ProductBadges
          tags={product.tags}
          status={product.status}
          isFeatured={product.is_featured}
          size="md"
          className="left-3 top-[max(78px,calc(env(safe-area-inset-top)+70px))] md:left-6 md:top-20"
        />
      </ProductGallery>

      {/* Derecha: ficha */}
      <div className="pb-detail-content relative z-10 flex w-full flex-col bg-surface px-5 pt-5 md:ml-[50%] md:w-1/2 md:px-12 md:pt-16">
        <div className="mm-in-up mx-auto w-full max-w-[480px] min-w-0 md:max-w-[560px]">
          <div className="flex items-start justify-between">
            <h1 className="text-balance text-[28px] font-semibold leading-tight tracking-tight text-ink [overflow-wrap:break-word] md:text-3xl">
              {product.name}
            </h1>
          </div>

          <p className="mb-6 text-pretty mt-3 text-sm font-normal leading-relaxed text-ink-secondary md:text-base">
            {product.description || 'Sin descripción disponible.'}
          </p>

          <AvailabilityNotice status={product.status} />

          {(product.embroidery_enabled ||
            (product.customization_options?.length ?? 0) > 0) && (
            <div className="mb-7">
              <CustomizationLabel
                options={product.customization_options}
                embroideryEnabled={product.embroidery_enabled}
              />
            </div>
          )}

          {product.is_set && (
            <ProductIncludedSet
              variant="detail"
              expectedCount={product.included_products?.length || 0}
              items={includedProducts}
            />
          )}

          <ProductOptions
            variant="detail"
            variants={variants}
            safeColorIndex={safeColorIndex}
            selectedColorLabel={selectedColorLabel}
            onSelectColor={selectColor}
            sizes={product.sizes}
            selectedSize={selectedSize}
            onSelectSize={selectSize}
            onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
            sizeError={sizeError}
            singleColor={isSingleColorProduct(product) || variants.length === 1}
          />

          {/* Bordado personalizado: solo si el producto lo admite. */}
          {product.embroidery_enabled && (
            <div className="mb-6">
              <EmbroiderySelector
                selected={embroideryLocations}
                onChange={setEmbroideryLocations}
                unitPrice={embroideryPrice}
              />
            </div>
          )}

          {product.care_instructions && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-line bg-surface-subtle p-4 md:p-5">
              <span
                className="material-symbols-outlined mt-0.5 text-ink-subtle"
                style={{ fontVariationSettings: "'wght' 300" }}
                aria-hidden="true"
              >
                laundry
              </span>
              <div>
                <h4 className="mb-1 text-sm font-semibold text-ink">Cuidados de la prenda</h4>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  {product.care_instructions}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Pie CTA */}
        <footer className="fixed bottom-0 left-0 z-20 w-full border-t border-[#E5EAF5] bg-surface/95 px-4 pt-4 pb-safe-add backdrop-blur-xl md:relative md:mx-0 md:mt-auto md:w-auto md:border-none md:bg-transparent md:p-0 md:pb-20 md:pt-2 md:backdrop-blur-none">
          <div className="mx-auto flex max-w-[480px] items-center gap-2 md:max-w-[560px]">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => logProductEvent(product.id, 'inquiry', 'product_detail')}
                className="flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-2xl bg-whatsapp py-3.5 text-base font-semibold text-white shadow-[0_4px_20px_rgba(37,211,102,0.35)] transition-colors hover:bg-whatsapp-hover active:scale-[0.98] md:py-4"
              >
                <WhatsappIcon className="h-5 w-5" />
                <span className="truncate">{product.action_text || 'Consultar'}</span>
              </a>
            ) : sizeMissing ? (
              <button
                type="button"
                onClick={() =>
                  setSizeError('Elige una talla disponible para consultar este producto.')
                }
                className="flex min-w-0 flex-1 items-center justify-center truncate rounded-2xl bg-surface-skeleton py-3.5 text-base font-semibold text-ink-muted md:py-4"
              >
                {product.action_text || 'Consultar'}
              </button>
            ) : (
              <span className="flex min-w-0 flex-1 cursor-not-allowed items-center justify-center truncate rounded-2xl bg-surface-skeleton py-3.5 text-base font-semibold text-ink-muted md:py-4">
                {product.action_text || 'Consultar'}
              </span>
            )}

            <button
              type="button"
              onClick={toggleInquiry}
              aria-label={inInquiry ? 'Quitar de mi lista de consulta' : 'Añadir a mi lista de consulta'}
              aria-pressed={inInquiry}
              title={inInquiry ? 'Ya está en tu lista' : 'Añadir a mi lista'}
              className={`flex size-[52px] shrink-0 items-center justify-center rounded-2xl transition-colors active:scale-95 ${
                inInquiry
                  ? 'bg-success-soft text-success'
                  : 'bg-surface-control text-ink hover:bg-surface-hover'
              }`}
            >
              <span
                className="material-symbols-outlined text-[22px]"
                style={{ fontVariationSettings: inInquiry ? "'FILL' 1" : "'FILL' 0, 'wght' 300" }}
                aria-hidden="true"
              >
                {inInquiry ? 'check_circle' : 'playlist_add'}
              </span>
            </button>
          </div>
        </footer>
      </div>

      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
      />

      <ImageLightbox
        isOpen={isLightboxOpen}
        images={galleryImages}
        index={currentImageIndex}
        alt={product.name}
        onClose={() => setIsLightboxOpen(false)}
        onIndexChange={setCurrentImageIndex}
      />

      <InquiryPanel placement="above-cta" />
    </div>
  );
}
