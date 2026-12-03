'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { IncludedProductSummary, Product } from '@/types/product';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { useSwipeGallery } from '@/hooks/useSwipeGallery';
import { getSelectedColor, getVariantAt, normalizeColorVariants } from '@/utils/productColor';
import { buildProductWhatsappMessage, buildWhatsappUrl } from '@/utils/whatsapp';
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

interface UseProductDetailsOptions {
  product: Product;
  initialIncludedProducts?: IncludedProductSummary[];
}

/**
 * Hook compartido entre `ProductModal` y `ProductDetailClient` (Fase 6).
 * Centraliza variantes de color, galería prioritaria con swipe, tallas,
 * carga de productos incluidos en sets, favoritos, lista de consulta y WhatsApp.
 */
export function useProductDetails({ product, initialIncludedProducts }: UseProductDetailsOptions) {
  const whatsappNumber = useWhatsappNumber();
  const [selectedSize, setSelectedSize] = useState<string | null>(product.sizes?.[0] || null);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(0);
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

  // Galería combinada dando prioridad al inicio a la foto propia del color activo.
  const galleryImages = useMemo(() => {
    const base: string[] = [];
    if (product.image_url) base.push(product.image_url);
    if (Array.isArray(product.gallery)) {
      base.push(...product.gallery.filter((img) => img !== product.image_url));
    }
    const variantImage = selectedVariant?.image;
    if (!variantImage) return base;
    return [variantImage, ...base.filter((img) => img !== variantImage)];
  }, [product.image_url, product.gallery, selectedVariant?.image]);

  const effectiveImageIndex = currentImageIndex < galleryImages.length ? currentImageIndex : 0;

  const goNextImage = useCallback(
    () =>
      setCurrentImageIndex((prev) =>
        galleryImages.length <= 1 ? 0 : prev >= galleryImages.length - 1 ? 0 : prev + 1
      ),
    [galleryImages.length]
  );

  const goPrevImage = useCallback(
    () =>
      setCurrentImageIndex((prev) =>
        galleryImages.length <= 1 ? 0 : prev <= 0 ? galleryImages.length - 1 : prev - 1
      ),
    [galleryImages.length]
  );

  const swipeHandlers = useSwipeGallery(goNextImage, goPrevImage, galleryImages.length > 1);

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
      return false;
    }
    addToInquiry({
      id: product.id,
      name: product.name,
      color_name: selectedColorLabel,
      size: selectedSize || undefined,
      image_url: product.image_url,
    });
    return true;
  }, [inInquiry, product.id, product.name, product.image_url, selectedColorLabel, selectedSize]);

  // URL de WhatsApp lista para el botón principal.
  const whatsappUrl = useMemo(() => {
    const message = buildProductWhatsappMessage({
      id: product.id,
      name: product.name,
      isSet: product.is_set,
      selectedSize,
      selectedColorLabel,
    });
    return buildWhatsappUrl(whatsappNumber, message);
  }, [whatsappNumber, product.id, product.name, product.is_set, selectedSize, selectedColorLabel]);

  return {
    selectedSize,
    setSelectedSize,
    variants,
    safeColorIndex,
    selectedVariant,
    selectedColorLabel,
    selectColor,
    galleryImages,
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
