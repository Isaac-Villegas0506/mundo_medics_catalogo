/**
 * requireAdmin — helper de servidor fail-closed
 *
 * Verifica que la sesión activa corresponda a un administrador registrado
 * en la tabla `admin_users`. Falla de forma cerrada: cualquier error de BD
 * o de autenticación deniega el acceso (nunca lo permite por defecto).
 *
 * @returns `{ ok: true, userId }` o `{ ok: false, status: 401|403|503, error }`
 */
import { createClient } from '@/utils/supabase/server';

export type RequireAdminOk = { ok: true; userId: string };
export type RequireAdminFail = { ok: false; status: 401 | 403 | 503; error: string };
export type RequireAdminResult = RequireAdminOk | RequireAdminFail;

export async function requireAdmin(): Promise<RequireAdminResult> {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return { ok: false, status: 503, error: 'No se pudo crear el cliente de base de datos' };
  }

  // 1. Obtener usuario autenticado
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return { ok: false, status: 401, error: 'No autenticado' };
  }

  // 2. Verificar que sea administrador — fail-closed: si hay error de BD, deniega
  const { data: adminRow, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError) {
    // Error de BD → acceso denegado (fail-closed), no permitido
    return { ok: false, status: 503, error: 'Error al verificar permisos de administración' };
  }

  if (!adminRow) {
    return { ok: false, status: 403, error: 'Sin permiso de administración' };
  }

  return { ok: true, userId: user.id };
}
