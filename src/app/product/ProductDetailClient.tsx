'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import type { Product } from '@/types/product';
import type { IncludedProductSummary } from '@/utils/catalogData';
import ProductBadges, { AvailabilityNotice, CustomizationLabel } from '@/components/ui/ProductBadges';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { useBackToCatalog } from '@/hooks/useBackToCatalog';
import { normalizeColorVariants, getVariantAt } from '@/utils/productColor';
import { useSwipeGallery } from '@/hooks/useSwipeGallery';
import { buildWhatsappUrl } from '@/utils/whatsapp';
import { addToInquiry, getInquiryList, removeFromInquiry } from '@/utils/inquiryList';
import { readFavorites, toggleFavoriteStorage, FAVORITES_EVENT } from '@/utils/favorites';
import { seedSettingsCache, type StoreSettings } from '@/utils/settingsCache';
import { callPublicRpc } from '@/utils/supabase/publicRest';

// Fase 2: visor con zoom cargado bajo demanda (no pesa en la carga inicial de /product).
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
  const [selectedSize, setSelectedSize] = useState<string | null>(product.sizes?.[0] || null);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(0);

  // Fase 1 + 2: variantes centralizadas (soporta color_variants + fallback legacy).
  const variants = React.useMemo(() => normalizeColorVariants(product), [product]);
  const selectedVariant = getVariantAt(variants, selectedColorIndex);
  const selectedColorLabel = selectedVariant?.name || product.color_name || '';

  const [isFavorite, setIsFavorite] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [isSizeGuideModalOpen, setIsSizeGuideModalOpen] = useState(false);
  /* Fase 8: visor a pantalla completa con zoom. */
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  // Sembrar settingsCache desde SSR antes de montar useWhatsappNumber.
  useState(() => {
    if (typeof window !== 'undefined' && initialSettings) {
      seedSettingsCache(initialSettings);
    }
    return null;
  });

  const whatsappNumber = useWhatsappNumber();
  const [includedProductsData, setIncludedProductsData] = useState<IncludedProductSummary[]>(
    initialIncludedProducts || []
  );

  /* Fase 31 — «Añadir a mi lista de consulta» también en la página de detalles. */
  const [inInquiry, setInInquiry] = useState(false);

  useEffect(() => {
    setInInquiry(getInquiryList().some((x) => x.id === product.id));
  }, [product.id]);

  /* Fase 33 / Fase 2: registrar vista de producto via REST keepalive tras idle
     sin importar `@supabase/supabase-js` (~261 KB) en el bundle de /product. */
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
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(send, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(send, 1200);
    return () => clearTimeout(timer);
  }, [product.id]);

  const toggleInquiry = () => {
    if (inInquiry) {
      removeFromInquiry(product.id);
      setInInquiry(false);
      return;
    }
    addToInquiry({
      id: product.id,
      name: product.name,
      color_name: selectedColorLabel,
      size: selectedSize || undefined,
      image_url: product.image_url,
    });
    setInInquiry(true);
  };

  // Fallback cliente si el producto es un set y no llegó precargado desde SSR.
  useEffect(() => {
    if (initialIncludedProducts !== undefined) return;
    if (product.is_set && product.included_products && product.included_products.length > 0) {
      let cancelled = false;
      const fetchIncluded = async () => {
        const { supabase } = await import('@/utils/supabase/client');
        const { data } = await supabase
          .from('products')
          .select('id, name, color_name, image_url')
          .in('id', product.included_products || [])
          .neq('status', 'Oculto');

        if (data && !cancelled) {
          const sorted = [...(data as IncludedProductSummary[])].sort((a, b) =>
            (product.included_products?.indexOf(a.id) || 0) - (product.included_products?.indexOf(b.id) || 0)
          );
          setIncludedProductsData(sorted);
        }
      };
      fetchIncluded();
      return () => {
        cancelled = true;
      };
    }
  }, [product, initialIncludedProducts]);

  // Combine main image and gallery, priorizando foto de variante seleccionada
  const allImages = React.useMemo(() => {
    const images: string[] = [];
    if (product.image_url) images.push(product.image_url);
    if (product.gallery && Array.isArray(product.gallery)) {
      images.push(...product.gallery.filter(img => img !== product.image_url));
    }
    const variantImg = selectedVariant?.image;
    if (!variantImg) return images;
    return [variantImg, ...images.filter((img) => img !== variantImg)];
  }, [product.image_url, product.gallery, selectedVariant?.image]);

  /* Fase 7 (1.4): deslizar el dedo para cambiar de imagen (sin librerías). */
  const goNextImage = React.useCallback(
    () => setCurrentImageIndex((prev) => (prev === allImages.length - 1 ? 0 : prev + 1)),
    [allImages.length]
  );
  const goPrevImage = React.useCallback(
    () => setCurrentImageIndex((prev) => (prev === 0 ? allImages.length - 1 : prev - 1)),
    [allImages.length]
  );
  const swipeHandlers = useSwipeGallery(goNextImage, goPrevImage, allImages.length > 1);

  // Load favorites from local storage
  useEffect(() => {
    const sync = () => setIsFavorite(readFavorites().includes(product.id));
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    return () => window.removeEventListener(FAVORITES_EVENT, sync);
  }, [product.id]);

  const toggleFavorite = () => {
    const next = toggleFavoriteStorage(product.id);
    setIsFavorite(next.includes(product.id));
  };

  // Build WhatsApp message — send product page URL so WhatsApp shows OG preview
  const buildWhatsappMessage = () => {
    // Use env var so it always points to the real domain, never localhost
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    let msg = `Hola, estoy interesado en el ${product.is_set ? 'set completo' : 'producto'}: *${product.name}*`;
    if (!product.is_set) {
      if (selectedSize) {
        msg += `\n• Talla: ${selectedSize}`;
      }
      if (selectedColorLabel) {
        msg += `\n• Color: ${selectedColorLabel}`;
      }
    }
    // Link to the product page with ?ref=wa2 so WhatsApp always scrapes fresh OG tags
    msg += `\n\n👉 Ver producto: ${siteUrl}/product?id=${product.id}&ref=wa2`;
    return msg;
  };

  /* Fase 7 (1.8): normaliza el número (quita +, espacios, guiones, "00") y
     devuelve '' si no es válido, para deshabilitar el botón en ese caso. */
  const whatsappUrl = buildWhatsappUrl(whatsappNumber, buildWhatsappMessage());

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-surface md:flex-row">

      {/* Mobile Header con despeje de notch / barra de estado */}
      <header className="pointer-events-none absolute top-0 z-40 flex w-full items-center justify-between bg-gradient-to-b from-black/25 to-transparent px-4 pb-4 pt-safe-overlay md:hidden">
        <button
          type="button"
          onClick={goBack}
          aria-label="Volver al catálogo"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-ink shadow-sm transition-transform active:scale-95"
        >
          <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">arrow_back</span>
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

      {/* Desktop Back */}
      <button
        type="button"
        onClick={goBack}
        aria-label="Volver al catálogo"
        className="fixed left-6 top-6 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-black/5 bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface md:flex"
      >
        <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">arrow_back</span>
      </button>

      {/* Left: Image */}
      <div
        className="relative flex aspect-[4/5] w-full touch-pan-y items-center justify-center bg-surface-media md:fixed md:bottom-0 md:left-0 md:top-0 md:h-[100dvh] md:w-1/2 md:aspect-auto"
        {...swipeHandlers}
      >
        {allImages.length > 0 ? (
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            aria-label="Ver imagen ampliada"
            className="absolute inset-0 cursor-zoom-in"
          >
            <Image
              key={allImages[currentImageIndex]}
              alt={product.name}
              className="pointer-events-none object-contain"
              src={allImages[currentImageIndex]}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              preload
              fetchPriority="high"
              loading="eager"
            />
            <span className="absolute bottom-4 left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm md:bottom-auto md:left-auto md:right-6 md:top-6">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">zoom_in</span>
            </span>
          </button>
        ) : (
          <span className="font-normal text-ink-muted">
            {product.status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
          </span>
        )}

        {/* Badges on the image — despejados bajo el header móvil */}
        <ProductBadges
          tags={product.tags}
          status={product.status}
          isFeatured={product.is_featured}
          size="md"
          className="left-3 top-[max(78px,calc(env(safe-area-inset-top)+70px))] md:left-6 md:top-20"
        />

        {/* Carousel arrows */}
        {allImages.length > 1 && (
          <>
            <div className="absolute inset-y-0 left-3 flex items-center">
              <button
                type="button"
                onClick={goPrevImage}
                aria-label="Imagen anterior"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface active:scale-90"
              >
                <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">chevron_left</span>
              </button>
            </div>
            <div className="absolute inset-y-0 right-3 flex items-center">
              <button
                type="button"
                onClick={goNextImage}
                aria-label="Imagen siguiente"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface active:scale-90"
              >
                <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">chevron_right</span>
              </button>
            </div>
            <div className="pointer-events-none absolute bottom-6 left-0 right-0 z-10 flex flex-col items-center gap-2">
              <div className="flex justify-center gap-1.5">
                {allImages.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${idx === currentImageIndex ? 'bg-ink' : 'bg-black/25'}`}
                  />
                ))}
              </div>
              <span className="rounded-full bg-surface/80 px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary md:hidden">
                Desliza para ver más
              </span>
            </div>
          </>
        )}
      </div>

      {/* Right: Content */}
      <div className="relative z-10 flex w-full flex-col bg-surface px-5 pt-5 pb-[calc(84px+env(safe-area-inset-bottom))] md:ml-[50%] md:w-1/2 md:px-12 md:pt-16 md:pb-32">
        <div className="mm-in-up mx-auto w-full max-w-[480px] min-w-0 md:mx-0">

          {/* Title */}
          <div className="flex items-start justify-between">
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink [overflow-wrap:break-word] md:text-3xl">
              {product.name}
            </h1>
          </div>

          {/* Description */}
          <p className="mb-6 mt-3 text-sm font-normal leading-relaxed text-ink-secondary md:text-base">
            {product.description || 'Sin descripción disponible.'}
          </p>

          {/* Availability Notice (Agotado / Próximamente) */}
          <AvailabilityNotice status={product.status} />

          {/* Customization banner */}
          {product.customization_options && product.customization_options.length > 0 && (
            <div className="mb-7">
              <CustomizationLabel options={product.customization_options} />
            </div>
          )}

          {/* Included Products List */}
          {product.is_set && (
            <div className="mb-7">
              <h3 className="mb-4 text-[15px] font-semibold text-ink">
                Incluye {product.included_products?.length || 0} productos
              </h3>
              <div className="flex flex-col gap-3">
                {includedProductsData.map((item) => (
                  <div key={item.id} className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm transition-shadow hover:shadow-md md:p-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
                      <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-canvas md:h-20 md:w-20">
                        {item.image_url ? (
                          <Image src={item.image_url} alt={item.name} fill sizes="80px" className="object-cover" />
                        ) : (
                          <span className="material-symbols-outlined flex h-full w-full items-center justify-center text-[20px] text-ink-subtle" aria-hidden="true">image</span>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col pr-1">
                        <span className="truncate text-sm font-semibold leading-tight text-ink md:text-base">{item.name}</span>
                        {item.color_name && <span className="mt-1 truncate text-xs text-ink-muted">{item.color_name}</span>}
                      </div>
                    </div>
                    <Link
                      href={`/product?id=${item.id}`}
                      className="flex-shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-ink-secondary active:scale-95"
                    >
                      Ver producto
                    </Link>
                  </div>
                ))}
                {product.included_products?.length && includedProductsData.length === 0 ? (
                  <p className="text-sm italic text-ink-muted">Cargando productos incluidos...</p>
                ) : null}
              </div>
            </div>
          )}

          {/* Color */}
          {variants.length > 0 && (
            <div className="mb-7">
              <span className="mb-3 block text-xs font-semibold text-ink-muted">
                Color: <span className="font-normal text-ink">{selectedVariant?.name || selectedColorLabel}</span>
              </span>
              <div className="flex flex-wrap gap-3">
                {variants.map((v, i) => (
                  <button
                    key={`${v.hex}-${i}`}
                    type="button"
                    onClick={() => {
                      setSelectedColorIndex(i);
                      if (v.image) setCurrentImageIndex(0);
                    }}
                    aria-label={`Color ${v.name}`}
                    aria-pressed={i === selectedColorIndex}
                    className={`h-11 w-11 rounded-full border transition-transform hover:scale-110 ${
                      i === selectedColorIndex ? 'border-transparent ring-2 ring-ink/25 ring-offset-2' : 'border-line-strong'
                    }`}
                    style={{ background: v.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Size */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="mb-7">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted">Talla</span>
                <button
                  type="button"
                  onClick={() => setIsSizeGuideModalOpen(true)}
                  className="text-xs font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
                >
                  Guía de tallas
                </button>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSize(s)}
                    className={`min-w-[44px] rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors active:scale-95 md:py-3 ${
                      s === selectedSize
                        ? 'bg-ink text-white shadow-sm'
                        : 'bg-surface-muted text-ink-secondary hover:bg-surface-hover'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Care info */}
          {product.care_instructions && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-line bg-surface-subtle p-4 md:p-5">
              <span className="material-symbols-outlined mt-0.5 text-ink-subtle" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">laundry</span>
              <div>
                <h4 className="mb-1 text-sm font-semibold text-ink">Cuidados de la prenda</h4>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  {product.care_instructions}
                </p>
              </div>
            </div>
          )}

        </div>

        {/* CTA footer */}
        <footer className="fixed bottom-0 left-0 z-20 w-full border-t border-black/5 bg-surface/95 px-4 pt-4 pb-safe-add backdrop-blur-xl md:relative md:mx-0 md:mt-auto md:w-auto md:border-none md:bg-transparent md:p-0 md:pt-2 md:backdrop-blur-none">
          <div className="mx-auto flex max-w-[480px] items-center gap-2 md:mx-0 md:max-w-none">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-2xl bg-whatsapp py-3.5 text-base font-semibold text-white shadow-[0_4px_20px_rgba(37,211,102,0.35)] transition-colors hover:bg-whatsapp-hover active:scale-[0.98] md:py-4"
              >
                <svg className="h-5 w-5 flex-shrink-0 fill-current" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232" />
                </svg>
                <span className="truncate">{product.action_text || 'Consultar'}</span>
              </a>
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

      {/* Size Guide Modal (Lightbox) — Fase 10 / Fase 4: despeje safe-area superior. */}
      {isSizeGuideModalOpen && (
        <div
          className="mm-in fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 px-4 pb-safe-add pt-safe-overlay backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Guía de tallas"
          onClick={() => setIsSizeGuideModalOpen(false)}
        >
          <div className="relative flex max-h-full max-w-full flex-col items-end">
            <button
              type="button"
              aria-label="Cerrar guía de tallas"
              className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition-colors hover:bg-white/20 active:scale-90"
              onClick={() => setIsSizeGuideModalOpen(false)}
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">close</span>
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/medidas1.webp"
              srcSet="/medidas1.webp 1200w, /medidas1@2x.webp 1800w"
              sizes="(max-width: 768px) 100vw, 720px"
              alt="Guía de tallas completa de Mundo Medics"
              width={1200}
              height={737}
              loading="lazy"
              decoding="async"
              className="mm-in-pop max-h-[calc(100dvh-140px)] max-w-full rounded-2xl bg-white object-contain p-2"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}

      {/* Visor a pantalla completa con zoom (Fase 8) */}
      <ImageLightbox
        isOpen={isLightboxOpen}
        images={allImages}
        index={currentImageIndex}
        alt={product.name}
        onClose={() => setIsLightboxOpen(false)}
        onIndexChange={setCurrentImageIndex}
      />
    </div>
  );
}
