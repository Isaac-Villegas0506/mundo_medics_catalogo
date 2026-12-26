'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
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
} from '@/utils/catalogConstants';
import CatalogFilters, {
  type CatalogSortKey,
  type CatalogViewMode,
} from '@/components/catalog/CatalogFilters';
import {
  buildSearchIndex,
  getSuggestions,
  searchProducts,
  type SearchCareer,
  type SearchUniversity,
} from '@/utils/search/engine';
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  parseFavoritesList,
  subscribeFavorites,
  toggleFavoriteStorage,
} from '@/utils/favorites';
import InquiryPanel from '@/components/ui/InquiryPanel';
import { logFilterApply, logSearch } from '@/utils/productEvents';
import {
  attachRanking,
  buildRankingMap,
  rankProducts,
  type ProductRankingRow,
} from '@/utils/productRanking';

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
  settings: Record<string, string>;
  universities: { id: string; name: string; short_name: string | null; logo_url?: string | null }[];
  /** Carreras globales (id + nombre) para indexar la búsqueda. */
  careers?: SearchCareer[];
  /** Todos los productos visibles: corpus del buscador. */
  searchProducts?: Product[];
  products: Product[];
  totalCount: number;
  activeGender: GenderFilter;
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
  const [activeGender, setActiveGender] = useState<GenderFilter>(initial.activeGender || 'Todos');
  const [activeUniversity, setActiveUniversity] = useState(initial.activeUniversity || '');
  const [universities] = useState<
    { id: string; name: string; short_name: string | null; logo_url?: string | null }[]
  >(initial.universities || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [careers] = useState<SearchCareer[]>(initial.careers ?? []);
  /* Fase 14: orden y vista del catálogo (controles de la barra «Ordenar por»).
     Fase 52: el orden por defecto es «Recomendados» (ranking inteligente). */
  const [sortBy, setSortBy] = useState<CatalogSortKey>('recomendados');
  const [viewMode, setViewMode] = useState<CatalogViewMode>('grid');

  const [products, setProducts] = useState<Product[]>(initial.products);
  const [totalCount, setTotalCount] = useState(initial.totalCount);
  /* Corpus completo del buscador (todos los visibles, sin paginar). Se
     construye una vez en el servidor y se reindexa solo si cambia. */
  const [corpus] = useState<Product[]>(
    () => initial.searchProducts ?? initial.products
  );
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

  /** Mantiene género y universidad reflejados en la URL. */
  const syncCatalogUrl = (
    nextGender: GenderFilter,
    nextUniversity: string = activeUniversity
  ) => {
    window.history.replaceState(
      null,
      '',
      buildCatalogHref('Todos', nextGender, {
        universityId: nextUniversity,
      })
    );
  };

  const changeGender = (gender: GenderFilter) => {
    setActiveGender(gender);
    syncCatalogUrl(gender);
    /* Fase 48 — Filtro aplicado: se guarda qué se filtró. */
    logFilterApply('catalog', { filter: 'gender', value: gender });
  };

  const changeUniversity = (universityId: string) => {
    setActiveUniversity(universityId);
    syncCatalogUrl(activeGender, universityId);
    logFilterApply('catalog', { filter: 'university', value: universityId || 'all' });
  };

  const resetFilters = () => {
    setActiveGender('Todos');
    setActiveUniversity('');
    setSearchQuery('');
    setSearchResetKey((k) => k + 1);
    syncCatalogUrl('Todos', '');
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

      if (activeGender !== 'Todos') {
        query = query.eq('audience', activeGender);
      }
      if (activeUniversity) {
        query = query.eq('university_id', activeUniversity);
      }

      /* Fase 43 / Fase 52 — La página se ordena con el ranking inteligente
         (puntuación + diversidad + exploración). Como el catálogo es pequeño,
         se trae el conjunto filtrado completo y se pagina en memoria; así el
         orden es coherente entre la carga inicial (SSR) y «Ver más». */
      const [productsRes, rankingRes] = await Promise.all([
        query.limit(500),
        supabase
          .from('product_ranking')
          .select(
            'product_id, category, open_rate, add_rate, novelty, size_score, score, category_score, confidence, rotation_key, exploration_priority'
          )
          .limit(2000),
      ]);

      if (productsRes.error) {
        return { data: null, count: null, error: productsRes.error };
      }

      /* Si la migración 019 aún no está aplicada, el ranking llega vacío y el
         orden cae al criterio estable de siempre (destacados, orden, fecha). */
      const rankingMap = buildRankingMap(
        (rankingRes.data || []) as ProductRankingRow[]
      );

      const sorted = attachRanking(
        rankProducts((productsRes.data || []) as unknown as Product[], rankingMap, {
          pageSize: PAGE_SIZE,
        }),
        rankingMap
      );

      return {
        data: sorted.slice(from, from + PAGE_SIZE),
        count: sorted.length,
        error: null,
      };
    },
    [activeGender, activeUniversity]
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

  /* ── Buscador inteligente ─────────────────────────────────────────────
     El índice se construye UNA vez sobre el corpus completo y solo se
     reconstruye si cambian los productos, universidades o carreras. La
     consulta se aplica con debounce para no recalcular en cada pulsación. */
  const searchIndex = useMemo(
    () =>
      buildSearchIndex(
        corpus,
        universities as SearchUniversity[],
        careers
      ),
    [corpus, universities, careers]
  );

  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const value = searchQuery.trim();
    const timer = setTimeout(() => setDebouncedQuery(value), value ? 180 : 0);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isSearching = searchQuery.trim().length > 0;

  /* Resultado de la búsqueda local, ya combinado con los filtros activos
     (universidad y género). La relevancia manda; el orden manual solo se
     aplica si el usuario elige A-Z / Z-A. */
  const searchResult = useMemo(() => {
    if (!debouncedQuery) return null;
    const raw = searchProducts(searchIndex, debouncedQuery);
    const filtered = raw.hits.filter((hit) => {
      if (activeGender !== 'Todos' && hit.product.audience !== activeGender) return false;
      if (activeUniversity && hit.product.university_id !== activeUniversity) return false;
      return true;
    });
    return { ...raw, hits: filtered };
  }, [searchIndex, debouncedQuery, activeGender, activeUniversity]);

  /* Fase 48 — Registra la búsqueda cuando el texto ya está estabilizado.
     Se guarda el texto exacto y cuántos resultados devolvió (0 = sin
     resultados, para poder listar las búsquedas vacías en el panel). */
  useEffect(() => {
    if (!debouncedQuery) return;
    const count = searchResult?.hits.length ?? 0;
    logSearch(debouncedQuery, count);
  }, [debouncedQuery, searchResult]);

  /* Cuántos resultados de búsqueda se muestran (paginación local). El contador
     se reinicia solo cuando cambia la consulta o un filtro, sin efecto. */
  const searchKey = `${debouncedQuery}|${activeGender}|${activeUniversity}`;
  const [visibleState, setVisibleState] = useState({ key: searchKey, count: PAGE_SIZE });
  const searchVisibleCount =
    visibleState.key === searchKey ? visibleState.count : PAGE_SIZE;
  const showMoreSearch = () =>
    setVisibleState({ key: searchKey, count: searchVisibleCount + PAGE_SIZE });

  const searchProductsList = useMemo(
    () => (searchResult ? searchResult.hits.map((hit) => hit.product) : []),
    [searchResult]
  );

  /* Lista final que pinta la rejilla: resultados de búsqueda o catálogo. */
  const baseProducts = searchResult ? searchProductsList : products;

  /* Fase 14: orden local sobre la página cargada. «Recomendados» conserva el
     orden del servidor (ranking inteligente); «Destacados» conserva el orden
     de siempre (destacados primero, luego order_index y fecha). En búsqueda,
     ambos conservan el orden de relevancia. */
  const sortedProducts = useMemo(() => {
    if (sortBy === 'recomendados' || sortBy === 'destacados') return baseProducts;
    const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    return [...baseProducts].sort((a, b) =>
      sortBy === 'nombre-az'
        ? collator.compare(a.name, b.name)
        : collator.compare(b.name, a.name)
    );
  }, [baseProducts, sortBy]);

  const visibleProducts = searchResult
    ? sortedProducts.slice(0, searchVisibleCount)
    : sortedProducts;

  const searchTotal = searchResult ? searchResult.hits.length : 0;
  const displayTotal = searchResult ? searchTotal : totalCount;

  const hasMore = searchResult
    ? searchVisibleCount < searchTotal
    : products.length < totalCount;

  /* Guardas contra solicitudes duplicadas: si ya hay una carga en curso o no
     quedan más productos, el observer no vuelve a pedir página. */
  const loadingMoreRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    seenIdsRef.current = new Set(products.map((p) => p.id));
  }, [products]);

  const loadMore = async () => {
    if (searchResult) {
      showMoreSearch();
      return;
    }
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const from = products.length;

    const { data, error } = await fetchProductsPage(from);
    if (!error && data) {
      /* Fase 55 — Sin duplicados entre páginas: solo se añaden ids nuevos. */
      setProducts((prev) => {
        const next = [...prev];
        for (const item of data as Product[]) {
          if (!seenIdsRef.current.has(item.id)) {
            seenIdsRef.current.add(item.id);
            next.push(item);
          }
        }
        return next;
      });
    } else if (error) {
      console.error('Error loading more products:', error);
    }
    loadingMoreRef.current = false;
    setIsLoadingMore(false);
  };

  /* Fase 55 — Carga progresiva: un centinela al final de la rejilla dispara la
     siguiente página al acercarse, sin pulsar «Ver más productos». La página
     de arranque (SSR) ya viene completa y esta función no reordena nada. */
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  const hasMoreRef = useRef(hasMore);
  hasMoreRef.current = hasMore;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    if (isLoading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && hasMoreRef.current && !loadingMoreRef.current) {
            void loadMoreRef.current();
          }
        }
      },
      { rootMargin: '400px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isLoading, visibleProducts.length, hasMore, searchResult]);

  /* Corrección sugerida ("¿Quisiste decir…?") cuando el motor reconoce una
     palabra mal escrita. Es un aviso: nunca reemplaza la búsqueda del usuario. */
  const searchCorrection = searchResult?.corrected ?? null;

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
    activeGender !== 'Todos' ||
    Boolean(activeUniversity) ||
    searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav dark:bg-zinc-950 dark:text-zinc-100">
      <TopAppBar
        key={searchResetKey}
        onSearch={setSearchQuery}
        suggestionsFor={(value) => getSuggestions(searchIndex, value, 6)}
      />
 <UtilityNav settings={settings} onOpenLocation={() => setIsLocationModalOpen(true)} />

 <main className="mx-auto max-w-[1200px] px-4 pt-5 md:pt-6">
 <h1 className="sr-only">Uniformes médicos en Chiclayo — Mundo Medic&apos;s</h1>

 {/* Filtros compactos */}
      <CatalogFilters
        activeGender={activeGender}
        universities={universities}
        activeUniversity={activeUniversity}
        sortBy={sortBy}
        viewMode={viewMode}
        onGenderChange={changeGender}
        onUniversityChange={changeUniversity}
        onSortChange={(next) => {
          setSortBy(next);
          logFilterApply('catalog', { filter: 'sort', value: next });
        }}
        onViewChange={(next) => {
          setViewMode(next);
          logFilterApply('catalog', { filter: 'view', value: next });
        }}
      />

        {/* Search result label */}
        {isSearching && !isLoading && (
          <div className="mb-4 space-y-1.5">
            <p className="text-sm text-ink-muted" role="status" aria-live="polite">
              {displayTotal === 0
                ? `Sin resultados para "${searchQuery.trim()}"`
                : `${displayTotal} resultado${displayTotal !== 1 ? 's' : ''} para "${searchQuery.trim()}"`}
            </p>
            {searchCorrection && (
              <p className="text-sm text-ink-secondary">
                ¿Quisiste decir{' '}
                <button
                  type="button"
                  onClick={() => setSearchQuery(searchCorrection)}
                  className="font-semibold text-accent underline underline-offset-2 hover:text-accent/80"
                >
                  {searchCorrection}
                </button>
                ?
              </p>
            )}
          </div>
        )}

        {/* Product Grid */}
        <section className="relative">
          {isLoading ? (
            <div className="mm-in grid grid-cols-2 gap-1.5 md:grid-cols-3 md:gap-2 lg:grid-cols-4">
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
          ) : visibleProducts.length === 0 ? (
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
                  ? 'flex flex-col gap-5 md:grid md:grid-cols-2 md:gap-6'
                  : 'grid grid-cols-2 gap-1.5 md:grid-cols-3 md:gap-2 lg:grid-cols-4'
              }
            >
              {visibleProducts.map((product, i) => (
                <div
                  key={product.id}
                  className={viewMode === 'list' ? 'w-full max-w-[320px] md:max-w-none' : 'min-w-0'}
                >
                  <ProductCard
                    product={product}
                    index={i}
                    isFavorite={favorites.includes(product.id)}
                    onToggleFavorite={toggleFavorite}
                    onClick={openProductModal}
                    source={searchResult ? 'search' : 'catalog'}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Cargar más: carga automática al acercarse al final (Fase 55).
              El botón se conserva como respaldo accesible y para quien
              prefiera pulsar en lugar de desplazarse. */}
          {hasMore && !isLoading && (
            <div className="mt-8 flex flex-col items-center gap-2 pb-2">
              <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
              <div
                role="status"
                aria-live="polite"
                className={`text-[12px] font-medium text-ink-muted transition-opacity ${isLoadingMore ? 'opacity-100' : 'opacity-0'}`}
              >
                Cargando más productos…
              </div>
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

        {/* Contenido descriptivo al final del catálogo: no estorba la
            navegación y da a Google el texto real del negocio (Chiclayo,
            especialidades y tipos de prenda). Es visible, no oculto. */}
        <section
          aria-labelledby="catalogo-info-title"
          className="mt-12 border-t border-line pt-8 dark:border-white/10"
        >
          <h2
            id="catalogo-info-title"
            className="text-lg font-semibold tracking-[-0.01em] text-ink md:text-xl dark:text-zinc-100"
          >
            Uniformes médicos en Chiclayo
          </h2>
          <div className="mt-3 grid gap-5 md:grid-cols-2">
            <div>
              <p className="text-sm leading-relaxed text-ink-secondary dark:text-zinc-400">
                <strong className="font-semibold text-ink dark:text-zinc-200">
                  Mundo Medic&apos;s
                </strong>{' '}
                es tu tienda de uniformes médicos en Chiclayo. Reunimos scrubs
                médicos, uniformes de medicina, enfermería y psicología, batas
                médicas y ropa profesional para el sector salud, con fotos
                reales de cada modelo y sus colores y tallas disponibles.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary dark:text-zinc-400">
                Atendemos a estudiantes de universidades e institutos de
                carreras de salud y a profesionales que buscan uniformes
                clínicos cómodos y duraderos. Explora el catálogo por categoría,
                filtra por universidad o público y consulta disponibilidad por
                WhatsApp.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink dark:text-zinc-200">
                Qué encontrarás en el catálogo
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-secondary dark:text-zinc-400">
                <li>Scrubs médicos y uniformes clínicos para hombre y mujer.</li>
                <li>Uniformes de enfermería y de psicología.</li>
                <li>Uniformes de medicina y de otras especialidades de la salud.</li>
                <li>Batas médicas y prendas profesionales.</li>
                <li>Uniformes universitarios y de institutos para carreras de salud.</li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter settings={settings} />

    <BottomNav />

      {/* Fase 22: barra flotante con la lista de consulta.
          Sólo se pinta si el cliente ha guardado algún producto. */}
      <InquiryPanel />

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
