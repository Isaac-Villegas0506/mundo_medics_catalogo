/**
 * Filtros y orden del catálogo de una categoría.
 *
 * Todas las opciones salen de los productos reales de la categoría (no hay
 * listas estáticas de universidades, carreras, tallas o colores). Las funciones
 * de este archivo son puras para poder reutilizarlas desde la ficha y desde el
 * panel de filtros sin repetir reglas.
 */
import type { Product } from '@/types/product';
import { GENDER_FILTERS, SIZE_FILTERS, sortSizes, type GenderFilter } from '@/utils/catalogConstants';
import { normalizeColorVariants } from '@/utils/productColor';

export type PersonalizationFilter = 'todos' | 'con-logotipo' | 'sin-logotipo';
export type CategorySortKey = 'relevancia' | 'recientes' | 'nombre-az' | 'nombre-za';

export interface CategoryCatalogFilters {
  gender: GenderFilter;
  sizes: string[];
  universityId: string;
  /** Clave de la carrera (ver `careerKey`), no un id: agrupa todas las
      universidades que ofrecen la misma carrera. */
  careerId: string;
  personalization: PersonalizationFilter;
  colors: string[];
  sort: CategorySortKey;
}

export const DEFAULT_CATEGORY_FILTERS: CategoryCatalogFilters = {
  gender: 'Todos',
  sizes: [],
  universityId: '',
  careerId: '',
  personalization: 'todos',
  colors: [],
  sort: 'relevancia',
};

export const CATEGORY_SORT_OPTIONS: { key: CategorySortKey; label: string }[] = [
  { key: 'relevancia', label: 'Relevancia' },
  { key: 'recientes', label: 'Más recientes' },
  { key: 'nombre-az', label: 'Nombre (A–Z)' },
  { key: 'nombre-za', label: 'Nombre (Z–A)' },
];

export const PERSONALIZATION_OPTIONS: {
  value: PersonalizationFilter;
  label: string;
}[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'con-logotipo', label: 'Con logotipo' },
  { value: 'sin-logotipo', label: 'Sin logotipo' },
];

export interface CategoryFilterUniversity {
  id: string;
  name: string;
  short_name: string | null;
  logo_url?: string | null;
}

export interface CategoryFilterCareer {
  id: string;
  name: string;
  university_id?: string | null;
}

/**
 * Clave de comparación de una carrera: sin tildes, en minúsculas y con los
 * espacios normalizados. «Enfermería» de la UTP y «Enfermería» de la USS son
 * la misma carrera para el cliente: se agrupan y se filtran por esta clave.
 */
