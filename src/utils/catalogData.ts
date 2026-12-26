import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createPublicClient } from '@/utils/supabase/publicServer';
import {
  CARD_FIELDS,
  PAGE_SIZE,
  type GenderFilter,
  type SizeFilter,
} from '@/utils/catalogConstants';
import type { IncludedProductSummary, Product } from '@/types/product';
import {
  attachRanking,
  buildRankingMap,
  rankProducts,
  type ProductRankingRow,
  type RankingMetrics,
} from '@/utils/productRanking';
export type { IncludedProductSummary };

/**
 * Fase 2 — Capa de datos de solo lectura cacheada para páginas públicas.
 *
 * Usa:
 *  - `unstable_cache` (revalidate: 60s + tag `'catalog'` invalidado por `revalidateCatalog`).
 *    Importante: si Supabase devuelve error, se lanza dentro de `unstable_cache` para que
 *    Next.js NUNCA cachee respuestas fallidas y el caller pueda activar Retry UI.
 *  - React `cache()` en consultas por ID para deduplicar `generateMetadata` + `Page` en
 *    un mismo render de `/product`.
 */

const CACHE_REVALIDATE_SECONDS = 60;

/**
 * Fase 43 — Mapa `id → índice de popularidad` desde la vista
 * `product_popularity` (pública: solo el número de orden, sin conteos).
 *
 * Si la migración 015 todavía no está aplicada la vista no existe: se devuelve
 * un mapa vacío y el catálogo conserva su orden de siempre. Nunca rompe la
 * tienda por una migración pendiente.
 */
export const getCachedPopularity = unstable_cache(
  async (): Promise<Record<string, number>> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('product_popularity')
      .select('product_id, popularity')
      .limit(2000);

    if (error || !data) return {};

    const map: Record<string, number> = {};
    for (const row of data as { product_id: string; popularity: number | string }[]) {
      const value = Number(row.popularity);
      if (row.product_id && Number.isFinite(value)) map[row.product_id] = value;
    }
    return map;
  },
  ['catalog-popularity'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products', 'analytics'] }
);

/**
 * Fase 52 — Métricas del ranking inteligente desde la vista `product_ranking`
 * (migración 019). Solo índices normalizados: sin conteos ni sesiones.
 *
 * Si la migración aún no está aplicada, la vista no existe y se devuelve un
 * mapa vacío: el catálogo conserva su orden de siempre sin romperse.
 */
export const getCachedRanking = unstable_cache(
  async (): Promise<Record<string, RankingMetrics>> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('product_ranking')
      .select(
        'product_id, category, open_rate, add_rate, novelty, size_score, score, category_score, confidence, rotation_key, exploration_priority'
      )
      .limit(2000);

    if (error || !data) return {};

    const map = buildRankingMap(data as ProductRankingRow[]);
    const out: Record<string, RankingMetrics> = {};
    for (const [id, metrics] of map) out[id] = metrics;
    return out;
  },
  ['catalog-ranking'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products', 'analytics'] }
);

/** Convierte el mapa serializable en el Map que usa el algoritmo. */
export function toRankingMap(
  scores: Record<string, RankingMetrics> | null | undefined
): Map<string, RankingMetrics> {
  return new Map(Object.entries(scores ?? {}));
}

/**
 * Fase 52 — Orden inteligente: puntuación ponderada + diversidad + exploración
 * + rotación diaria. Respeta el conjunto filtrado que recibe.
 */
function withPopularity(
  products: Product[],
  scores: Record<string, RankingMetrics>
): Product[] {
  const map = toRankingMap(scores);
  return attachRanking(rankProducts(products, map), map);
}

export const getCachedCategories = unstable_cache(
  async (): Promise<{ id: string; name: string }[]> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('categories')
      .select('id, name')
      .order('order_index', { ascending: true });

    if (error) {
      throw new Error(`categories query failed: ${error.message}`);
    }
    return (data || []) as { id: string; name: string }[];
  },
  ['catalog-categories'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'categories'] }
);

