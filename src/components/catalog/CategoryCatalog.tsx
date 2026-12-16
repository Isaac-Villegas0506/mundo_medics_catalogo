'use client';

import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Product } from '@/types/product';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import ProductCard, { type ProductCardSelection } from '@/components/ui/ProductCard';
import InquiryPanel from '@/components/ui/InquiryPanel';
import CategoryFiltersSheet from '@/components/catalog/CategoryFiltersSheet';
import { PAGE_SIZE } from '@/utils/catalogConstants';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  parseFavoritesList,
  subscribeFavorites,
  toggleFavoriteStorage,
} from '@/utils/favorites';
import {
  CATEGORY_SORT_OPTIONS,
  DEFAULT_CATEGORY_FILTERS,
  buildCategoryFacets,
  countActiveCategoryFilters,
  filterCategoryProducts,
  personalizationLabel,
  sortCategoryProducts,
  type CategoryCatalogFilters,
  type CategoryFilterCareer,
  type CategoryFilterUniversity,
  type CategorySortKey,
} from '@/utils/categoryCatalog';

const ProductModal = dynamic(() => import('@/components/modals/ProductModal'), {
  ssr: false,
});

interface CategoryCatalogProps {
  category: { slug: string; name: string; title: string };
  products: Product[];
  universities: CategoryFilterUniversity[];
  careers: CategoryFilterCareer[];
  /** Falló la carga del servidor: se ofrece reintentar. */
  loadError?: boolean;
}

function FilterIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18M6 12h12M10 18h4" />
    </svg>
  );
}

