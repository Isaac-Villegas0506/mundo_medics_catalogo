/**
 * Constantes compartidas del catálogo.
 *
 * Fase 1: se agrega `status` y `color_variants` a CARD_FIELDS para que
 * las tarjetas y el modal rápido reciban estos datos desde la primera carga.
 */

/** Columnas que pinta una tarjeta de producto. */
export const CARD_FIELDS =
  'id, name, category, image_url, color_name, color_hex_codes, color_variants, sizes, tags, is_featured, is_set, status';

/** Tamaño de página del catálogo. */
export const PAGE_SIZE = 16;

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

/** Opciones de filtro por género disponibles en la portada del catálogo. */
export const GENDER_FILTERS = ['Todos', 'Varón', 'Mujer', 'Unisex'] as const;
export type GenderFilter = (typeof GENDER_FILTERS)[number];

/** Normaliza el parámetro ?gender= de la URL tolerando mayúsculas, alias y valores inválidos. */
export function sanitizeGenderFilter(raw?: string | null): GenderFilter {
  if (!raw || typeof raw !== 'string') return 'Todos';
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized === 'varon' || normalized === 'hombre') return 'Varón';
  if (normalized === 'mujer' || normalized === 'dama') return 'Mujer';
  if (normalized === 'unisex') return 'Unisex';
  return 'Todos';
}

/** Construye la ruta de catálogo combinando categoría y género activos sin parámetros vacíos. */
export function buildCatalogHref(category: string, gender: GenderFilter): string {
  const params = new URLSearchParams();
  if (category && category !== 'Todos') params.set('category', category);
  if (gender && gender !== 'Todos') params.set('gender', gender);
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}
