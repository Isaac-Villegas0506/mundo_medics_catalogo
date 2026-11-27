'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { requireAdmin } from '@/utils/supabase/requireAdmin';

/**
 * Fase 7 (1.5) / Fase 1 / Fase 2: invalidación centralizada del catálogo público.
 *
 * Cualquier operación administrativa que afecte a lo público debe pasar por aquí.
 * Además de `revalidatePath`, usa `updateTag` de Next.js 16 para expirar al instante
 * las entradas de `unstable_cache` (`catalogData.ts`) en escenarios read-your-own-writes.
 *
 * Protegida con verificación admin fail-closed (`requireAdmin`).
 */
export async function revalidateCatalog() {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false as const, reason: auth.status === 401 ? 'no-session' : 'not-admin' };
  }

  // Invalidar inmediatamente etiquetas de datos SSR cacheados.
  updateTag('catalog');
  updateTag('categories');
  updateTag('settings');
  updateTag('products');

  // Portada: productos, categorías y ajustes (número de WhatsApp, redes…).
  revalidatePath('/', 'page');
  // Detalle: ficha, "productos incluidos" y relacionados.
  revalidatePath('/product');
  // Listados que también leen de la base.
  revalidatePath('/categories');
  revalidatePath('/favorites');
  // Sitemap para buscadores.
  revalidatePath('/sitemap.xml');

  return { ok: true as const };
}
