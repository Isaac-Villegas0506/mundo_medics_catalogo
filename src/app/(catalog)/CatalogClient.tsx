'use client';

import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import type { Product } from '@/types/product';
import { getStoreSettings, seedSettingsCache } from '@/utils/settingsCache';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import ProductCard from '@/components/ui/ProductCard';
import {
  buildCatalogHref,
  CARD_FIELDS,
  GENDER_FILTERS,
  PAGE_SIZE,
  type GenderFilter,
} from '@/utils/catalogConstants';
import { sanitizeSearchTerm } from '@/utils/searchTerm';
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  parseFavoritesList,
  subscribeFavorites,
  toggleFavoriteStorage,
} from '@/utils/favorites';
import InquiryPanel from '@/components/ui/InquiryPanel';

/**
 * Fase 9 (rendimiento): los modales se cargan BAJO DEMANDA.
 *
 * ProductModal tiene 17 usos de motion y su propio carrusel; LocationModal otros
 * 3. Antes viajaban en el bundle inicial de la portada aunque solo se abren al
 * pulsar una tarjeta o «Dirección». Con `dynamic` se descargan al abrirse.
 *
 * Medido con Lighthouse móvil: el chunk de framer-motion + react-dom era el
 * responsable de ~944 ms de Total Blocking Time.
 */
const ProductModal = dynamic(() => import('@/components/modals/ProductModal'), {
  ssr: false,
});

const LocationModal = dynamic(() => import('@/components/modals/LocationModal'), {
  ssr: false,
});

export interface CatalogInitialData {
  categories: { id: string; name: string }[];
  settings: Record<string, string>;
  products: Product[];
  totalCount: number;
  activeCategory: string;
  activeGender: GenderFilter;
  /** Fase 1: true si Supabase falló durante el SSR (mostrar botón Reintentar). */
  initialError?: boolean;
}

/**
 * Fase 5 (9.1/9.2): esta parte es cliente porque necesita estado (búsqueda,
 * filtro, favoritos, modales). El CONTENIDO inicial llega ya renderizado del
 * servidor, así que no hay pantalla vacía ni esqueleto en la primera visita.
 */
