'use client';

import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import type { Product } from '@/types/product';
import { getStoreSettings, seedSettingsCache } from '@/utils/settingsCache';
import TopAppBar from '@/components/navigation/TopAppBar';
import UtilityNav from '@/components/navigation/UtilityNav';
import BottomNav from '@/components/navigation/BottomNav';
import SiteFooter from '@/components/navigation/SiteFooter';
import ProductCard, { type ProductCardSelection } from '@/components/ui/ProductCard';
import {
  buildCatalogHref,
  CARD_FIELDS,
  PAGE_SIZE,
  type GenderFilter,
  type SizeFilter,
} from '@/utils/catalogConstants';
import CatalogFilters, {
  type CatalogSortKey,
  type CatalogViewMode,
} from '@/components/catalog/CatalogFilters';
import AdvancedFiltersSheet, {
  type AdvancedFilterValues,
} from '@/components/catalog/AdvancedFiltersSheet';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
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
  categories: { id: string; name: string; image_url?: string | null; icon?: string | null }[];
  settings: Record<string, string>;
  universities: { id: string; name: string; short_name: string | null; logo_url?: string | null }[];
  products: Product[];
  totalCount: number;
  activeCategory: string;
  activeGender: GenderFilter;
  activeSizes: SizeFilter[];
  availableOnly: boolean;
  activeUniversity: string;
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
  const [activeSizes, setActiveSizes] = useState<SizeFilter[]>(initial.activeSizes || []);
  const [availableOnly, setAvailableOnly] = useState(initial.availableOnly ?? false);
  const [activeUniversity, setActiveUniversity] = useState(initial.activeUniversity || '');
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const filtersSheet = useDelayedUnmount(isFiltersOpen, 230);
  const [categories] = useState<
    { id: string; name: string; image_url?: string | null; icon?: string | null }[]
  >(initial.categories);
  const [universities] = useState<
    { id: string; name: string; short_name: string | null; logo_url?: string | null }[]
  >(initial.universities || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  /* Fase 14: orden y vista del catálogo (controles de la barra «Ordenar por»). */
  const [sortBy, setSortBy] = useState<CatalogSortKey>('destacados');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('grid');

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
  /* La talla y el color elegidos en la tarjeta viajan al modal para que la
     selección no se pierda al abrir la ficha. */
  const [modalSelection, setModalSelection] = useState<ProductCardSelection | null>(null);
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
  const syncCatalogUrl = (
    nextCategory: string,
    nextGender: GenderFilter,
    nextSizes: SizeFilter[] = activeSizes,
    nextAvailableOnly: boolean = availableOnly,
    nextUniversity: string = activeUniversity
  ) => {
    window.history.replaceState(
      null,
      '',
      buildCatalogHref(nextCategory, nextGender, {
        sizes: nextSizes,
        availableOnly: nextAvailableOnly,
        universityId: nextUniversity,
      })
    );
  };

  const changeCategory = (name: string) => {
    setActiveCategory(name);
    syncCatalogUrl(name, activeGender);
  };

  const changeGender = (gender: GenderFilter) => {
    setActiveGender(gender);
    syncCatalogUrl(activeCategory, gender);
  };

  const changeUniversity = (universityId: string) => {
    setActiveUniversity(universityId);
    syncCatalogUrl(activeCategory, activeGender, activeSizes, availableOnly, universityId);
  };

  const applyAdvancedFilters = (values: AdvancedFilterValues) => {
    setActiveSizes(values.sizes);
    setAvailableOnly(values.availableOnly);
    syncCatalogUrl(activeCategory, activeGender, values.sizes, values.availableOnly);
    setIsFiltersOpen(false);
  };

  const resetFilters = () => {
    setActiveCategory('Todos');
    setActiveGender('Todos');
    setActiveSizes([]);
    setAvailableOnly(false);
    setActiveUniversity('');
    setSearchQuery('');
    setSearchResetKey((k) => k + 1);
    syncCatalogUrl('Todos', 'Todos', [], false, '');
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
        query = query.eq('audience', activeGender);
      }
      if (activeUniversity) {
        query = query.eq('university_id', activeUniversity);
      }
    if (activeSizes.length > 0) {
      query = query.overlaps('sizes', activeSizes);
    }
    if (availableOnly) {
      query = query.eq('status', 'Disponible');
      }
      const q = sanitizeSearchTerm(searchQuery);
      if (q) {
        query = query.or(`name.ilike.%${q}%,category.ilike.%${q}%`);
      }
      return query.range(from, from + PAGE_SIZE - 1);
    },
    [activeCategory, activeGender, activeSizes, availableOnly, activeUniversity, searchQuery]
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

  /* Fase 14: orden local sobre la página cargada. «Destacados» conserva el
     orden del servidor (destacados primero, luego order_index y fecha). */
  const sortedProducts = useMemo(() => {
    if (sortBy === 'destacados') return products;
    const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    return [...products].sort((a, b) =>
      sortBy === 'nombre-az'
        ? collator.compare(a.name, b.name)
        : collator.compare(b.name, a.name)
    );
  }, [products, sortBy]);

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

  const openProductModal = (product: Product, selection?: ProductCardSelection) => {
    // Fase 1: guardamos el id pedido para cancelar fetches anteriores (race condition)
    const requestId = product.id;
    activeModalRequestRef.current = requestId;

    setSelectedProduct(product);
    setModalSelection(selection ?? null);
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
    activeCategory !== 'Todos' ||
    activeGender !== 'Todos' ||
    activeSizes.length > 0 ||
    availableOnly ||
    Boolean(activeUniversity) ||
    searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav dark:bg-zinc-950 dark:text-zinc-100">
      <TopAppBar key={searchResetKey} onSearch={setSearchQuery} />
 <UtilityNav settings={settings} onOpenLocation={() => setIsLocationModalOpen(true)} />

 <main className="mx-auto max-w-[1200px] px-4 pt-5 md:pt-6">
 <h1 className="sr-only">Catálogo de uniformes médicos Mundo Medics</h1>

 {/* Filtros compactos */}
      <CatalogFilters
        categories={categories}
        activeCategory={activeCategory}
        activeGender={activeGender}
        universities={universities}
        activeUniversity={activeUniversity}
        advancedCount={activeSizes.length + (availableOnly ? 1 : 0)}
        sortBy={sortBy}
        viewMode={viewMode}
        onCategoryChange={changeCategory}
        onGenderChange={changeGender}
        onUniversityChange={changeUniversity}
        onSortChange={setSortBy}
        onViewChange={setViewMode}
        onOpenAdvanced={() => setIsFiltersOpen(true)}
      />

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
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2460DB] px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-zinc-900"
              >
                Reintentar
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="mm-in col-span-full w-full py-20 text-center text-ink-muted dark:text-zinc-400">
              <span className="material-symbols-outlined mb-3 block text-[40px] text-line-strong dark:text-zinc-700" aria-hidden="true">
                search_off
              </span>
              <p className="text-pretty text-sm">
                {searchQuery.trim().length > 0
                  ? 'Prueba con otra palabra o revisa la ortografía.'
                  : hasActiveFilter
                    ? 'No se encontraron productos con estos filtros.'
                    : 'Todavía no hay productos publicados.'}
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
            <div
              className={
                viewMode === 'list'
                  ? 'flex flex-col gap-5'
                  : 'grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4'
              }
            >
              {sortedProducts.map((product, i) => (
                <div
                  key={product.id}
                  className={viewMode === 'list' ? 'w-full max-w-[320px]' : 'min-w-0'}
                >
                  <ProductCard
                    product={product}
                    index={i}
                    isFavorite={favorites.includes(product.id)}
                    onToggleFavorite={toggleFavorite}
                    onClick={openProductModal}
                  />
                </div>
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
                className="rounded-2xl bg-[#2460DB] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {isLoadingMore ? 'Cargando…' : 'Ver más productos'}
              </button>
            </div>
          )}
        </section>
      </main>

      <SiteFooter />

    <BottomNav />

      {/* Fase 22: barra flotante con la lista de consulta.
          Sólo se pinta si el cliente ha guardado algún producto. */}
      <InquiryPanel />

      {filtersSheet.shouldRender && (
        <AdvancedFiltersSheet
          sizes={activeSizes}
          availableOnly={availableOnly}
          closing={filtersSheet.isLeaving}
          onApply={applyAdvancedFilters}
          onClose={() => setIsFiltersOpen(false)}
        />
      )}

      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={selectedProduct}
        isLoadingDetail={isLoadingDetail}
        initialSize={modalSelection?.size ?? null}
        initialColorIndex={modalSelection?.colorIndex ?? 0}
      />

      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        settings={settings}
      />
    </div>
  );
}