export const getCachedCategoriesWithImages = unstable_cache(
  async (): Promise<
    {
      id: string;
      name: string;
      icon: string | null;
      featured_product_id: string | null;
      /** Foto propia de la categoría (la sube el administrador). */
      image_url: string | null;
      /** Imagen del producto elegido como portada (respaldo). */
      featured_image_url: string | null;
    }[]
  > => {
    const supabase = createPublicClient();
    /* `image_url` puede no existir todavía si la migración 014 no se aplicó:
       se intenta con ella y, si falla, se consulta sin esa columna para que la
       tienda nunca se rompa por una migración pendiente. */
    type CategoryRow = {
      id: string;
      name: string;
      icon: string | null;
      featured_product_id: string | null;
      image_url?: string | null;
    };
    const baseSelect = 'id, name, icon, featured_product_id';
    let categories: CategoryRow[] | null = null;

    const withImage = await supabase
      .from('categories')
      .select(`${baseSelect}, image_url`)
      .order('order_index', { ascending: true });

    if (withImage.error) {
      const fallback = await supabase
        .from('categories')
        .select(baseSelect)
        .order('order_index', { ascending: true });
      if (fallback.error) {
        throw new Error(`categories-with-images query failed: ${fallback.error.message}`);
      }
      categories = (fallback.data as unknown as CategoryRow[] | null) ?? null;
    } else {
      categories = (withImage.data as unknown as CategoryRow[] | null) ?? null;
    }

    if (!categories || categories.length === 0) return [];

    const featuredIds = categories
      .map((c) => c.featured_product_id)
      .filter((id): id is string => Boolean(id));

    let imageById = new Map<string, string | null>();
    if (featuredIds.length > 0) {
      // Solo productos no ocultos como imagen de portada de categoría.
      const { data: products } = await supabase
        .from('products')
        .select('id, image_url')
        .in('id', featuredIds)
        .neq('status', 'Oculto');
      imageById = new Map((products || []).map((p) => [p.id, p.image_url]));
    }

    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      featured_product_id: c.featured_product_id,
      image_url: c.image_url ?? null,
      featured_image_url: c.featured_product_id
        ? (imageById.get(c.featured_product_id) ?? null)
        : null,
    }));
  },
  ['catalog-categories-with-images'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'categories'] }
);

/**
 * Universidades e institutos activos, ordenados por la CANTIDAD REAL de
 * productos activos (no ocultos) que tiene cada uno. A igualdad de cantidad se
 * respeta el `order_index` manual. El conteo se calcula en cada revalidación
 * (60 s) y se invalida al guardar productos/universidades, así que el orden se
 * actualiza solo cuando cambia el inventario. Sin cantidades escritas a mano.
 */
export const getCachedUniversities = unstable_cache(
  async (): Promise<
    {
      id: string;
      name: string;
      short_name: string | null;
      logo_url: string | null;
      kind?: 'universidad' | 'instituto' | null;
    }[]
  > => {
    const supabase = createPublicClient();
    const [uniRes, prodRes] = await Promise.all([
      supabase
        .from('universities')
        .select('id, name, short_name, logo_url, kind, order_index')
        .eq('is_active', true)
        .order('order_index', { ascending: true }),
      supabase
        .from('products')
        .select('university_id')
        .neq('status', 'Oculto')
        .not('university_id', 'is', null)
        .limit(2000),
    ]);

    if (uniRes.error) {
      throw new Error(`universities query failed: ${uniRes.error.message}`);
    }

    /* Conteo real de productos visibles por universidad. */
    const counts = new Map<string, number>();
    if (!prodRes.error) {
      for (const row of (prodRes.data || []) as { university_id: string | null }[]) {
        if (!row.university_id) continue;
        counts.set(row.university_id, (counts.get(row.university_id) ?? 0) + 1);
      }
    }

    const list = (uniRes.data || []) as {
      id: string;
      name: string;
      short_name: string | null;
      logo_url: string | null;
      kind?: 'universidad' | 'instituto' | null;
      order_index?: number;
    }[];

    /* Más productos primero; empate → order_index; empate → nombre. */
    return [...list]
      .sort((a, b) => {
        const ca = counts.get(a.id) ?? 0;
        const cb = counts.get(b.id) ?? 0;
        if (cb !== ca) return cb - ca;
        const oa = a.order_index ?? 0;
        const ob = b.order_index ?? 0;
        if (oa !== ob) return oa - ob;
        return a.name.localeCompare(b.name, 'es');
      })
      .map(({ order_index: _order, ...rest }) => rest);
  },
  ['catalog-universities'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'universities'] }
);

