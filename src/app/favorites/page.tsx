'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { Product } from '@/types/product';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import ProductCard from '@/components/ui/ProductCard';
import InquiryPanel from '@/components/ui/InquiryPanel';
import { CARD_FIELDS } from '@/utils/catalogConstants';
import { sanitizeSearchTerm } from '@/utils/searchTerm';
import {
  FAVORITES_EVENT,
  FAVORITES_KEY,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  parseFavoritesList,
  readFavorites,
  toggleFavoriteStorage,
  subscribeFavorites,
} from '@/utils/favorites';

const ProductModal = dynamic(() => import('@/components/modals/ProductModal'), {
  ssr: false,
});

export default function FavoritesPage() {
  const rawFavorites = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const favorites = useMemo(() => parseFavoritesList(rawFavorites), [rawFavorites]);

  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const activeModalRequestRef = useRef<string | null>(null);

  const loadFavoriteProducts = useCallback(async (favIds: string[]) => {
    if (favIds.length === 0) {
      return { products: [] as Product[], error: false };
    }

    const { supabase } = await import('@/utils/supabase/client');
    const { data, error } = await supabase
      .from('products')
      .select(CARD_FIELDS)
      .in('id', favIds)
      .neq('status', 'Oculto')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error cargando favoritos:', error);
      return { products: [] as Product[], error: true };
    }

    const found = (data || []) as Product[];
    const foundIds = new Set(found.map((p) => p.id));
    if (foundIds.size !== favIds.length) {
      const cleaned = favIds.filter((id) => foundIds.has(id));
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(cleaned));
        window.dispatchEvent(new Event(FAVORITES_EVENT));
      } catch {
        /* sin almacenamiento: se ignora */
      }
    }

    return { products: found, error: false };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const favs = readFavorites();
      const res = await loadFavoriteProducts(favs);
      if (cancelled) return;
      setLoadError(res.error);
      if (!res.error) setProducts(res.products);
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [loadFavoriteProducts, reloadKey]);

  const toggleFavorite = (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    toggleFavoriteStorage(productId);
  };

  const openProductModal = (product: Product) => {
    const requestId = product.id;
    activeModalRequestRef.current = requestId;
    setSelectedProduct(product);
    setIsModalOpen(true);
    setIsLoadingDetail(true);

    (async () => {
      try {
        const { supabase } = await import('@/utils/supabase/client');
        const { data } = await supabase.from('products').select('*').eq('id', product.id).single();
        if (data && activeModalRequestRef.current === requestId) {
          setSelectedProduct(data as Product);
        }
      } catch {
        /* Mantiene los campos de tarjeta si falla la carga extendida. */
      } finally {
        if (activeModalRequestRef.current === requestId) {
          setIsLoadingDetail(false);
        }
      }
    })();
  };

  const normalizedQuery = sanitizeSearchTerm(searchQuery).toLowerCase();
  const displayProducts = useMemo(() => {
    const saved = products.filter((p) => favorites.includes(p.id));
    if (!normalizedQuery) return saved;
    return saved.filter(
      (p) =>
        p.name.toLowerCase().includes(normalizedQuery) ||
        p.category?.toLowerCase().includes(normalizedQuery) ||
        p.color_name?.toLowerCase().includes(normalizedQuery)
    );
  }, [products, favorites, normalizedQuery]);

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav">
      <TopAppBar onSearch={setSearchQuery} />

      <main className="mx-auto max-w-[1200px] px-5 pb-8 pt-6 md:px-6 md:pt-10">
        <header className="mb-6 md:mb-8">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-subtle">
                Tu selección
              </p>
              <h1 className="mt-2 text-balance text-[26px] font-semibold leading-tight tracking-[-0.035em] text-ink md:text-[36px]">
                Guardados
              </h1>
            </div>
            {!isLoading && favorites.length > 0 && (
              <span className="mb-1 flex shrink-0 items-center gap-1.5 rounded-full border border-line/90 bg-surface-subtle px-2.5 py-1 text-[11px] font-medium tabular-nums text-ink-secondary">
                <span
                  className="material-symbols-outlined text-[14px] text-heart"
                  style={{ fontVariationSettings: "'FILL' 1, 'wght' 300" }}
                  aria-hidden="true"
                >
                  favorite
                </span>
                {favorites.length}
              </span>
            )}
          </div>
          <p className="mt-2.5 max-w-[46ch] text-pretty text-[13px] font-normal leading-relaxed text-ink-secondary md:text-sm">
            Las prendas que marcas con el corazón se quedan aquí, listas para
            consultarlas juntas por WhatsApp.
          </p>
        </header>

        <section className="grid grid-cols-2 gap-1.5 md:grid-cols-3 md:gap-2 lg:grid-cols-4">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <article key={`sk-${i}`} className="flex min-w-0 flex-col">
                <div className="skeleton-shimmer mb-3 aspect-[3/4] w-full rounded-[20px] bg-surface-skeleton" />
                <div className="skeleton-shimmer mb-2 h-4 w-3/4 rounded-md bg-surface-skeleton" />
                <div className="skeleton-shimmer mb-3 h-3 w-1/2 rounded-md bg-surface-skeleton" />
                <div className="skeleton-shimmer h-8 w-24 rounded-xl bg-surface-skeleton" />
              </article>
            ))
          ) : loadError ? (
            <div className="col-span-2 py-20 text-center text-ink-muted md:col-span-3 lg:col-span-4">
              <span className="material-symbols-outlined mb-3 block text-[40px] text-line-strong" aria-hidden="true">
                wifi_off
              </span>
              <p className="mb-4 text-sm">No pudimos cargar tus guardados.</p>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setReloadKey((k) => k + 1);
                }}
                className="rounded-xl bg-[#2460DB] px-5 py-2.5 text-sm font-semibold text-white"
              >
                Reintentar
              </button>
            </div>
          ) : displayProducts.length === 0 ? (
            <div className="col-span-2 rounded-2xl border border-line/80 bg-surface px-6 py-14 text-center md:col-span-3 md:mx-auto md:max-w-[560px] md:py-16 lg:col-span-4">
              <span
                className="material-symbols-outlined mb-3 block text-[32px] text-line-strong"
                style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                aria-hidden="true"
              >
                {normalizedQuery ? 'search_off' : 'favorite'}
              </span>
              <h2 className="text-balance text-[15px] font-semibold tracking-tight text-ink">
                {normalizedQuery ? 'Sin coincidencias' : 'Tu lista está vacía'}
              </h2>
              <p className="mx-auto text-pretty mt-1.5 max-w-[36ch] text-[13px] leading-relaxed text-ink-muted">
                {normalizedQuery
                  ? `No encontramos guardados que coincidan con "${searchQuery}". Prueba con otro término.`
                  : 'Toca el corazón de una prenda en el catálogo y la encontrarás aquí.'}
              </p>
              {!normalizedQuery && (
                <Link
                  href="/"
                  className="mm-tap mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#2460DB] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  Explorar catálogo
                </Link>
              )}
            </div>
          ) : (
            displayProducts.map((product, i) => (
              <ProductCard
                key={product.id}
                product={product}
                index={i}
                isFavorite={favorites.includes(product.id)}
                onToggleFavorite={toggleFavorite}
                onClick={openProductModal}
                source="favorites"
              />
            ))
          )}
        </section>
      </main>

      <BottomNav />
      <InquiryPanel />

      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={selectedProduct}
        isLoadingDetail={isLoadingDetail}
      />
    </div>
  );
}
