'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { IncludedProductSummary, Product } from '@/types/product';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { useSwipeGallery } from '@/hooks/useSwipeGallery';
import {
  getSelectedColor,
  getVariantAt,
  isSingleColorProduct,
  normalizeColorVariants,
} from '@/utils/productColor';
import { areSameImage } from '@/utils/imageSignature';
import { buildProductWhatsappMessage, buildWhatsappUrl } from '@/utils/whatsapp';
import { embroideryCharge, locationLabels } from '@/utils/embroidery';
import { logProductEvent } from '@/utils/productEvents';
import {
  addToInquiry,
  getInquiryServerSnapshot,
  getInquirySnapshot,
  parseInquiryRaw,
  removeFromInquiry,
  subscribeInquiry,
} from '@/utils/inquiryList';
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  parseFavoritesList,
  subscribeFavorites,
  toggleFavoriteStorage,
} from '@/utils/favorites';

/**
 * Clave de comparación de una URL de imagen: sin query ni hash, para que la
 * misma foto servida con distintos parámetros de transformación (ImageKit)
 * cuente como una sola imagen.
 */
export function normalizeImageKey(url: string): string {
  return url.split('#')[0].split('?')[0].trim();
}

interface UseProductDetailsOptions {
  product: Product;
  initialIncludedProducts?: IncludedProductSummary[];
  /** Ubicaciones de bordado elegidas por el cliente (ids). */
  embroideryLocations?: string[];
  /** Precio del bordado por ubicación, leído de settings. */
  embroideryPrice?: number;
  /** Selección que viene de la tarjeta del catálogo. */
  initialSize?: string | null;
  initialColorIndex?: number;
}

/**
 * Hook compartido entre `ProductModal` y `ProductDetailClient` (Fase 6).
 * Centraliza variantes de color, galería prioritaria con swipe, tallas,
 * carga de productos incluidos en sets, favoritos, lista de consulta y WhatsApp.
 */
