/**
 * Fase 51 — Calidades de tela (materiales) de un producto.
 *
 * Un producto puede estar disponible en varias telas (Antifluido, Drill,
 * Tafeta…). Se guardan en `products.materials` (text[]). El campo antiguo
 * `products.material` se conserva como texto unido para no romper consultas
 * ni el buscador.
 */

/** Materiales por defecto si el administrador aún no ha configurado la lista. */
export const DEFAULT_MATERIAL_OPTIONS = ['Antifluido', 'Drill', 'Tafeta'] as const;

/** Clave de `settings` donde vive la lista configurable de materiales. */
export const MATERIAL_OPTIONS_SETTING = 'material_options';

/** Parsea la lista de materiales guardada en settings (separada por comas). */
export function parseMaterialOptions(raw: string | null | undefined): string[] {
  if (!raw) return [...DEFAULT_MATERIAL_OPTIONS];
  const list = String(raw)
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return list.length > 0 ? [...new Set(list)] : [...DEFAULT_MATERIAL_OPTIONS];
}

/** Serializa la lista de materiales para guardarla en settings. */
export function serializeMaterialOptions(list: string[]): string {
  return [...new Set(list.map((m) => m.trim()).filter(Boolean))].join(',');
}

/** Normaliza los materiales de un producto (lista + respaldo del campo antiguo). */
export function productMaterials(product: {
  materials?: string[] | null;
  material?: string | null;
}): string[] {
  const list = (product.materials ?? []).map((m) => String(m).trim()).filter(Boolean);
  if (list.length > 0) return [...new Set(list)];
  const legacy = (product.material ?? '').trim();
  return legacy ? [legacy] : [];
}

/** Texto unido para `products.material` (campo antiguo y búsqueda). */
export function materialsToLegacyText(list: string[]): string | null {
  const clean = list.map((m) => m.trim()).filter(Boolean);
  return clean.length > 0 ? clean.join(', ') : null;
}