export const getCachedSettings = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from('settings').select('key, value');

    if (error) {
      throw new Error(`settings query failed: ${error.message}`);
    }

    return (data || []).reduce<Record<string, string>>(
      (acc, curr: { key: string; value: string }) => ({ ...acc, [curr.key]: curr.value }),
      {}
    );
  },
  ['catalog-settings'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'settings'] }
);

export const getCachedCareers = unstable_cache(
  async (
    universityId: string | null = null
  ): Promise<{ id: string; name: string; university_id: string | null }[]> => {
    const supabase = createPublicClient();
    let query = supabase
      .from('careers')
      .select('id, name, university_id')
      .eq('is_active', true)
      .order('order_index', { ascending: true });

    if (universityId) {
      query = query.or(`university_id.eq.${universityId},university_id.is.null`);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`careers query failed: ${error.message}`);
    }
    return (data || []) as { id: string; name: string; university_id: string | null }[];
  },
  ['catalog-careers'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'careers'] }
);

/**
 * Todos los productos visibles de una categoría del directorio.
 *
 * La pantalla de categoría carga el conjunto completo (no pagina en servidor)
 * para poder combinar y quitar filtros al instante sin otra ida y vuelta.
 * El orden inicial es el de relevancia: destacados, orden manual y fecha.
 */
export const getCachedCategoryProducts = unstable_cache(
  async (categoryNames: string[]): Promise<Product[]> => {
    const supabase = createPublicClient();
    const [catRes, popularity] = await Promise.all([
      supabase
        .from('products')
        .select(CARD_FIELDS)
        .in('category', categoryNames)
        .neq('status', 'Oculto')
        .order('is_featured', { ascending: false })
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(500),
      getCachedRanking(),
    ]);

    if (catRes.error) {
      throw new Error(`category products query failed: ${catRes.error.message}`);
    }
    /* Fase 43 — Mismo orden inteligente que el catálogo general. */
    return withPopularity((catRes.data || []) as unknown as Product[], popularity);
  },
  ['category-products'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products'] }
);

/**
 * Corpus de búsqueda: todos los productos visibles con los campos que el
 * buscador necesita indexar (nombre, categoría, carrera, universidad, color,
 * tallas, etiquetas, descripción y material).
 *
 * El catálogo es pequeño, así que se envía completo una sola vez y el motor
 * busca en memoria: sin idas y vueltas al servidor por cada pulsación.
 */
export const getCachedSearchCorpus = unstable_cache(
  async (): Promise<Product[]> => {
    const supabase = createPublicClient();
    const [corpusRes, popularity] = await Promise.all([
      supabase
        .from('products')
        .select(`${CARD_FIELDS}, description, material, materials`)
        .neq('status', 'Oculto')
        .order('is_featured', { ascending: false })
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: false })
        .limit(500),
      getCachedRanking(),
    ]);

    if (corpusRes.error) {
      throw new Error(`search corpus query failed: ${corpusRes.error.message}`);
    }
    /* Fase 43 — El corpus lleva la popularidad para usarla como criterio
       secundario de la búsqueda (la relevancia manda; la popularidad desempata). */
    return withPopularity((corpusRes.data || []) as unknown as Product[], popularity);
  },
  ['catalog-search-corpus'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products'] }
);