export function useProductDetails({
  product,
  initialIncludedProducts,
  embroideryLocations,
  embroideryPrice,
  initialSize,
  initialColorIndex,
}: UseProductDetailsOptions) {
  const whatsappNumber = useWhatsappNumber();
  /* La talla no se preselecciona por defecto: el cliente debe elegirla. Si ya
     la eligió en la tarjeta, llega como selección inicial. Si falta, el aviso
     de talla pendiente se muestra al intentar consultar. */
  const [selectedSize, setSelectedSize] = useState<string | null>(() =>
    initialSize && (product.sizes || []).includes(initialSize) ? initialSize : null
  );
  /* Aviso de talla pendiente: se activa cuando el cliente intenta consultar
     sin haber elegido talla. Se limpia en cuanto elige una. */
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(
    typeof initialColorIndex === 'number' && initialColorIndex >= 0 ? initialColorIndex : 0
  );
  const [currentImageIndex, setCurrentImageIndex] = useState<number>(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [includedProducts, setIncludedProducts] = useState<IncludedProductSummary[]>(
    initialIncludedProducts || []
  );

  // Cargar productos incluidos cuando se trata de un set sin precarga SSR.
  useEffect(() => {
    if (initialIncludedProducts !== undefined) return;
    if (!product.is_set || !product.included_products || product.included_products.length === 0) {
      return;
    }

    let cancelled = false;
    const ids = product.included_products;
    (async () => {
      const { supabase } = await import('@/utils/supabase/client');
      const { data } = await supabase
        .from('products')
        .select('id, name, color_name, image_url')
        .in('id', ids)
        .neq('status', 'Oculto');

      if (!data || cancelled) return;
      const orderMap = new Map(ids.map((id, idx) => [id, idx]));
      const sorted = [...(data as IncludedProductSummary[])].sort(
        (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0)
      );
      setIncludedProducts(sorted);
    })();

    return () => {
      cancelled = true;
    };
  }, [product.is_set, product.included_products, initialIncludedProducts]);

  // Variantes y color seleccionado (soporta color_variants + fallback legacy).
  const variants = useMemo(() => normalizeColorVariants(product), [product]);
  const safeColorIndex = Math.min(selectedColorIndex, Math.max(variants.length - 1, 0));
  const selectedVariant = variants.length > 0 ? getVariantAt(variants, safeColorIndex) : undefined;
  const legacySelectedColor = getSelectedColor(
    product.color_hex_codes,
    product.color_name,
    safeColorIndex
  );
  const selectedColorLabel =
    selectedVariant?.name || legacySelectedColor?.label || product.color_name || '';

  const selectColor = useCallback(
    (index: number) => {
      setSelectedColorIndex(index);
      if (variants[index]?.image) {
        setCurrentImageIndex(0);
      }
    },
    [variants]
  );

  /* ¿El producto obliga a elegir talla? Solo si tiene tallas declaradas. */
  const requiresSize = (product.sizes?.length ?? 0) > 0;
  const sizeMissing = requiresSize && !selectedSize;

  /** Elige talla y limpia el aviso de talla pendiente. */
  const selectSize = useCallback((size: string) => {
    setSelectedSize(size);
    setSizeError(null);
  }, []);

  /* Galería combinada dando prioridad al inicio a la foto propia del color
     activo.

     El filtro anterior solo comparaba contra `image_url`, así que una URL
     repetida DENTRO de `gallery` (o la foto de la variante repetida en otra
     posición) sobrevivía y la imagen se pintaba dos veces. Ahora se deduplica
     el arreglo final completo, conservando el orden: la portada sigue primera.

     La comparación se hace sobre la URL normalizada (sin query ni hash): la
     misma foto servida con distintos parámetros de transformación de ImageKit
     es la misma imagen y no debe pintarse dos veces. */
  const galleryImages = useMemo(() => {
    const gallery = Array.isArray(product.gallery) ? product.gallery.filter(Boolean) : [];
    const cover = product.image_url || gallery[0] || '';
    const variantImage = selectedVariant?.image;

    /* La galería suele repetir la portada en su primera posición. Se quita de
       la lista antes de montar el arreglo: la portada entra una sola vez.
       La foto del color activo SUSTITUYE a la portada en la primera posición,
       no se añade delante: antes se anteponía y, como la foto de la variante
       suele ser la misma imagen con otra URL, el modal pintaba dos veces la
       misma foto hasta que terminaba la comparación por contenido. */
    const coverKey = cover ? normalizeImageKey(cover) : '';
    const rest = gallery.filter((url) => normalizeImageKey(url) !== coverKey);

    const ordered: string[] = [];
    if (variantImage) {
      /* Con color activo, su foto ocupa la portada. La portada original no se
         añade aparte: es la foto del color por defecto y casi siempre la misma
         imagen, así que meterla aquí la pintaba dos veces. */
      ordered.push(variantImage);
    } else if (cover) {
      ordered.push(cover);
    }
    ordered.push(...rest);

    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const url of ordered) {
      if (!url) continue;
      const key = normalizeImageKey(url);
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(url);
    }

    /* Las referencias de bordado se añaden AL FINAL y nunca se mezclan al
       inicio: la portada sigue siendo la foto real del producto. Si la
       referencia es la misma foto que ya está en la galería (misma URL
       normalizada), no se repite. */
    const refs = Array.isArray(product.embroidery_reference_images)
      ? product.embroidery_reference_images.filter(Boolean)
      : [];
    const uniqueRefs = refs.filter((r) => !seen.has(normalizeImageKey(r)));
    return uniqueRefs.length > 0 ? [...deduped, ...uniqueRefs] : deduped;
  }, [
    product.image_url,
    product.gallery,
    product.embroidery_reference_images,
    selectedVariant?.image,
  ]);

  /* Deduplicación por CONTENIDO de la galería.

     La portada (`image_url`) y la foto de una variante de color pueden ser la
     misma fotografía subida dos veces con URLs distintas: el filtro por URL de
     arriba no las reconoce como iguales y la galería del modal pintaba la
     portada dos veces seguidas. Aquí se comparan las firmas visuales y se
     descarta la repetición conservando el orden original. Si una imagen no se
     puede leer, se conserva. */
  const [visualDuplicateKeys, setVisualDuplicateKeys] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (galleryImages.length < 2) {
      setVisualDuplicateKeys([]);
      return;
    }

    (async () => {
      /* Las referencias de bordado NUNCA se descartan por parecerse a otra
         foto: son una imagen distinta a propósito (la prenda con bordado de
         ejemplo, marcada con marco dorado). Si se comparan por contenido,
         una referencia casi igual a la portada desaparecía de la galería. */
      const embroideryKeys = new Set(
        (product.embroidery_reference_images || []).map(normalizeImageKey)
      );

      const duplicates: string[] = [];
      const kept: string[] = [];
      for (const url of galleryImages) {
        const key = normalizeImageKey(url);
        if (embroideryKeys.has(key)) {
          kept.push(url);
          continue;
        }
        let repeated = false;
        for (const previous of kept) {
          if (embroideryKeys.has(normalizeImageKey(previous))) continue;
          if (await areSameImage(url, previous)) {
            repeated = true;
            break;
          }
        }
        if (repeated) duplicates.push(key);
        else kept.push(url);
      }
      if (!cancelled) setVisualDuplicateKeys(duplicates);
    })();

    return () => {
      cancelled = true;
    };
  }, [galleryImages, product.embroidery_reference_images]);

  const visibleGalleryImages = useMemo(() => {
    if (visualDuplicateKeys.length === 0) return galleryImages;
    const skip = new Set(visualDuplicateKeys);
    const filtered = galleryImages.filter((url) => !skip.has(normalizeImageKey(url)));
    return filtered.length > 0 ? filtered : galleryImages;
  }, [galleryImages, visualDuplicateKeys]);

  const effectiveImageIndex = currentImageIndex < visibleGalleryImages.length ? currentImageIndex : 0;

  const goNextImage = useCallback(
    () =>
      setCurrentImageIndex((prev) =>
        visibleGalleryImages.length <= 1 ? 0 : prev >= visibleGalleryImages.length - 1 ? 0 : prev + 1
      ),
    [visibleGalleryImages.length]
  );

  const goPrevImage = useCallback(
    () =>
      setCurrentImageIndex((prev) =>
        visibleGalleryImages.length <= 1 ? 0 : prev <= 0 ? visibleGalleryImages.length - 1 : prev - 1
      ),
    [visibleGalleryImages.length]
  );

  const swipeHandlers = useSwipeGallery(goNextImage, goPrevImage, visibleGalleryImages.length > 1);

  // Favoritos sincronizados vía store externo.
  const rawFavorites = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const favoriteIds = useMemo(() => parseFavoritesList(rawFavorites), [rawFavorites]);
  const isFavorite = favoriteIds.includes(product.id);

  const toggleFavorite = useCallback(() => {
    toggleFavoriteStorage(product.id);
  }, [product.id]);

  // Lista de consulta sincronizada vía store externo.
  const rawInquiry = useSyncExternalStore(
    subscribeInquiry,
    getInquirySnapshot,
    getInquiryServerSnapshot
  );
  const inInquiry = useMemo(
    () => parseInquiryRaw(rawInquiry).some((x) => x.id === product.id),
    [rawInquiry, product.id]
  );

  const toggleInquiry = useCallback(() => {
    if (inInquiry) {
      removeFromInquiry(product.id);
      /* Fase 48 — Evento de retiro de la lista. */
      logProductEvent(product.id, 'remove_from_list', 'inquiry_panel');
      return false;
    }
    if (sizeMissing) {
      setSizeError('Elige una talla disponible antes de añadir el producto.');
      return false;
    }
    /* Fase 48 — Evento de añadido a la lista. */
    logProductEvent(product.id, 'add_to_list', 'inquiry_panel');
    addToInquiry({
      id: product.id,
      name: product.name,
      color_name: selectedColorLabel,
      color_hex: selectedVariant?.hex || legacySelectedColor?.hex || undefined,
      single_color: isSingleColorProduct(product) || variants.length === 1,
      audience: product.audience || undefined,
      size: selectedSize || undefined,
      image_url: selectedVariant?.image || product.image_url,
      embroidery_locations: embroideryLocations?.length
        ? locationLabels(embroideryLocations)
        : undefined,
      /* Fase 47: el bordado se cobra por ubicación. */
      embroidery_price: embroideryLocations?.length
        ? embroideryCharge(embroideryLocations, embroideryPrice ?? 0)
        : undefined,
    });
    return true;
  }, [
    inInquiry,
    product.id,
    product.name,
    product.image_url,
    product.audience,
    product.tags,
    variants.length,
    selectedVariant?.image,
    selectedVariant?.hex,
    selectedColorLabel,
    selectedSize,
    sizeMissing,
    embroideryLocations,
    embroideryPrice,
  ]);

  // URL de WhatsApp lista para el botón principal.
  const whatsappUrl = useMemo(() => {
    if (sizeMissing) return '';
    const message = buildProductWhatsappMessage({
      id: product.id,
      name: product.name,
      isSet: product.is_set,
      selectedSize,
      selectedColorLabel,
      embroideryLocations: embroideryLocations?.length
        ? locationLabels(embroideryLocations)
        : undefined,
      /* Fase 47: el bordado se cobra por ubicación. */
      embroideryPrice: embroideryLocations?.length
        ? embroideryCharge(embroideryLocations, embroideryPrice ?? 0)
        : undefined,
    });
    return buildWhatsappUrl(whatsappNumber, message);
  }, [
    whatsappNumber,
    product.id,
    product.name,
    product.is_set,
    selectedSize,
    sizeMissing,
    selectedColorLabel,
    embroideryLocations,
    embroideryPrice,
  ]);

  return {
    selectedSize,
    setSelectedSize,
    selectSize,
    requiresSize,
    sizeMissing,
    sizeError,
    setSizeError,
    clearSizeError: () => setSizeError(null),
    variants,
    safeColorIndex,
    selectedVariant,
    selectedColorLabel,
    selectColor,
    galleryImages: visibleGalleryImages,
    currentImageIndex: effectiveImageIndex,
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
  };
}