export default function CatalogClient({ initial }: { initial: CatalogInitialData }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState(initial.activeCategory);
  const [activeGender, setActiveGender] = useState<GenderFilter>(initial.activeGender || 'Todos');
  const [categories] = useState<{ id: string; name: string }[]>(initial.categories);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);

  const [products, setProducts] = useState<Product[]>(initial.products);
  const [totalCount, setTotalCount] = useState(initial.totalCount);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Fase 1: initialError propaga el fallo SSR al cliente para mostrar Reintentar
  const [loadError, setLoadError] = useState(!!initial.initialError);
  const [reloadKey, setReloadKey] = useState(0);
  // Fase 1: ref para evitar race condition en openProductModal
  const activeModalRequestRef = React.useRef<string | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  /* Fase 13: mientras se carga la ficha completa, el modal muestra esqueletos
     en los bloques que aún no tienen datos, en vez de "Sin descripción" y luego
     cambiar de golpe. */
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const rawFavorites = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const favorites = useMemo(() => parseFavoritesList(rawFavorites), [rawFavorites]);
  // Fase 2: precargar settingsCache en el navegador usando lo recibido del SSR
  // antes de que monten los efectos de TopAppBar / BottomNav / InquiryPanel.
  const [settings, setSettings] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      seedSettingsCache(initial.settings);
    }
    return initial.settings;
  });

  /**
   * Fase 7: mantiene categoría y género reflejados en la URL (`/?category=...&gender=...`)
   * para compartir enlaces y restaurar filtros con el botón «atrás».
   */
  const syncCatalogUrl = (nextCategory: string, nextGender: GenderFilter) => {
    window.history.replaceState(null, '', buildCatalogHref(nextCategory, nextGender));
  };

  const changeCategory = (name: string) => {
    setActiveCategory(name);
    syncCatalogUrl(name, activeGender);
  };

  const changeGender = (gender: GenderFilter) => {
    setActiveGender(gender);
    syncCatalogUrl(activeCategory, gender);
  };

  const resetFilters = () => {
    setActiveCategory('Todos');
    setActiveGender('Todos');
    setSearchQuery('');
    setSearchResetKey((k) => k + 1);
    syncCatalogUrl('Todos', 'Todos');
  };

  const toggleFavorite = (e: React.MouseEvent, productId: string) => {
    e.stopPropagation();
    toggleFavoriteStorage(productId);
  };

  // Refresca los ajustes públicos si el panel los cambia.
  useEffect(() => {
    const onSettingsUpdated = async () => {
      const fresh = await getStoreSettings(true);
      setSettings(fresh);
    };
    window.addEventListener('settingsUpdated', onSettingsUpdated);
    return () => window.removeEventListener('settingsUpdated', onSettingsUpdated);
  }, []);

  /**
   * Fase 6 (rendimiento): el cliente de Supabase se importa de forma dinámica.
   *
   * En la primera visita la portada NO necesita Supabase en el navegador: los
   * datos llegan renderizados del servidor. Importarlo arriba arrastraba
   * auth + realtime (~260 KB sin comprimir) al bundle inicial de una página
   * pública. Solo se descarga cuando el usuario filtra, busca o pide más.
   */
  const fetchProductsPage = useCallback(
    async (from: number) => {
      const { supabase } = await import('@/utils/supabase/client');
      let query = supabase
        .from('products')
        .select(CARD_FIELDS, { count: 'exact' })
        /* Fase 18: mismo criterio que el servidor — destacados primero, en el
           orden definido en el panel, y después por fecha. Sin esto, al filtrar
           o buscar el orden cambiaba respecto a la carga inicial. */
        .order('is_featured', { ascending: false })
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: false })
        // Fase 1: defensa en profundidad — RLS ya filtra, pero lo explicitamos aquí
        .neq('status', 'Oculto');

      if (activeCategory !== 'Todos') {
        query = query.eq('category', activeCategory);
      }
      if (activeGender !== 'Todos') {
        query = query.contains('tags', [activeGender]);
      }
      const q = sanitizeSearchTerm(searchQuery);
      if (q) {
        query = query.or(`name.ilike.%${q}%,category.ilike.%${q}%`);
      }
      return query.range(from, from + PAGE_SIZE - 1);
    },
    [activeCategory, activeGender, searchQuery]
  );

  // Primera página. Se salta la carga inicial: esos datos ya vienen del servidor.
  const isFirstRun = React.useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(false);
      
      const { data, count, error } = await fetchProductsPage(0);
      if (cancelled) return;
      if (error) {
        console.error('Error fetching products:', error);
        setLoadError(true);
      } else if (data) {
        setProducts(data as Product[]);
        if (typeof count === 'number') setTotalCount(count);
      }
      setIsLoading(false);
    })();
    return () => { cancelled = true; };
  }, [fetchProductsPage, reloadKey]);

  const hasMore = products.length < totalCount;

  const loadMore = async () => {
    setIsLoadingMore(true);
    const from = products.length;
    
    const { data, error } = await fetchProductsPage(from);
    if (!error && data) {
      setProducts(prev => [...prev, ...(data as Product[])]);
    } else if (error) {
      console.error('Error loading more products:', error);
    }
    setIsLoadingMore(false);
  };

  const openProductModal = (product: Product) => {
    // Fase 1: guardamos el id pedido para cancelar fetches anteriores (race condition)
    const requestId = product.id;
    activeModalRequestRef.current = requestId;

    setSelectedProduct(product);
    setIsModalOpen(true);
    setIsLoadingDetail(true);
    // La tarjeta trae solo los campos básicos; cargamos la ficha completa en paralelo.
    (async () => {
      try {
        const { supabase } = await import('@/utils/supabase/client');
        const { data } = await supabase.from('products').select('*').eq('id', product.id).single();
        // Solo aplicamos si este sigue siendo el modal activo
        if (data && activeModalRequestRef.current === requestId) {
          setSelectedProduct(data as Product);
        }
      } catch {
        /* Si falla, el modal se queda con los datos básicos de la tarjeta. */
      } finally {
        if (activeModalRequestRef.current === requestId) {
          setIsLoadingDetail(false);
        }
      }
    })();
  };

  const hasActiveFilter =
    activeCategory !== 'Todos' || activeGender !== 'Todos' || searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav dark:bg-zinc-950 dark:text-zinc-100">
      <TopAppBar key={searchResetKey} onSearch={setSearchQuery} />

      <main className="mx-auto max-w-[1200px] px-4 pt-5">
        {/* Social & Location Badges — mx-auto w-max evita recorte izquierdo al desbordar en móviles estrechos */}
        <section aria-label="Accesos rápidos y redes" className="no-scrollbar -mx-4 mb-5 overflow-x-auto px-4 pb-1">
          <div className="mx-auto flex w-max gap-2.5">
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-accent/15 bg-accent-soft px-3.5 py-1.5 text-sm font-semibold text-accent shadow-sm transition-colors hover:bg-accent-hover dark:border-transparent dark:bg-[#1f4ed8]/20 dark:text-[#60a5fa] dark:hover:bg-[#1f4ed8]/30"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">location_on</span>
            Dirección
          </button>

          {settings.show_instagram !== 'false' && (
            <a
              href={settings.instagram_url || 'https://instagram.com'}
              target="_blank"
              rel="noopener noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-surface px-3.5 py-1.5 text-sm font-medium text-brand-instagram shadow-sm transition-colors hover:bg-canvas dark:border-white/10 dark:bg-zinc-800 dark:text-[#f472b6] dark:hover:bg-zinc-700"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" /></svg>
              Instagram
            </a>
          )}

          {settings.show_tiktok !== 'false' && (
            <a
              href={settings.tiktok_url || 'https://tiktok.com'}
              target="_blank"
              rel="noopener noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-surface px-3.5 py-1.5 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-canvas dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" /></svg>
              TikTok
            </a>
          )}

          {settings.show_facebook !== 'false' && (
            <a
              href={settings.facebook_url || 'https://facebook.com'}
              target="_blank"
              rel="noopener noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-surface px-3.5 py-1.5 text-sm font-medium text-brand-facebook shadow-sm transition-colors hover:bg-canvas dark:border-white/10 dark:bg-zinc-800 dark:text-[#60a5fa] dark:hover:bg-zinc-700"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z" /></svg>
              Facebook
            </a>
          )}
          </div>
        </section>

        {/* Category Chips */}
        <section aria-label="Filtrar por categoría" className="no-scrollbar -mx-4 mb-3 overflow-x-auto px-4">
          <div className="flex w-max gap-2 pb-1">
            <button
              type="button"
              onClick={() => changeCategory('Todos')}
              aria-pressed={activeCategory === 'Todos'}
              className={`mm-tap whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                activeCategory === 'Todos'
                  ? 'bg-ink text-white dark:bg-white dark:text-zinc-900'
                  : 'border border-black/[0.10] bg-surface text-ink-secondary hover:bg-line-subtle dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
              }`}
            >
              Todos
            </button>
            {categories.map((cat) => {
              const active = cat.name === activeCategory;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => changeCategory(cat.name)}
                  aria-pressed={active}
                  className={`mm-tap whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                    active
                      ? 'bg-ink text-white dark:bg-white dark:text-zinc-900'
                      : 'border border-black/[0.10] bg-surface text-ink-secondary hover:bg-line-subtle dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Gender Filter Chips (Fase 7) */}
        <section aria-label="Filtrar por género" className="no-scrollbar -mx-4 mb-5 overflow-x-auto px-4">
          <div className="flex w-max items-center gap-2 pb-1">
            <span className="mr-0.5 text-xs font-medium text-ink-muted dark:text-zinc-400">
              Género:
            </span>
            {GENDER_FILTERS.map((gender) => {
              const active = gender === activeGender;
              return (
                <button
                  key={gender}
                  type="button"
                  onClick={() => changeGender(gender)}
                  aria-pressed={active}
                  className={`mm-tap min-h-9 whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold transition-colors duration-200 ${
                    active
                      ? 'bg-ink-secondary text-white dark:bg-zinc-200 dark:text-zinc-900'
                      : 'border border-black/[0.08] bg-surface-subtle text-ink-secondary hover:bg-line-subtle dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {gender}
                </button>
              );
            })}
          </div>
        </section>

        {/* Search result label */}
        {searchQuery.trim().length > 0 && !isLoading && (
          <p className="mb-4 text-sm text-ink-muted">
            {totalCount === 0
              ? `Sin resultados para "${searchQuery}"`
              : `${totalCount} resultado${totalCount !== 1 ? 's' : ''} para "${searchQuery}"`}
          </p>
        )}

        {/* Product Grid */}
        <section className="relative">
          {isLoading ? (
            <div className="mm-in grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <article key={`sk-${i}`} className="flex min-w-0 flex-col">
                  <div className="skeleton-shimmer mb-3 aspect-[3/4] w-full rounded-[18px] bg-surface-skeleton dark:bg-zinc-800" />
                  <div className="skeleton-shimmer mb-2 h-4 w-3/4 rounded-md bg-surface-skeleton dark:bg-zinc-800" />
                  <div className="skeleton-shimmer mb-3 h-3 w-1/2 rounded-md bg-surface-skeleton dark:bg-zinc-800" />
                  <div className="skeleton-shimmer h-7 w-20 rounded-lg bg-surface-skeleton dark:bg-zinc-800" />
                </article>
              ))}
            </div>
          ) : loadError ? (
            <div className="mm-in col-span-full w-full py-20 text-center text-ink-muted dark:text-zinc-400">
              <span className="material-symbols-outlined mb-3 block text-[40px] text-line-strong dark:text-zinc-700" aria-hidden="true">
                wifi_off
              </span>
              <p className="mb-4 text-sm">No pudimos cargar los productos.</p>
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                Reintentar
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="mm-in col-span-full w-full py-20 text-center text-ink-muted dark:text-zinc-400">
              <span className="material-symbols-outlined mb-3 block text-[40px] text-line-strong dark:text-zinc-700" aria-hidden="true">
                search_off
              </span>
              <p className="text-sm">No se encontraron productos.</p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
              {products.map((product, i) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={i}
                  isFavorite={favorites.includes(product.id)}
                  onToggleFavorite={toggleFavorite}
                  onClick={openProductModal}
                />
              ))}
            </div>
          )}

          {/* Cargar más */}
          {hasMore && !isLoading && (
            <div className="mt-8 flex justify-center pb-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="rounded-2xl bg-ink px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-ink-secondary active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {isLoadingMore ? 'Cargando…' : 'Ver más productos'}
              </button>
            </div>
          )}
        </section>
      </main>

      <BottomNav />

      {/* Fase 22: barra flotante con la lista de consulta.
          Sólo se pinta si el cliente ha guardado algún producto. */}
      <InquiryPanel />

      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={selectedProduct}
        isLoadingDetail={isLoadingDetail}
      />

      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        settings={settings}
      />
    </div>
  );
}
