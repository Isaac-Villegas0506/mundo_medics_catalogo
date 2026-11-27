'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import type { Product } from '@/types/product';
import { supabase } from '@/utils/supabase/client';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import ProductCard from '@/components/ui/ProductCard';
import { CARD_FIELDS } from '@/utils/catalogConstants';
import { readFavorites, toggleFavoriteStorage, FAVORITES_EVENT, FAVORITES_KEY } from '@/utils/favorites';

// Fase 2: modal rápido cargado bajo demanda cuando el usuario pulsa un guardado.
const ProductModal = dynamic(() => import('@/components/modals/ProductModal'), {
  ssr: false,
});

export default function FavoritesPage() {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const activeModalRequestRef = useRef<string | null>(null);

  const fetchFavoriteProducts = useCallback(async (favIds: string[]) => {
    if (favIds.length === 0) {
      setProducts([]);
      setLoadError(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(false);
    const { data, error } = await supabase
      .from('products')
      .select(CARD_FIELDS)
      .in('id', favIds)
      .neq('status', 'Oculto')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error cargando favoritos:', error);
      setLoadError(true);
      setIsLoading(false);
      return;
    }

    const found = (data || []) as Product[];
    const foundIds = new Set(found.map((p) => p.id));
    if (foundIds.size !== favIds.length) {
      const cleaned = favIds.filter((id) => foundIds.has(id));
      setFavorites(cleaned);
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(cleaned));
      } catch {
        /* sin almacenamiento: se ignora */
      }
    }

    setProducts(found);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const loadFavs = () => {
      const favs = readFavorites();
      setFavorites(favs);
      void fetchFavoriteProducts(favs);
    };
    loadFavs();

    window.addEventListener(FAVORITES_EVENT, loadFavs);
    return () => window.removeEventListener(FAVORITES_EVENT, loadFavs);
  }, [fetchFavoriteProducts]);

  const toggleFavorite = (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    setFavorites(toggleFavoriteStorage(productId));
  };

  const openProductModal = (product: Product) => {
    const requestId = product.id;
    activeModalRequestRef.current = requestId;
    setSelectedProduct(product);
    setIsModalOpen(true);
    (async () => {
      const { data } = await supabase.from('products').select('*').eq('id', product.id).single();
      if (data && activeModalRequestRef.current === requestId) {
        setSelectedProduct(data as Product);
      }
    })();
  };

  const displayProducts = products.filter((p) => favorites.includes(p.id));

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav">
      <TopAppBar />

      <main className="mx-auto max-w-[1200px] px-5 pb-8 pt-6">
        <h1 className="mb-6 text-[26px] font-semibold tracking-tight text-ink">Guardados</h1>

        <section className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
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
                onClick={() => fetchFavoriteProducts(favorites)}
                className="rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white"
              >
                Reintentar
              </button>
            </div>
          ) : displayProducts.length === 0 ? (
            <div className="col-span-2 py-20 text-center text-ink-muted md:col-span-3 lg:col-span-4">
              Aún no has guardado ningún producto.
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
              />
            ))
          )}
        </section>
      </main>

      <BottomNav />

      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={selectedProduct}
      />
    </div>
  );
}
