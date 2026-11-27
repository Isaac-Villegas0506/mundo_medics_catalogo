'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import ProductBadges, { AvailabilityNotice, CustomizationLabel } from '@/components/ui/ProductBadges';
import ProductCard from '@/components/ui/ProductCard';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { CARD_FIELDS } from '@/utils/catalogConstants';
import dynamic from 'next/dynamic';
import { getSelectedColor, normalizeColorVariants } from '@/utils/productColor';
import { useSwipeGallery } from '@/hooks/useSwipeGallery';
import { buildWhatsappUrl } from '@/utils/whatsapp';
import { addToInquiry, getInquiryList, removeFromInquiry } from '@/utils/inquiryList';
import { readFavorites, toggleFavoriteStorage, FAVORITES_EVENT } from '@/utils/favorites';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';

// Fase 2: visor a pantalla completa cargado bajo demanda solo cuando el usuario hace zoom.
const ImageLightbox = dynamic(() => import('@/components/ui/ImageLightbox'), {
  ssr: false,
});

// Fase 10: el tipo vive en @/types/product para que las tarjetas no arrastren
// este módulo (y framer-motion) al bundle inicial. Se re-exporta por compatibilidad.
export type { Product } from '@/types/product';
import type { Product } from '@/types/product';

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  /** Fase 13: la ficha completa aún se está cargando. */
  isLoadingDetail?: boolean;
}

export default function ProductModal({ isOpen, onClose, product, isLoadingDetail = false }: ProductModalProps) {
  /* Fase 10: `<AnimatePresence>` reemplazado por `useDelayedUnmount`.
     `closing` indica que debe reproducirse la animación de salida. */
  const { shouldRender, isLeaving } = useDelayedUnmount(!!isOpen && !!product, 280);

  if (!shouldRender || !product) return null;

  return <ModalContent onClose={onClose} product={product} closing={isLeaving} isLoadingDetail={isLoadingDetail} />;
}

