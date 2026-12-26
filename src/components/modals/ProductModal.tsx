'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import ProductBadges, { AvailabilityNotice, CustomizationLabel } from '@/components/ui/ProductBadges';
import ProductCard from '@/components/ui/ProductCard';
import ProductGallery from '@/components/product/ProductGallery';
import ProductOptions from '@/components/product/ProductOptions';
import EmbroiderySelector from '@/components/product/EmbroiderySelector';
import { useEmbroideryPrice } from '@/hooks/useEmbroideryPrice';
import ProductIncludedSet from '@/components/product/ProductIncludedSet';
import FabricQuality from '@/components/product/FabricQuality';
import WhatsappIcon from '@/components/product/WhatsappIcon';
import SizeGuideModal from '@/components/modals/SizeGuideModal';
import { CARD_FIELDS } from '@/utils/catalogConstants';
import { isSingleColorProduct } from '@/utils/productColor';
import { toggleFavoriteStorage } from '@/utils/favorites';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import { useProductDetails } from '@/hooks/useProductDetails';
import { logModalDuration, logProductEvent } from '@/utils/productEvents';
import type { Product } from '@/types/product';

export type { Product };

const ImageLightbox = dynamic(() => import('@/components/ui/ImageLightbox'), {
  ssr: false,
});

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  /** La ficha completa aún se está cargando. */
  isLoadingDetail?: boolean;
  /** Talla elegida en la tarjeta antes de abrir el modal. */
  initialSize?: string | null;
  /** Color (índice de variante) elegido en la tarjeta. */
  initialColorIndex?: number;
}

export default function ProductModal({
  isOpen,
  onClose,
  product,
  isLoadingDetail = false,
  initialSize = null,
  initialColorIndex = 0,
}: ProductModalProps) {
  const { shouldRender, isLeaving } = useDelayedUnmount(!!isOpen && !!product, 230);

  if (!shouldRender || !product) return null;

  return (
    <ModalContent
      key={`${product.id}:${initialSize ?? ''}:${initialColorIndex}`}
      onClose={onClose}
      product={product}
      closing={isLeaving}
      isLoadingDetail={isLoadingDetail}
      initialSize={initialSize}
      initialColorIndex={initialColorIndex}
    />
  );
}

