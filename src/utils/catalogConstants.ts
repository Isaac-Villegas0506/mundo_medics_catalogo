/**
 * Constantes compartidas del catálogo.
 *
 * Fase 1: se agrega `status` y `color_variants` a CARD_FIELDS para que
 * las tarjetas y el modal rápido reciban estos datos desde la primera carga.
 */

/** Columnas que pinta una tarjeta de producto. */
export const CARD_FIELDS =
  'id, name, category, image_url, color_name, color_hex_codes, color_images, color_variants, sizes, tags, is_featured, is_set, status, audience, university_id, career_ids, customization_options, embroidery_enabled, order_index, created_at';

/** Tamaño de página del catálogo. */
export const PAGE_SIZE = 16;

/**
 * Tamaño estándar de las fotos de categoría (cuadradas).
 *
 * La tarjeta de Categorías pinta la foto en un círculo de ~150 px (móvil) a
 * ~175 px (escritorio). A 600×600 se ve nítida en pantallas retina y sobra
 * resolución en escritorio. El administrador debe subir las fotos cuadradas
 * con el sujeto centrado.
 */
export const CATEGORY_IMAGE_SIZE = 600;

/**
 * Estados que se ocultan del catálogo público.
 * Nota: el filtrado principal se hace a nivel RLS en Supabase (migration 008).
 * Este filtro actúa como defensa en profundidad en el cliente.
 */
export const HIDDEN_STATUS = 'Oculto' as const;

/** Retorna true si un producto es visible para el público. */
export function isPubliclyVisible(status?: string | null): boolean {
  return !status || status !== HIDDEN_STATUS;
}

/**
 * Opciones de filtro por público objetivo disponibles en la portada.
 * Es una CLASIFICACIÓN real (columna `products.audience`), no una etiqueta:
 * las etiquetas decorativas ya no incluyen Varón/Mujer/Unisex.
 */
export const GENDER_FILTERS = ['Todos', 'Hombre', 'Mujer', 'Unisex'] as const;
export type GenderFilter = (typeof GENDER_FILTERS)[number];

/** Normaliza el parámetro ?gender= de la URL tolerando mayúsculas, alias y valores inválidos. */
export function sanitizeGenderFilter(raw?: string | null): GenderFilter {
  if (!raw || typeof raw !== 'string') return 'Todos';
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized === 'varon' || normalized === 'hombre') return 'Hombre';
  if (normalized === 'mujer' || normalized === 'dama') return 'Mujer';
  if (normalized === 'unisex') return 'Unisex';
  return 'Todos';
}

/** Tallas admitidas por el catálogo (coinciden con la columna `sizes`). */
export const SIZE_FILTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export type SizeFilter = (typeof SIZE_FILTERS)[number];

/**
 * Orden canónico de las tallas para mostrarlas siempre de menor a mayor.
 *
 * La base guarda el arreglo `sizes` en el orden en que se marcaron en el
 * panel, así que un producto puede traer `["S","M","XS","XL","L"]`. Aquí se
 * reordena por la escala conocida y las tallas raras (p. ej. «Única») van al
 * final, ordenadas alfabéticamente.
 */
const SIZE_ORDER: readonly string[] = [...SIZE_FILTERS, 'ÚNICA', 'UNICA'];

export function sortSizes(sizes?: string[] | null): string[] {
  if (!sizes || sizes.length === 0) return [];
  const rank = (size: string) => {
    const normalized = size.trim().toUpperCase();
    const index = SIZE_ORDER.indexOf(normalized);
    return index === -1 ? SIZE_ORDER.length : index;
  };
  return [...sizes].sort((a, b) => {
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });
  });
}

/** Normaliza ?sizes=S,L y descarta valores ajenos al catálogo. */
export function sanitizeSizeFilters(raw?: string | string[] | null): SizeFilter[] {
  if (!raw) return [];
  const values = Array.isArray(raw) ? raw.join(',') : raw;
  const seen = new Set<string>();
  values
    .split(',')
    .map((size) => size.trim().toUpperCase())
    .forEach((size) => {
      if ((SIZE_FILTERS as readonly string[]).includes(size)) seen.add(size);
    });
  return SIZE_FILTERS.filter((size) => seen.has(size));
}

/** Normaliza ?available=1. */
export function sanitizeAvailabilityFilter(raw?: string | string[] | null): boolean {
  if (!raw) return false;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === '1' || value === 'true';
}

export interface CatalogFilterOptions {
  sizes?: readonly string[];
  availableOnly?: boolean;
  universityId?: string | null;
}

/** Construye la ruta de catálogo combinando los filtros activos sin parámetros vacíos. */
export function buildCatalogHref(
  category: string,
  gender: GenderFilter,
  options: CatalogFilterOptions = {}
): string {
  const params = new URLSearchParams();
  if (category && category !== 'Todos') params.set('category', category);
  if (gender && gender !== 'Todos') params.set('gender', gender);
  const sizes = sanitizeSizeFilters(options.sizes?.join(',') ?? null);
  if (sizes.length > 0) params.set('sizes', sizes.join(','));
  if (options.availableOnly) params.set('available', '1');
  if (options.universityId) params.set('university', options.universityId);
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}