function ModalContent({
  onClose,
  product,
  closing,
  isLoadingDetail,
}: {
  onClose: () => void;
  product: Product;
  closing: boolean;
  /** Fase 13: la ficha completa aún se está cargando. */
  isLoadingDetail: boolean;
}) {
  const router = useRouter();
  const whatsappNumber = useWhatsappNumber();
  const [includedProductsData, setIncludedProductsData] = React.useState<any[]>([]);
  const [relatedProductsData, setRelatedProductsData] = React.useState<Product[]>([]);

  useEffect(() => {
    // Fetch included products if it's a set
    if (product.is_set && product.included_products && product.included_products.length > 0) {
      const fetchIncluded = async () => {
        const { supabase } = await import('@/utils/supabase/client');
        const { data } = await supabase
          .from('products')
          .select('id, name, color_name, image_url')
          .in('id', product.included_products || [])
          .neq('status', 'Oculto');

        if (data) {
          const sorted = [...data].sort((a, b) =>
            (product.included_products?.indexOf(a.id) || 0) - (product.included_products?.indexOf(b.id) || 0)
          );
          setIncludedProductsData(sorted);
        }
      };
      fetchIncluded();
    }

    // Fetch related products (solo los campos de tarjeta, Fase 4 8.2)
    const fetchRelated = async () => {
      if (!product.category) return;
      const { supabase } = await import('@/utils/supabase/client');
      const { data } = await supabase
        .from('products')
        .select(CARD_FIELDS)
        .eq('category', product.category)
        .neq('id', product.id)
        .neq('status', 'Oculto')
        .limit(4);
      if (data) setRelatedProductsData(data as Product[]);
    };
    fetchRelated();
  }, [product]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);

  /* Fase 10: el parallax de la imagen (antes useScroll + useTransform de
     framer-motion) se calcula con el evento scroll nativo. Mismos valores:
     entre 0 y 300 px de desplazamiento la imagen pasa de escala 1 → 0.75,
     opacidad 1 → 0.2 y se desplaza 0 → 80 px. */
  const [parallax, setParallax] = React.useState({ scale: 1, opacity: 1, y: 0 });

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let frame = 0;
    const onScroll = () => {
      // Se agrupa en un frame para no recalcular en cada píxel.
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const t = Math.min(el.scrollTop / 300, 1); // 0 → 1
        setParallax({
          scale: 1 - t * 0.12,
          opacity: 1 - t * 0.5,
          y: t * 24,
        });
      });
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  /* Fase 10/11/14: arrastre del panel desde el asa móvil, con Pointer Events.

     Correcciones aplicadas:
       - Fase 11: `dragY` se leía del closure en `onDragEnd`; ahora la distancia
         vive en el ref, que siempre tiene el valor real.
       - Fase 11: al soltar sin cerrar había un salto seco; `settling` activa la
         transición para que vuelva deslizándose.
       - Fase 14: la animación `.mm-in-sheet` usaba `both`, que retenía
         `transform` indefinidamente y ANULABA este arrastre. Ahora usa
         `backwards` (ver globals.css). Esa era la causa de que el gesto
         "no hiciera nada".
       - Fase 14: se escucha en `window` en vez de depender de
         `setPointerCapture`, que podía fallar y dejar el gesto a medias. */
  const [dragY, setDragY] = React.useState(0);
  const [settling, setSettling] = React.useState(false);
  const dragState = useRef<{ startY: number; startAt: number; lastDy: number } | null>(null);

  const onDragStart = (e: React.PointerEvent) => {
    // Sólo botón/dedo principal.
    if (e.button !== 0) return;
    dragState.current = { startY: e.clientY, startAt: Date.now(), lastDy: 0 };
    setSettling(false);
  };

  /* El movimiento se escucha en window: así el gesto no se corta si el dedo
     sale del asa o del propio panel. */
  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragState.current) return;
      const dy = Math.max(0, e.clientY - dragState.current.startY);
      dragState.current.lastDy = dy;
      setDragY(dy);
    };

    const onUp = () => {
      const state = dragState.current;
      if (!state) return;
      dragState.current = null;

      const elapsed = Math.max(Date.now() - state.startAt, 1);
      const distance = state.lastDy;
      const velocity = distance / elapsed; // px/ms

      // Umbral más permisivo que antes (era 100 px): en pantallas pequeñas
      // 80 px ya es un gesto claro.
      if (distance > 80 || velocity > 0.35) {
        /* Fase 15: se CONSERVA `dragY` (no se resetea). La animación de salida
           arranca desde `var(--mm-drag-y)`, es decir desde donde está el panel.
           Antes empezaba en 0 y el modal saltaba de vuelta arriba, mostrándose
           entero otra vez durante un instante: ese era el parpadeo reportado. */
        setSettling(false);
        onClose();
        return;
      }

      // No llegó al umbral: vuelve a su sitio deslizándose.
      setSettling(true);
      setDragY(0);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [onClose]);

  /* Seguridad: si el modal se reutiliza para otro producto, arrastre y scroll vuelven a cero. */
  React.useEffect(() => {
    setDragY(0);
    setSettling(false);
    setParallax({ scale: 1, opacity: 1, y: 0 });
    scrollRef.current?.scrollTo({ top: 0 });
  }, [product.id]);

  // Interactive states
  const [selectedSize, setSelectedSize] = React.useState<string | null>(product.sizes?.[0] || null);
  const [selectedColorIndex, setSelectedColorIndex] = React.useState<number>(0);
  /* Fase 7 (1.6): el color que se muestra y se envía por WhatsApp. */
  const selectedColor = getSelectedColor(product.color_hex_codes, product.color_name, selectedColorIndex);
  const [favoriteIds, setFavoriteIds] = React.useState<string[]>([]);
  const isFavorite = favoriteIds.includes(product.id);
  const [currentImageIndex, setCurrentImageIndex] = React.useState(0);
  const [isSizeGuideModalOpen, setIsSizeGuideModalOpen] = React.useState(false);
  /* Fase 8: visor a pantalla completa con zoom. */
  const [isLightboxOpen, setIsLightboxOpen] = React.useState(false);

  // Combine main image and gallery
  const allImages = React.useMemo(() => {
    const images = [];
    if (product.image_url) images.push(product.image_url);
    if (product.gallery && Array.isArray(product.gallery)) {
      images.push(...product.gallery.filter(img => img !== product.image_url));
    }
    return images;
  }, [product.image_url, product.gallery]);

  /* Fase 33 / Fase 1: variantes de color con nombre propio.
     Usa el helper centralizado normalizeColorVariants que limpia entradas
     corrompidas (URLs en campo name) y soporta ambos esquemas. */
  const variants = React.useMemo(
    () => normalizeColorVariants(product),
    [product]
  );

  /* El índice seleccionado apunta a `variants`. */
  const safeColorIndex = Math.min(selectedColorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants[safeColorIndex];

  /* Fase 19/33: imagen del color seleccionado. Se coloca DELANTE de la galería
     para que al tocar un color la foto cambie al instante. */
  const selectedColorImage = selectedVariant?.image || undefined;

  const galleryWithColor = React.useMemo(() => {
    if (!selectedColorImage) return allImages;
    // Se evita duplicar si la foto del color ya estaba en la galería.
    const rest = allImages.filter((img) => img !== selectedColorImage);
    return [selectedColorImage, ...rest];
  }, [selectedColorImage, allImages]);

  /* Al cambiar de color, si ese color tiene foto propia, el carrusel salta a
     ella (posición 0). Si no tiene, se mantiene la imagen actual. */
  React.useEffect(() => {
    if (selectedColorImage) setCurrentImageIndex(0);
  }, [selectedColorImage, selectedColorIndex]);

  /* Fase 7 (1.4): deslizar el dedo para cambiar de imagen (sin librerías). */
  const goNextImage = React.useCallback(
    () => setCurrentImageIndex((prev) => (prev === galleryWithColor.length - 1 ? 0 : prev + 1)),
    [galleryWithColor.length]
  );
  const goPrevImage = React.useCallback(
    () => setCurrentImageIndex((prev) => (prev === 0 ? galleryWithColor.length - 1 : prev - 1)),
    [galleryWithColor.length]
  );
  const swipeHandlers = useSwipeGallery(goNextImage, goPrevImage, galleryWithColor.length > 1);

  const buildWhatsappMessage = () => {
    // Use env var so it always points to the real domain, never localhost
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    let msg = `Hola, estoy interesado en el ${product.is_set ? 'set completo' : 'producto'}: *${product.name}*`;
    if (!product.is_set) {
      if (selectedSize) {
        msg += `\n\u2022 Talla: ${selectedSize}`;
      }
      /* Fase 1: usar el nombre real de la variante seleccionada (nunca un hex
         crudo ni una URL). selectedVariant.name ya viene limpio de normalizeColorVariants. */
      const colorLabel = selectedVariant?.name || selectedColor?.label;
      if (colorLabel) {
        msg += `\n\u2022 Color: ${colorLabel}`;
      }
    }
    // Link to the product page with ?ref=wa so WhatsApp always scrapes fresh OG tags
    msg += `\n\n\uD83D\uDC49 Ver producto: ${siteUrl}/product?id=${product.id}&ref=wa2`;
    return msg;
  };

  /* Fase 7 (1.8): número normalizado; '' si no es válido (botón deshabilitado). */
  const whatsappUrl = buildWhatsappUrl(whatsappNumber, buildWhatsappMessage());

  // Fase 3: sincronizar favoritos compartidos entre el producto del modal y relacionados.
  useEffect(() => {
    const sync = () => setFavoriteIds(readFavorites());
    sync();
    window.addEventListener(FAVORITES_EVENT, sync);
    return () => window.removeEventListener(FAVORITES_EVENT, sync);
  }, [product.id]);

  const toggleFavorite = () => {
    setFavoriteIds(toggleFavoriteStorage(product.id));
  };

  const toggleRelatedFavorite = (e: React.MouseEvent, targetId: string) => {
    e.stopPropagation();
    setFavoriteIds(toggleFavoriteStorage(targetId));
  };

  /* Fase 22 — añadir a la lista de consulta (varios productos en un mensaje).
     Se guarda junto al color y la talla elegidos para no tener que preguntar. */
  const [inInquiry, setInInquiry] = React.useState(false);

  /* Fase 24: burbuja que explica qué hace el icono de la lista. Se muestra la
     primera vez (y si el cliente la descarta, no vuelve a aparecer). */
  const [showHint, setShowHint] = React.useState(false);

  React.useEffect(() => {
    try {
      const dismissed = localStorage.getItem('inquiryHintDismissed');
      if (!dismissed) setShowHint(true);
    } catch {
      setShowHint(true);
    }
  }, []);

  const dismissHint = () => {
    setShowHint(false);
    try {
      localStorage.setItem('inquiryHintDismissed', '1');
    } catch {
      /* Sin localStorage la burbuja simplemente vuelve en la próxima visita. */
    }
  };

  React.useEffect(() => {
    setInInquiry(getInquiryList().some((x) => x.id === product.id));
  }, [product.id]);

  const addToInquiryList = () => {
    /* Fase 26 — BUG: el botón sólo añadía. Aunque mostraba el check verde
       («Ya está en tu lista»), al pulsarlo no quitaba nada: volvía a añadir el
       producto, así que era imposible deseleccionarlo desde el modal.
       Ahora funciona como interruptor: si ya está, lo quita. */
    if (inInquiry) {
      removeFromInquiry(product.id);
      setInInquiry(false);
      return;
    }

    addToInquiry({
      id: product.id,
      name: product.name,
      // Fase 1: usar nombre de variante real, nunca hex crudo
      color_name: selectedVariant?.name || selectedColor?.label || product.color_name,
      size: selectedSize || undefined,
      image_url: product.image_url,
    });
    setInInquiry(true);
    // La burbuja deja de molestar en cuanto el cliente ya sabe para qué sirve.
    dismissHint();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-[60] bg-black/40 backdrop-blur-[2px] ${closing ? 'mm-out' : 'mm-in'}`}
        onClick={onClose}
      />

      {/* Modal Container
          Fase 10: la entrada/salida la hace CSS (mm-in-sheet / mm-out-sheet,
          antes el spring de framer-motion). El arrastre del asa se gestiona con
          Pointer Events y se refleja en `translateY(dragY)` con transición CSS.

          Fase 27: el panel vuelve a ALTURA FIJA en móvil (`h-[92dvh]`).
          Con `max-h` el modal cambiaba de tamaño según el producto: uno con
          pocos datos salía pequeño y otro con muchos llenaba la pantalla.
          El cliente pidió tamaño estable y que se deslice para ver el resto.

          Fase 30 — CAUSA DE LA FRANJA "EN COLOR DEL FONDO".
          El modal tenía `bg-[#eeecea]` (el gris claro). Como el panel de
          contenido es blanco y el modal es más alto que el contenido, cualquier
          píxel sobrante se pintaba de ese gris: se veía como una franja en
          "color de fondo" que nunca terminaba de rellenarse.
          El gris era REDUNDANTE: la zona de la imagen ya pinta su propio
          `bg-[#eeecea]` internamente. Ahora el panel del modal es BLANCO, así
          que el sobrante pasa desapercibido y no hay franja visible. */}
      <div
        className={`mm-draggable fixed bottom-0 left-0 right-0 z-[70] flex h-[92dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-[0_-6px_40px_rgba(0,0,0,0.08)] md:bottom-auto md:left-1/2 md:top-1/2 md:h-[82dvh] md:max-h-[calc(100dvh-96px)] md:w-[840px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px] md:shadow-[0_20px_60px_rgba(0,0,0,0.12)] dark:bg-zinc-900 dark:shadow-[0_-6px_40px_rgba(0,0,0,0.4)] md:dark:shadow-[0_20px_60px_rgba(0,0,0,0.5)] ${closing ? 'mm-out-sheet' : 'mm-in-sheet'}`}
        style={{
          ['--mm-drag-y' as string]: `${dragY}px`,
          transition: settling ? 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
      >
        {/* Zona de arrastre (sólo móvil) — FUERA del scroll para que no tape la imagen.
            Ocupa h-9 en el flujo normal del modal, empujando el contenido hacia abajo. */}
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

        {/* Desktop Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista rápida"
          className="hidden md:flex absolute right-4 top-4 z-50 h-11 w-11 items-center justify-center rounded-full bg-surface-control text-ink-secondary transition-colors hover:bg-surface-hover active:scale-90"
        >
          <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">close</span>
        </button>

        {/* Contenedor desplazable */}
        <div
          ref={scrollRef}
          className="no-scrollbar flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain md:flex-row"
        >
          {/* Left: Image — flex-col + min-h-[56dvh] en el contenedor interno y botón absolute inset
              para evitar colapso de h-full dentro de un padre solo con min-height. */}
          <div className="relative z-0 flex min-h-[56dvh] w-full shrink-0 grow flex-col px-3 md:h-full md:min-h-0 md:w-[45%] md:grow-0 md:px-0 md:py-5 md:pl-5 md:pr-2.5">
            <div
              className="relative flex min-h-[56dvh] w-full flex-1 touch-pan-y items-center justify-center overflow-hidden rounded-[20px] bg-surface-media md:h-full md:min-h-0"
              {...swipeHandlers}
            >
              {galleryWithColor.length > 0 ? (
                <>
                  <button
                    type="button"
                    style={{
                      transform: `scale(${parallax.scale}) translateY(${parallax.y}px)`,
                      opacity: parallax.opacity,
                    }}
                    className="absolute inset-2 cursor-zoom-in md:inset-6"
                    onClick={() => setIsLightboxOpen(true)}
                    aria-label="Ver imagen ampliada"
                  >
                    <Image
                      alt={`${product.name} - Imagen ${currentImageIndex + 1}`}
                      className="img-reveal pointer-events-none object-contain transition-opacity duration-300"
                      src={galleryWithColor[currentImageIndex]}
                      fill
                      preload
                      fetchPriority="high"
                      sizes="(max-width: 768px) 100vw, 50vw"
                    />
                    <span className="absolute bottom-2 left-2 z-20 flex size-9 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">zoom_in</span>
                    </span>
                  </button>

                  {galleryWithColor.length > 1 && (
                    <>
                      <div className="absolute inset-y-0 left-0 flex items-center">
                        <button
                          type="button"
                          onClick={goPrevImage}
                          aria-label="Imagen anterior"
                          className="ml-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface/65 text-ink backdrop-blur-sm transition-colors hover:bg-surface"
                        >
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span>
                        </button>
                      </div>
                      <div className="absolute inset-y-0 right-0 flex items-center">
                        <button
                          type="button"
                          onClick={goNextImage}
                          aria-label="Imagen siguiente"
                          className="mr-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface/65 text-ink backdrop-blur-sm transition-colors hover:bg-surface"
                        >
                          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_right</span>
                        </button>
                      </div>
                      <div className="absolute bottom-3.5 left-0 right-0 z-10 flex justify-center gap-1.5 md:bottom-4">
                        {galleryWithColor.map((_, idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 w-1.5 rounded-full transition-colors ${idx === currentImageIndex ? 'bg-ink' : 'bg-white/60'}`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <span className="text-sm font-normal text-ink-muted">
                  {product.status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
                </span>
              )}

              {/* Badges on the image */}
              <ProductBadges
                tags={product.tags}
                status={product.status}
                isFeatured={product.is_featured}
                size="md"
              />

              {/* Action Buttons Container */}
              <div className="absolute right-3 top-3 z-[60] flex gap-2 md:right-3 md:top-3">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onClose}
                  aria-label="Cerrar"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink-secondary shadow-sm backdrop-blur-md transition-colors hover:bg-surface active:scale-90 md:hidden"
                >
                  <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">close</span>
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
            </div>
          </div>

          {/* Right: Content */}
          <div
            className="no-scrollbar mm-fade-in-delayed relative z-10 flex min-h-0 w-full shrink-0 flex-col rounded-t-[24px] bg-surface px-5 pt-5 pb-0 md:w-[55%] md:flex-1 md:shrink md:overflow-y-auto md:rounded-none md:px-6 md:pt-8 dark:bg-zinc-900"
          >
            <div className="min-w-0">
              <h2 className="mb-2 text-[22px] font-semibold leading-snug tracking-tight text-ink [overflow-wrap:break-word] md:mb-3 md:pr-10 md:text-3xl dark:text-zinc-100">
                {product.name}
              </h2>
              {isLoadingDetail && !product.description ? (
                <div className="mb-5 space-y-2" aria-hidden="true">
                  <div className="skeleton-shimmer h-3.5 w-full rounded" />
                  <div className="skeleton-shimmer h-3.5 w-11/12 rounded" />
                  <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
                </div>
              ) : (
                <p className="mb-5 text-sm font-normal leading-relaxed text-ink-secondary dark:text-zinc-400">
                  {product.description || 'Sin descripción disponible.'}
                </p>
              )}

              {/* Availability Notice (Agotado / Próximamente) */}
              <AvailabilityNotice status={product.status} />

              {/* Customization banner */}
              {product.customization_options && product.customization_options.length > 0 && (
                <div className="mb-5">
                  <CustomizationLabel options={product.customization_options} variant="modal" />
                </div>
              )}

              {/* Selector de color */}
              {variants.length > 0 && (
                <div className="mb-5">
                  <span className="mb-2.5 block text-xs font-semibold text-ink-muted dark:text-zinc-400">
                    Color:{' '}
                    <span className="ml-1 font-normal text-ink dark:text-zinc-200">
                      {selectedVariant?.name || '—'}
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {variants.map((v, i) => {
                      const hasOwnImage = Boolean(v.image);
                      const isActive = i === safeColorIndex;

                      return (
                        <button
                          key={`${v.hex}-${i}`}
                          type="button"
                          onClick={() => setSelectedColorIndex(i)}
                          aria-label={
                            hasOwnImage
                              ? `${v.name} (con foto propia)`
                              : v.name
                          }
                          aria-pressed={isActive}
                          title={v.name}
                          className={`mm-tap relative size-11 rounded-full border transition-colors ${
                            isActive
                              ? 'border-ink ring-2 ring-ink/20 ring-offset-1 dark:border-white dark:ring-white/20 dark:ring-offset-zinc-900'
                              : 'border-line-strong hover:border-ink-muted dark:border-zinc-700 dark:hover:border-zinc-500'
                          }`}
                          style={{ background: v.hex }}
                        >
                          {hasOwnImage && (
                            <span
                              className="absolute bottom-0.5 right-0.5 flex size-3 items-center justify-center rounded-full bg-surface shadow-sm"
                              aria-hidden="true"
                            >
                              <span className="material-symbols-outlined text-[9px] text-ink">image</span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Size selector */}
              {product.sizes && product.sizes.length > 0 && (
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="block text-xs font-semibold text-ink-muted dark:text-zinc-400">Talla</span>
                    <button
                      type="button"
                      onClick={() => setIsSizeGuideModalOpen(true)}
                      className="text-xs font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink dark:text-zinc-400 dark:hover:text-zinc-100"
                    >
                      Guía de tallas
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {product.sizes.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSelectedSize(s)}
                        className={`mm-tap h-10 min-w-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
                          s === selectedSize
                            ? 'bg-ink text-white dark:bg-white dark:text-zinc-900'
                            : 'bg-surface-control text-ink-secondary hover:bg-surface-hover dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Included Products List */}
              {product.is_set && (
                <div className="mb-5">
                  <h3 className="mb-4 text-[15px] font-semibold text-ink dark:text-zinc-100">
                    Incluye {product.included_products?.length || 0} productos
                  </h3>
                  <div className="flex flex-col gap-3">
                    {includedProductsData.map((item) => (
                      <div key={item.id} className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm transition-shadow hover:shadow-md md:p-4 dark:border-zinc-700 dark:bg-zinc-800">
                        <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
                          <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-canvas md:h-20 md:w-20 dark:bg-zinc-700">
                            {item.image_url ? (
                              <Image src={item.image_url} alt={item.name} fill className="img-reveal object-cover" sizes="80px" />
                            ) : (
                              <span className="material-symbols-outlined flex h-full w-full items-center justify-center text-[20px] text-ink-subtle" aria-hidden="true">image</span>
                            )}
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col pr-1">
                            <span className="truncate text-sm font-semibold leading-tight text-ink md:text-base dark:text-zinc-100">{item.name}</span>
                            {item.color_name && <span className="mt-1 truncate text-xs text-ink-muted dark:text-zinc-400">{item.color_name}</span>}
                          </div>
                        </div>
                        <Link
                          href={`/product?id=${item.id}`}
                          onClick={onClose}
                          className="flex-shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-ink-secondary active:scale-95 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                          Ver
                        </Link>
                      </div>
                    ))}
                    {product.included_products?.length && includedProductsData.length === 0 ? (
                      <p className="text-sm italic text-ink-muted dark:text-zinc-400">Cargando productos incluidos...</p>
                    ) : null}
                  </div>
                </div>
              )}


              {/* Extra info */}
              {(product.material || product.care_instructions) && (
                <div className="border-t border-line-subtle pt-4 dark:border-zinc-800">
                  {product.material && (
                    <p className="mb-1 text-xs font-normal text-ink-muted dark:text-zinc-400">
                      Material: {product.material}
                    </p>
                  )}
                  {product.care_instructions && (
                    <p className="text-xs font-normal text-ink-muted dark:text-zinc-400">
                      Cuidado: {product.care_instructions}
                    </p>
                  )}
                </div>
              )}

              {/* Related Products */}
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

        {/* Pie de acciones */}
        <div className="z-20 flex w-full shrink-0 items-center gap-2 border-t border-line-subtle bg-surface px-4 pt-2 pb-modal-footer md:ml-auto md:w-[55%] md:gap-3 md:px-6 dark:border-zinc-800 dark:bg-zinc-900">
          <Link
            href={`/product?id=${product.id}`}
            className="flex h-12 min-w-0 flex-1 items-center justify-center rounded-2xl bg-surface-control px-2 text-center text-[13px] font-semibold leading-tight text-ink transition-colors hover:bg-surface-skeleton active:scale-[0.97] md:text-sm dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Ver detalles
          </Link>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-whatsapp px-2 text-[13px] font-semibold text-white transition-colors hover:bg-whatsapp-hover active:scale-[0.97] md:text-sm"
            >
              <svg className="h-4 w-4 flex-shrink-0 fill-current" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232" />
              </svg>
              <span className="truncate">Consultar</span>
            </a>
          ) : (
            <span className="flex h-12 min-w-0 flex-1 cursor-not-allowed items-center justify-center rounded-2xl bg-surface-skeleton px-2 text-[13px] font-semibold text-ink-muted md:text-sm">
              Consultar
            </span>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={addToInquiryList}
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
                className="mm-in-pop absolute bottom-full right-0 z-30 mb-2 w-[230px] rounded-2xl bg-ink px-3 py-2.5 text-white shadow-lg"
              >
                <p className="text-[11px] leading-snug">
                  <strong className="font-semibold">Añade a tu lista</strong> y consulta varios
                  productos en <strong className="font-semibold">un solo mensaje</strong>.
                </p>
                <button
                  type="button"
                  onClick={dismissHint}
                  aria-label="Entendido, ocultar aviso"
                  className="mt-1.5 text-[11px] font-semibold text-white/80 underline underline-offset-2 hover:text-white"
                >
                  Entendido
                </button>
                <span
                  aria-hidden="true"
                  className="bg-ink absolute -bottom-1 right-5 size-2.5 rotate-45"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Visor a pantalla completa con zoom (Fase 8) */}
      <ImageLightbox
        isOpen={isLightboxOpen}
        images={galleryWithColor}
        index={currentImageIndex}
        alt={product.name}
        onClose={() => setIsLightboxOpen(false)}
        onIndexChange={setCurrentImageIndex}
      />

      {/* Size Guide Modal (Lightbox) — Fase 10: animación con CSS. */}
      {isSizeGuideModalOpen && (
        <div
          className="mm-in fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setIsSizeGuideModalOpen(false)}
        >
          <div className="relative flex flex-col items-end max-w-full max-h-[90vh]">
            <button
              className="mb-3 w-10 h-10 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors active:scale-90"
              onClick={() => setIsSizeGuideModalOpen(false)}
            >
              <span className="material-symbols-outlined text-[24px]">close</span>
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
              className="mm-in-pop max-w-full max-h-[calc(90vh-52px)] object-contain rounded-2xl bg-white p-2"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
}