export function careerKey(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export interface CategoryFilterColor {
  hex: string;
  name: string;
}

export interface CategoryFilterFacets {
  genders: GenderFilter[];
  sizes: string[];
  universities: CategoryFilterUniversity[];
  careers: CategoryFilterCareer[];
  personalizations: { value: PersonalizationFilter; label: string }[];
  colors: CategoryFilterColor[];
}

/**
 * La personalización se apoya en atributos reales del producto:
 * `embroidery_enabled` o cualquiera de sus `customization_options`.
 * No existe un campo separado de «logotipo».
 */
export function hasCustomization(product: Product): boolean {
  return Boolean(product.embroidery_enabled) || (product.customization_options?.length ?? 0) > 0;
}

export function personalizationLabel(value: PersonalizationFilter): string {
  if (value === 'con-logotipo') return 'Con logotipo';
  if (value === 'sin-logotipo') return 'Sin logotipo';
  return 'Todos';
}

/** Opciones disponibles de esta categoría (solo las que tienen productos). */
export function buildCategoryFacets(
  products: Product[],
  universities: CategoryFilterUniversity[],
  careers: CategoryFilterCareer[]
): CategoryFilterFacets {
  const presentGenders = new Set<string>();
  for (const product of products) {
    if (product.audience) presentGenders.add(product.audience);
  }
  const genders: GenderFilter[] = GENDER_FILTERS.filter(
    (gender) => gender !== 'Todos' && presentGenders.has(gender)
  );

  const presentSizes = new Set<string>();
  const presentUniversityIds = new Set<string>();
  const presentCareerIds = new Set<string>();
  /* Carreras agrupadas por nombre: «Psicología» de la UTP y de la USS son una
     sola opción en el filtro. Se guarda la primera carrera de cada grupo como
     representante (su id es el que usan los productos). */
  const careerByKey = new Map<string, CategoryFilterCareer>();
  let withCustomization = false;
  let withoutCustomization = false;
  const colorMap = new Map<string, string>();

  for (const product of products) {
    for (const size of product.sizes || []) presentSizes.add(size);
    if (product.university_id) presentUniversityIds.add(product.university_id);
    for (const careerId of product.career_ids || []) presentCareerIds.add(careerId);

    if (hasCustomization(product)) withCustomization = true;
    else withoutCustomization = true;

    for (const variant of normalizeColorVariants(product)) {
      if (!colorMap.has(variant.hex)) colorMap.set(variant.hex, variant.name);
    }
  }

  const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  /* Tallas en orden canónico: XS, S, M, L, XL, XXL y las raras al final. */
  const sortedSizes = sortSizes([...presentSizes]);
  const extraSizes = sortedSizes.filter(
    (size) => !(SIZE_FILTERS as readonly string[]).includes(size)
  );

  const personalizations: CategoryFilterFacets['personalizations'] = [];
  if (withCustomization) {
    personalizations.push({ value: 'con-logotipo', label: 'Con logotipo' });
  }
  if (withoutCustomization) {
    personalizations.push({ value: 'sin-logotipo', label: 'Sin logotipo' });
  }

  /* Solo las carreras que tienen productos en esta categoría, agrupadas por
     nombre (una sola «Enfermería» aunque la ofrezcan varias universidades). */
  for (const career of careers) {
    if (!presentCareerIds.has(career.id)) continue;
    const key = careerKey(career.name);
    if (!key) continue;
    if (!careerByKey.has(key)) {
      careerByKey.set(key, { ...career, name: career.name.trim() });
    }
  }
  const groupedCareers = [...careerByKey.entries()]
    .map(([key, career]) => ({ ...career, key }))
    .sort((a, b) => collator.compare(a.name, b.name));

  return {
    genders,
    sizes: sortedSizes,
    universities: universities.filter((university) => presentUniversityIds.has(university.id)),
    careers: groupedCareers,
    personalizations,
    colors: [...colorMap.entries()]
      .map(([hex, name]) => ({ hex, name }))
      .sort((a, b) => collator.compare(a.name, b.name)),
  };
}

/** Aplica todos los filtros seleccionados sobre los productos de una categoría. */
export function filterCategoryProducts(
  products: Product[],
  filters: CategoryCatalogFilters,
  careers: CategoryFilterCareer[] = []
): Product[] {
  /* Mapa id → clave de carrera. El filtro guarda la clave («enfermeria»), así
     que un producto de la UTP y otro de la USS con la misma carrera pasan los
     dos: el cliente ve todas las universidades al elegir una carrera. */
  const keyById = new Map<string, string>();
  for (const career of careers) keyById.set(career.id, careerKey(career.name));

  return products.filter((product) => {
    if (filters.gender !== 'Todos' && product.audience !== filters.gender) return false;

    if (
      filters.sizes.length > 0 &&
      !filters.sizes.some((size) => (product.sizes || []).includes(size))
    ) {
      return false;
    }

    if (filters.universityId && product.university_id !== filters.universityId) return false;

    if (filters.careerId) {
      const productKeys = (product.career_ids || []).map((id) => keyById.get(id) || '');
      if (!productKeys.includes(filters.careerId)) return false;
    }

    if (filters.personalization === 'con-logotipo' && !hasCustomization(product)) return false;
    if (filters.personalization === 'sin-logotipo' && hasCustomization(product)) return false;

    if (filters.colors.length > 0) {
      const productColors = normalizeColorVariants(product).map((variant) => variant.hex);
      if (!filters.colors.some((hex) => productColors.includes(hex))) return false;
    }

    return true;
  });
}

/** Ordena una copia. «Relevancia» conserva el orden del servidor. */
export function sortCategoryProducts(
  products: Product[],
  sort: CategorySortKey
): Product[] {
  if (sort === 'relevancia') return [...products];

  if (sort === 'recientes') {
    return [...products].sort(
      (a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || '')
    );
  }

  const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  return [...products].sort((a, b) =>
    sort === 'nombre-az' ? collator.compare(a.name, b.name) : collator.compare(b.name, a.name)
  );
}

/** Cantidad de filtros activos (no cuenta el orden). */
export function countActiveCategoryFilters(filters: CategoryCatalogFilters): number {
  return (
    (filters.gender !== 'Todos' ? 1 : 0) +
    filters.sizes.length +
    (filters.universityId ? 1 : 0) +
    (filters.careerId ? 1 : 0) +
    (filters.personalization !== 'todos' ? 1 : 0) +
    filters.colors.length
  );
}