function ModalContent({
  onClose,
  product,
  closing,
  isLoadingDetail,
  initialSize,
  initialColorIndex,
}: {
  onClose: () => void;
  product: Product;
  closing: boolean;
  isLoadingDetail: boolean;
  initialSize: string | null;
  initialColorIndex: number;
}) {
  const router = useRouter();
  const embroideryPrice = useEmbroideryPrice();

  /* Fase 43 — Apertura de modal. `ModalContent` se monta una sola vez por
     apertura (lleva `key` por producto y selección), así que este efecto es el
     punto único: da igual desde dónde se abrió (tarjeta, buscador, ficha,
     relacionados). El antiduplicado de `logProductEvent` cubre el doble render
     de React y el servidor ignora repeticiones de la misma sesión. */
  useEffect(() => {
    const openedAt = Date.now();
    logProductEvent(product.id, 'modal_open', 'modal');
    /* Fase 48 — Al cerrar el modal se envía el tiempo que estuvo abierto.
       Se usa `pagehide` además de la limpieza del efecto para no perderlo si
       el visitante cierra la pestaña. */
    const sendDuration = () => {
      const ms = Date.now() - openedAt;
      if (ms > 300) logModalDuration(product.id, ms);
    };
    window.addEventListener('pagehide', sendDuration);
    return () => {
      window.removeEventListener('pagehide', sendDuration);
      sendDuration();
    };
  }, [product.id]);
  const [embroideryLocations, setEmbroideryLocations] = React.useState<string[]>([]);
  const [relatedProductsData, setRelatedProductsData] = React.useState<Product[]>([]);
  const [showHint, setShowHint] = React.useState(() => {
    try {
      return !localStorage.getItem('inquiryHintDismissed');
    } catch {
      return true;
    }
  });

  /**
   * Cierra la burbuja del modal SIN marcar la ayuda como vista.
   *
   * Antes escribía 'inquiryHintDismissed', la misma clave que la burbuja del
   * FAB del catálogo. Como añadir a la lista llamaba a esta función, el
   * tutorial del FAB quedaba desactivado justo en el momento en que debía
   * aparecer. La marca de "ya visto" la pone solo el botón «Entendido».
   */
  const hideHint = () => setShowHint(false);

  const dismissHint = () => {
    setShowHint(false);
    try {
      localStorage.setItem('inquiryHintDismissed', '1');
    } catch {
      /* Sin localStorage la burbuja simplemente vuelve en la próxima visita. */
    }
  };

  useEffect(() => {
    if (!product.category) return;
    let cancelled = false;
    (async () => {
      const { supabase } = await import('@/utils/supabase/client');
      const { data } = await supabase
        .from('products')
        .select(CARD_FIELDS)
        .eq('category', product.category)
        .neq('id', product.id)
        .neq('status', 'Oculto')
        .limit(4);
      if (data && !cancelled) setRelatedProductsData(data as Product[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [product.category, product.id]);

  const sheetRef = useRef<HTMLDivElement>(null);
  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: sheetRef,
  });

  const scrollRef = useRef<HTMLDivElement>(null);

  const { dragY, settling, onDragStart } = useDragToClose({ onClose });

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
    favoriteIds,
    isFavorite,
    toggleFavorite,
    inInquiry,
    toggleInquiry,
    whatsappUrl,
    isLightboxOpen,
    setIsLightboxOpen,
    isSizeGuideOpen,
    setIsSizeGuideOpen,
  } = useProductDetails({
    product,
    embroideryLocations,
    embroideryPrice,
    initialSize,
    initialColorIndex,
  });

  const toggleRelatedFavorite = (e: React.MouseEvent, targetId: string) => {
    e.stopPropagation();
    toggleFavoriteStorage(targetId);
  };

  const handleToggleInquiry = () => {
    const added = toggleInquiry();
    if (added) hideHint();
  };

  return (
    <>
      <dialog
        {...dialogProps}
        aria-labelledby="product-modal-title"
        className="fixed inset-0 m-0 h-[100dvh] w-full max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent md:h-dvh"
      >
        <div className="relative h-full w-full">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Cerrar vista rápida"
            className={`fixed inset-0 z-0 h-full w-full cursor-default border-0 bg-black/45 p-0 backdrop-blur-[2px] ${closing ? 'mm-out' : 'mm-in'}`}
            onClick={onClose}
          />

          <div
            ref={sheetRef}
            tabIndex={-1}
            className={`mm-draggable fixed bottom-0 left-0 right-0 z-10 flex h-[92dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-t-[26px] border border-line/60 bg-surface shadow-[0_-6px_40px_rgba(0,0,0,0.08)] outline-none md:bottom-auto md:left-1/2 md:top-1/2 md:h-[min(88dvh,820px)] md:max-h-[calc(100dvh-48px)] md:w-[min(1080px,calc(100%-48px))] md:-translate-x-1/2 md:-translate-y-1/2 md:flex-col md:rounded-[24px] md:shadow-[0_24px_70px_rgba(0,0,0,0.14)] dark:border-white/10 dark:bg-zinc-900 dark:shadow-[0_-6px_40px_rgba(0,0,0,0.4)] md:dark:shadow-[0_24px_70px_rgba(0,0,0,0.5)] ${closing ? 'mm-out-sheet' : 'mm-in-sheet'}`}
            style={{
              ['--mm-drag-y' as string]: `${dragY}px`,
              transition: settling ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            }}
          >
            {/* Zona de arrastre móvil fuera del scroll para no tapar la imagen */}
            <div
              className="relative z-40 flex h-9 w-full shrink-0 cursor-grab select-none items-center justify-center active:cursor-grabbing md:hidden"
              onPointerDown={onDragStart}
              role="button"
              tabIndex={-1}
              aria-label="Desliza hacia abajo para cerrar"
              style={{ touchAction: 'none' }}
            >
              <div className="h-1.5 w-10 rounded-full bg-line-strong/80 shadow-sm" />
            </div>

            {/* Botón cerrar en escritorio */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista rápida"
              className="hidden md:flex absolute right-4 top-4 z-50 h-11 w-11 items-center justify-center rounded-full bg-surface-control text-ink-secondary transition-colors hover:bg-surface-hover active:scale-90"
            >
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                close
              </span>
            </button>

            {/* Contenedor desplazable */}
            <div
              ref={scrollRef}
              className="no-scrollbar flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain md:flex-row md:overflow-hidden"
            >
              <ProductGallery
                variant="modal"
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
                />

                <div className="absolute right-3 top-3 z-50 flex gap-2 md:right-3 md:top-3">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={onClose}
                    aria-label="Cerrar"
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink-secondary shadow-sm backdrop-blur-md transition-colors hover:bg-surface active:scale-90 md:hidden"
                  >
                    <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                      close
                    </span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={toggleFavorite}
                    aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                    aria-pressed={isFavorite}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink-secondary shadow-sm backdrop-blur-md transition-colors hover:bg-surface hover:text-heart active:scale-90"
                  >
                    <span
                      className={`material-symbols-outlined text-[22px] ${isFavorite ? 'text-heart' : ''}`}
                      style={{ fontVariationSettings: isFavorite ? "'FILL' 1, 'wght' 300" : "'FILL' 0, 'wght' 300" }}
                      aria-hidden="true"
                    >
                      favorite
                    </span>
                  </button>
                </div>
              </ProductGallery>

              {/* Contenido lateral */}
              <div className="no-scrollbar mm-fade-in-delayed relative z-10 flex min-h-0 w-full flex-col rounded-t-[22px] bg-surface px-5 pt-5 pb-0 md:w-[55%] md:flex-1 md:shrink md:overflow-y-auto md:rounded-none md:px-8 md:pt-7 md:pb-[96px] dark:bg-zinc-900">
                <div className="min-w-0">
                  <h2
                    id="product-modal-title"
                    className="mb-2 text-balance text-[22px] font-semibold leading-snug tracking-tight text-ink [overflow-wrap:break-word] md:mb-3 md:pr-10 md:text-3xl dark:text-zinc-100"
                  >
                    {product.name}
                  </h2>
                  {isLoadingDetail && !product.description ? (
                    <div className="mb-5 space-y-2" aria-hidden="true">
                      <div className="skeleton-shimmer h-3.5 w-full rounded" />
                      <div className="skeleton-shimmer h-3.5 w-11/12 rounded" />
                      <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
                    </div>
                  ) : (
                    <p className="mb-5 text-pretty text-sm font-normal leading-relaxed text-ink-secondary md:mb-2 dark:text-zinc-400">
                      {product.description || 'Sin descripción disponible.'}
                    </p>
                  )}

                  <AvailabilityNotice status={product.status} />

                  {/* Fase 47 — Orden pedido: título → descripción → calidad de
                      tela → color → talla → leyenda «con y sin bordado» →
                      selector de bordado. */}
                  <FabricQuality
                    material={product.material}
                    materials={product.materials}
                    careInstructions={product.care_instructions}
                    variant="modal"
                  />

                  <ProductOptions
                    variant="modal"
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

                  {/* Fase 57 — Los productos que incluye el set van justo debajo
                      de la talla, antes del bordado. */}
                  {product.is_set && (
                    <ProductIncludedSet
                      variant="modal"
                      expectedCount={product.included_products?.length || 0}
                      items={includedProducts}
                      onItemNavigate={onClose}
                    />
                  )}

                  {(product.embroidery_enabled ||
                    (product.customization_options?.length ?? 0) > 0) && (
                    <div className="mb-5 md:mb-3">
                      <CustomizationLabel
                        options={product.customization_options}
                        variant="modal"
                        embroideryEnabled={product.embroidery_enabled}
                      />
                    </div>
                  )}

                  {product.embroidery_enabled && (
                    <div className="mb-5 md:mb-0">
                      <EmbroiderySelector
                        selected={embroideryLocations}
                        onChange={setEmbroideryLocations}
                        unitPrice={embroideryPrice}
                      />
                    </div>
                  )}

                  {relatedProductsData.length > 0 && (
                    <div className="mt-5 border-t border-line-subtle pt-5 dark:border-zinc-800">
                      <h3 className="mb-4 text-[16px] font-semibold text-ink dark:text-zinc-100">
                        También podría interesarte
                      </h3>
                      <div className="grid grid-cols-2 gap-3 md:gap-4">
                        {relatedProductsData.map((relatedProduct, idx) => (
                          <div key={relatedProduct.id} className="h-full min-w-0">
                            <ProductCard
                              product={relatedProduct}
                              index={idx}
                              variant="compact"
                              isFavorite={favoriteIds.includes(relatedProduct.id)}
                              onToggleFavorite={toggleRelatedFavorite}
                              onClick={() => {
                                router.push(`/product?id=${relatedProduct.id}`);
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="z-20 flex w-full shrink-0 items-center gap-2 border-t border-line-subtle bg-surface px-4 pt-3 pb-modal-footer md:absolute md:bottom-0 md:right-0 md:w-[55%] md:gap-3 md:border-t md:border-line-subtle md:px-8 md:py-4 dark:border-zinc-800 dark:bg-zinc-900">
              <Link
                href={`/product?id=${product.id}`}
                className="flex h-12 min-w-0 flex-1 items-center justify-center rounded-2xl bg-surface-control px-2 text-center text-[13px] font-semibold leading-tight text-ink transition-colors hover:bg-surface-skeleton active:scale-[0.97] md:text-sm dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                Ver detalles y personalizar
              </Link>

              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => logProductEvent(product.id, 'inquiry', 'modal')}
                  className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-whatsapp px-2 text-[13px] font-semibold text-white transition-colors hover:bg-whatsapp-hover active:scale-[0.97] md:text-sm"
                >
                  <WhatsappIcon className="h-4 w-4" />
                  <span className="truncate">{product.action_text || 'Consultar'}</span>
                </a>
              ) : sizeMissing ? (
                <button
                  type="button"
                  onClick={() => {
                    setSizeError('Elige una talla disponible para consultar este producto.');
                  }}
                  className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-surface-skeleton px-2 text-[13px] font-semibold text-ink-muted md:text-sm"
                >
                  {product.action_text || 'Consultar'}
                </button>
              ) : (
                <span className="flex h-12 min-w-0 flex-1 cursor-not-allowed items-center justify-center rounded-2xl bg-surface-skeleton px-2 text-[13px] font-semibold text-ink-muted md:text-sm">
                  {product.action_text || 'Consultar'}
                </span>
              )}

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={handleToggleInquiry}
                  aria-label={
                    inInquiry
                      ? 'Ya está en tu lista de consulta'
                      : 'Añadir a la lista para consultar varios productos juntos'
                  }
                  aria-pressed={inInquiry}
                  aria-describedby="inquiry-hint"
                  className={`flex size-12 items-center justify-center rounded-2xl transition-colors active:scale-[0.97] ${
                    inInquiry
                      ? 'bg-success-soft text-success dark:bg-zinc-800 dark:text-[#7bc47f]'
                      : 'bg-surface-control text-ink hover:bg-surface-skeleton dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[21px]"
                    style={{ fontVariationSettings: inInquiry ? "'FILL' 1" : "'FILL' 0, 'wght' 300" }}
                    aria-hidden="true"
                  >
                    {inInquiry ? 'check_circle' : 'playlist_add'}
                  </span>
                </button>

                {showHint && (
                  <div
                    id="inquiry-hint"
                    role="status"
                    className="mm-in-pop pointer-events-none absolute bottom-full right-0 z-30 mb-2 w-[230px] rounded-2xl bg-[#2460DB] px-3 py-2.5 text-white shadow-lg dark:bg-zinc-800"
                  >
                    <p className="text-[11px] leading-snug">
                      <strong className="font-semibold">Añade a tu lista</strong> y consulta varios
                      productos en <strong className="font-semibold">un solo mensaje</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={dismissHint}
                      aria-label="Entendido, ocultar aviso"
                      className="pointer-events-auto mt-1.5 text-[10px] font-semibold text-white/70 underline underline-offset-2 transition-colors hover:text-white"
                    >
                      Entendido
                    </button>
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 right-5 size-2.5 rotate-45 bg-[#10244D] dark:bg-zinc-800"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

      </dialog>

      <ImageLightbox
        isOpen={isLightboxOpen}
        images={galleryImages}
        index={currentImageIndex}
        alt={product.name}
        onClose={() => setIsLightboxOpen(false)}
        onIndexChange={setCurrentImageIndex}
      />

      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
      />
    </>
  );
}