export default function CategoryCatalog({
  category,
  products,
  universities,
  careers,
  loadError = false,
}: CategoryCatalogProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<CategoryCatalogFilters>(() => ({
    ...DEFAULT_CATEGORY_FILTERS,
    sizes: [],
    colors: [],
  }));
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const sheet = useDelayedUnmount(isSheetOpen, 230);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalSelection, setModalSelection] = useState<ProductCardSelection | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const activeModalRequestRef = useRef<string | null>(null);

  const rawFavorites = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot
  );
  const favoriteIds = useMemo(() => parseFavoritesList(rawFavorites), [rawFavorites]);

  const facets = useMemo(
    () => buildCategoryFacets(products, universities, careers),
    [products, universities, careers]
  );

  const filteredProducts = useMemo(
    () => sortCategoryProducts(filterCategoryProducts(products, filters), filters.sort),
    [products, filters]
  );
  const visibleProducts = filteredProducts.slice(0, pageSize);
  const activeCount = countActiveCategoryFilters(filters);
  const hasFilters = activeCount > 0;

  const applyFilters = (next: CategoryCatalogFilters) => {
    setFilters(next);
    setPageSize(PAGE_SIZE);
    setIsSheetOpen(false);
  };

  const resetFilters = () => {
    setFilters({ ...DEFAULT_CATEGORY_FILTERS, sizes: [], colors: [] });
    setPageSize(PAGE_SIZE);
  };

  const changeSort = (sort: CategorySortKey) => {
    setFilters((current) => ({ ...current, sort }));
    setPageSize(PAGE_SIZE);
  };

  const removeFilter = (key: string) => {
    setFilters((current) => {
      if (key === 'gender') return { ...current, gender: 'Todos' };
      if (key === 'university') return { ...current, universityId: '' };
      if (key === 'career') return { ...current, careerId: '' };
      if (key === 'personalization') return { ...current, personalization: 'todos' };
      if (key === 'available') return { ...current, availableOnly: false };
      if (key.startsWith('size:')) {
        const size = key.slice('size:'.length);
        return { ...current, sizes: current.sizes.filter((value) => value !== size) };
      }
      if (key.startsWith('color:')) {
        const hex = key.slice('color:'.length);
        return { ...current, colors: current.colors.filter((value) => value !== hex) };
      }
      return current;
    });
    setPageSize(PAGE_SIZE);
  };

  const activeChips: { key: string; label: string }[] = [];
  if (filters.gender !== 'Todos') {
    activeChips.push({ key: 'gender', label: `Género: ${filters.gender}` });
  }
  for (const size of filters.sizes) {
    activeChips.push({ key: `size:${size}`, label: `Talla: ${size}` });
  }
  if (filters.universityId) {
    const university = universities.find((item) => item.id === filters.universityId);
    activeChips.push({
      key: 'university',
      label: `Universidad: ${university?.short_name || university?.name || 'Seleccionada'}`,
    });
  }
  if (filters.careerId) {
    const career = careers.find((item) => item.id === filters.careerId);
    activeChips.push({
      key: 'career',
      label: `Carrera: ${career?.name || 'Seleccionada'}`,
    });
  }
  if (filters.personalization !== 'todos') {
    activeChips.push({
      key: 'personalization',
      label: `Personalización: ${personalizationLabel(filters.personalization)}`,
    });
  }
  for (const hex of filters.colors) {
    const color = facets.colors.find((item) => item.hex === hex);
    activeChips.push({ key: `color:${hex}`, label: `Color: ${color?.name || hex}` });
  }
  if (filters.availableOnly) {
    activeChips.push({ key: 'available', label: 'Solo disponibles' });
  }

  const toggleFavorite = (event: React.MouseEvent, productId: string) => {
    event.stopPropagation();
    toggleFavoriteStorage(productId);
  };

  const openProductModal = (product: Product, selection?: ProductCardSelection) => {
    const requestId = product.id;
    activeModalRequestRef.current = requestId;

    setSelectedProduct(product);
    setModalSelection(selection ?? null);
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
        /* Si falla, el modal conserva los datos básicos de la tarjeta. */
      } finally {
        if (activeModalRequestRef.current === requestId) {
          setIsLoadingDetail(false);
        }
      }
    })();
  };

  const shellClass =
    'min-h-screen bg-canvas font-sans text-ink antialiased pb-nav dark:bg-zinc-950 dark:text-zinc-100';

  if (loadError) {
    return (
      <div className={shellClass}>
        <TopAppBar />
        <main className="mx-auto max-w-[1200px] px-4 py-16 text-center md:px-6">
          <span
            className="material-symbols-outlined mb-3 block text-[42px] text-line-strong"
            aria-hidden="true"
          >
            wifi_off
          </span>
          <h1 className="text-balance text-2xl font-semibold text-ink md:text-3xl">
            {category.title}
          </h1>
          <p className="mt-3 text-sm text-ink-secondary">
            No pudimos cargar los productos de esta categoría.
          </p>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2460DB] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            Reintentar
          </button>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className={shellClass}>
      <TopAppBar />

      <main className="mx-auto max-w-[1200px] px-4 pb-10 pt-4 md:px-6 md:pt-6">
        <Link
          href="/categories"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl pr-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
          Regresar a Categorías
        </Link>

        <header className="mb-5 mt-2 md:mb-7 md:mt-3">
          <h1 className="text-balance text-3xl font-semibold leading-tight text-ink md:text-4xl">
            {category.title}
          </h1>
          <p
            role="status"
            aria-live="polite"
            className="mt-2 text-sm tabular-nums text-ink-secondary"
          >
            {filteredProducts.length} producto{filteredProducts.length === 1 ? '' : 's'}{' '}
            encontrado{filteredProducts.length === 1 ? '' : 's'}
          </p>
        </header>

        {products.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            {activeChips.length > 0 || facets.genders.length > 0 || facets.sizes.length > 0 || facets.universities.length > 0 || facets.careers.length > 0 || facets.personalizations.length > 0 || facets.colors.length > 0 || facets.hasUnavailable ? (
              <button
                type="button"
                onClick={() => setIsSheetOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isSheetOpen}
                className={[
                  'relative inline-flex min-h-11 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]',
                  activeCount > 0
                    ? 'border-[#2460DB] bg-[#2460DB] text-white hover:bg-[#1D4ED8]'
                    : 'border-line bg-surface text-ink hover:bg-surface-hover',
                ].join(' ')}
              >
                <FilterIcon className="size-[18px]" />
                Filtros
                {activeCount > 0 && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-bold tabular-nums text-[#2460DB]">
                    {activeCount}
                  </span>
                )}
              </button>
            ) : null}

            <div className="flex items-center gap-2">
              <label htmlFor="category-sort" className="text-xs font-medium text-ink-muted">
                Ordenar por
              </label>
              <div className="relative">
                <select
                  id="category-sort"
                  value={filters.sort}
                  onChange={(event) => changeSort(event.target.value as CategorySortKey)}
                  className="min-h-11 appearance-none rounded-xl border border-line bg-surface py-2 pl-3 pr-9 text-sm font-medium text-ink outline-none transition-colors hover:border-line-strong focus:border-ink-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
                >
                  {CATEGORY_SORT_OPTIONS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span
                  className="material-symbols-outlined pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[20px] text-ink-muted"
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </div>
            </div>
          </div>
        )}

        {activeChips.length > 0 && (
          <div className="mb-5" aria-label="Filtros activos">
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => removeFilter(chip.key)}
                  aria-label={`Quitar filtro ${chip.label}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#DCE3F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#10244D] transition-colors hover:border-[#2460DB] hover:bg-[#F0F4FC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
                >
                  {chip.label}
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    close
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 rounded-full px-3 py-1.5 text-xs font-semibold text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}

        {products.length === 0 ? (
          <div className="mm-in w-full py-20 text-center text-ink-muted">
            <span
              className="material-symbols-outlined mb-3 block text-[42px] text-line-strong"
              aria-hidden="true"
            >
              inventory_2
            </span>
            <p className="text-pretty text-sm">
              Todavía no hay productos publicados en {category.name}.
            </p>
            <Link
              href="/categories"
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2460DB] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              Ver otras categorías
            </Link>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="mm-in w-full py-20 text-center text-ink-muted">
            <span
              className="material-symbols-outlined mb-3 block text-[42px] text-line-strong"
              aria-hidden="true"
            >
              search_off
            </span>
            <p className="text-pretty text-sm">
              No se encontraron productos con estos filtros.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <section aria-label={`Productos de ${category.title}`}>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
                {visibleProducts.map((product, index) => (
                  <div key={product.id} className="min-w-0">
                    <ProductCard
                      product={product}
                      index={index}
                      isFavorite={favoriteIds.includes(product.id)}
                      onToggleFavorite={toggleFavorite}
                      onClick={openProductModal}
                    />
                  </div>
                ))}
              </div>
            </section>

            {filteredProducts.length > visibleProducts.length && (
              <div className="mt-8 flex justify-center pb-2">
                <button
                  type="button"
                  onClick={() => setPageSize((current) => current + PAGE_SIZE)}
                  className="rounded-2xl bg-[#2460DB] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98]"
                >
                  Ver más productos
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <BottomNav />
      <InquiryPanel />

      {sheet.shouldRender && (
        <CategoryFiltersSheet
          title={category.title}
          filters={filters}
          facets={facets}
          products={products}
          closing={sheet.isLeaving}
          onApply={applyFilters}
          onClose={() => setIsSheetOpen(false)}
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
    </div>
  );
}
