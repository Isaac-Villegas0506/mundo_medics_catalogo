/**
 * Fase 2 — Cliente REST público mínimo para el navegador.
 *
 * Evita arrastrar `@supabase/ssr` + `@supabase/supabase-js` (~261 KB sin comprimir)
 * al bundle inicial de rutas públicas que solo necesitan:
 *   1. Leer ajustes públicos (`settings`).
 *   2. Registrar métricas anónimas via RPC (`log_page_view`, `log_product_view`).
 *
 * Referencias estáticas a `process.env.NEXT_PUBLIC_*` para que Turbopack/Next.js
 * las sustituya en tiempo de compilación.
 */

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/** Construye la URL y cabeceras para PostgREST sin depender del SDK completo. */
export function buildPublicRestConfig(baseUrl = SUPABASE_URL, anonKey = SUPABASE_ANON_KEY) {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  if (!cleanUrl || !anonKey) return null;
  return {
    baseUrl: cleanUrl,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    },
  };
}

/**
 * Ejecuta una función RPC pública de forma ligera (`keepalive: true` para no
 * perder métricas si el visitante navega enseguida). Nunca lanza excepción.
 */
export async function callPublicRpc(
  fnName: string,
  params: Record<string, unknown>
): Promise<boolean> {
  const cfg = buildPublicRestConfig();
  if (!cfg) return false;

  try {
    const res = await fetch(`${cfg.baseUrl}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: cfg.headers,
      body: JSON.stringify(params),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Obtiene la tabla pública `settings` (`key`, `value`) por REST directo.
 * Devuelve `null` si falla la red o la configuración no existe.
 */
export async function fetchPublicSettings(): Promise<{ key: string; value: string }[] | null> {
  const cfg = buildPublicRestConfig();
  if (!cfg) return null;

  try {
    const res = await fetch(`${cfg.baseUrl}/rest/v1/settings?select=key,value`, {
      method: 'GET',
      headers: cfg.headers,
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return null;
    return data.filter(
      (item): item is { key: string; value: string } =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as { key?: unknown }).key === 'string' &&
        typeof (item as { value?: unknown }).value === 'string'
    );
  } catch {
    return null;
  }
}