export const getCachedCatalogPageZero = unstable_cache(
  async (
    safeCategory: string,
    safeGender: GenderFilter = 'Todos',
    safeSizes: SizeFilter[] = [],
    availableOnly = false,
    universityId: string | null = null,
    careerId: string | null = null
  ): Promise<{ products: Product[]; totalCount: number }> => {
    const supabase = createPublicClient();

    /* Fase 43 — Sin `range`: se trae el conjunto completo filtrado (el catálogo
       es pequeño) para ordenarlo por popularidad real y paginar después. El
       orden de la consulta queda como desempate estable. */
    let productsQuery = supabase
      .from('products')
      .select(CARD_FIELDS, { count: 'exact' })
      .order('is_featured', { ascending: false })
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: false })
      .neq('status', 'Oculto')
      .limit(500);

    if (safeCategory && safeCategory !== 'Todos') {
      productsQuery = productsQuery.eq('category', safeCategory);
    }

    if (safeGender && safeGender !== 'Todos') {
      productsQuery = productsQuery.eq('audience', safeGender);
    }

    if (safeSizes.length > 0) {
      productsQuery = productsQuery.overlaps('sizes', safeSizes);
    }

    /* Filtro por universidad. Los productos generales (university_id null) NO
       se excluyen del catálogo: solo dejan de aparecer cuando el cliente filtra
       explícitamente por una universidad. */
    if (universityId) {
      productsQuery = productsQuery.eq('university_id', universityId);
    }

    /* Filtro por carrera: `career_ids` es un arreglo, así que se usa `contains`. */
    if (careerId) {
      productsQuery = productsQuery.contains('career_ids', [careerId]);
    }

    if (availableOnly) {
      productsQuery = productsQuery.eq('status', 'Disponible');
    }

    /* Fase 43 — El catálogo es pequeño (decenas de productos), así que se trae
       completo para poder ordenar por popularidad real y después paginar en
       memoria. Ordenar en la base exigiría un join con la vista y perderíamos
       el orden por defecto cuando la vista aún no existe. */
    const [productsRes, popularity] = await Promise.all([
      productsQuery,
      getCachedRanking(),
    ]);

    if (productsRes.error) {
      throw new Error(`products page 0 query failed: ${productsRes.error.message}`);
    }

    const all = (productsRes.data || []) as unknown as Product[];
    const sorted = withPopularity(all, popularity);

    return {
      products: sorted.slice(0, PAGE_SIZE),
      totalCount: productsRes.count ?? sorted.length,
    };
  },
  ['catalog-page-0'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products'] }
);

const fetchProductByIdCached = unstable_cache(
  async (id: string): Promise<Product | null> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .neq('status', 'Oculto')
      .maybeSingle();

    if (error) {
      throw new Error(`product detail query failed: ${error.message}`);
    }
    return (data as Product | null) ?? null;
  },
  ['product-detail'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products'] }
);

/**
 * Deduplica `getCachedProductById` entre `generateMetadata` y `ProductDetailPage`
 * dentro de la misma petición, además de reutilizar el Data Cache por 60s.
 */
export const getCachedProductById = cache(async (id: string): Promise<Product | null> => {
  if (!id) return null;
  try {
    return await fetchProductByIdCached(id);
  } catch {
    return null;
  }
});

const fetchIncludedProductsCached = unstable_cache(
  async (idsKey: string): Promise<IncludedProductSummary[]> => {
    const ids = idsKey.split(',').filter(Boolean);
    if (ids.length === 0) return [];

    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from('products')
      .select('id, name, color_name, image_url')
      .in('id', ids)
      .neq('status', 'Oculto');

    if (error) {
      throw new Error(`included products query failed: ${error.message}`);
    }

    const byOrder = new Map(ids.map((id, i) => [id, i]));
    return ((data || []) as IncludedProductSummary[]).sort(
      (a, b) => (byOrder.get(a.id) ?? 0) - (byOrder.get(b.id) ?? 0)
    );
  },
  ['product-included'],
  { revalidate: CACHE_REVALIDATE_SECONDS, tags: ['catalog', 'products'] }
);

export const getCachedIncludedProducts = cache(
  async (ids: string[] | undefined | null): Promise<IncludedProductSummary[]> => {
    if (!ids || ids.length === 0) return [];
    const cleanIds = ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (cleanIds.length === 0) return [];
    try {
      return await fetchIncludedProductsCached(cleanIds.join(','));
    } catch {
      return [];
    }
  }
);
