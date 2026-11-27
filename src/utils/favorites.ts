/**
 * Utilidad compartida para lectura y sincronización de favoritos en localStorage.
 * Centraliza la validación y el evento `favoritesUpdated` entre tarjetas,
 * modal rápido, vista de detalle y página de guardados.
 */

export const FAVORITES_KEY = 'favorites';
export const FAVORITES_EVENT = 'favoritesUpdated';

/** Parsea una cadena JSON cruda de favoritos descartando entradas no válidas. */
export function parseFavoritesList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

/** Lee los IDs guardados desde `localStorage` en el navegador. */
export function readFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseFavoritesList(localStorage.getItem(FAVORITES_KEY));
  } catch {
    return [];
  }
}

/** Alterna un `productId` en `localStorage`, notifica y retorna la nueva lista. */
export function toggleFavoriteStorage(productId: string): string[] {
  const current = readFavorites();
  const exists = current.includes(productId);
  const next = exists ? current.filter((id) => id !== productId) : [...current, productId];

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(FAVORITES_EVENT));
    } catch {
      /* Almacenamiento no disponible: al menos devolvemos el siguiente estado local. */
    }
  }
  return next;
}
