'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/utils/supabase/requireAdmin';

/**
 * Fase 7 (1.5) / Fase 1: invalidación centralizada del catálogo público.
 *
 * Antes sólo se llamaba al cambiar el estado o borrar un producto. Faltaban:
 * crear/editar/borrar categorías, reordenar destacados y guardar ajustes.
 * Cualquier operación administrativa que afecte a lo público debe pasar por aquí.
 *
 * Se protege con verificación admin fail-closed: sin sesión válida y sin fila en
 * admin_users, no revalida nada. Cualquier error de BD también deniega.
 *
 * `revalidatePath` sólo funciona en el servidor, por eso es una Server Action.
 */
export async function revalidateCatalog() {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return { ok: false as const, reason: auth.status === 401 ? 'no-session' : 'not-admin' };
  }

  // Portada: productos, categorías y ajustes (número de WhatsApp, redes…).
  revalidatePath('/', 'page');
  // Detalle: ficha, "productos incluidos" y relacionados.
  revalidatePath('/product');
  // Listados que también leen de la base.
  revalidatePath('/categories');
  revalidatePath('/favorites');

  return { ok: true as const };
}
