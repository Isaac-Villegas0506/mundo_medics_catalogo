import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente del navegador con creación diferida.
 *
 * Antes se creaba al importar el módulo. Como el layout raíz monta
 * `PageViewTracker`, TODAS las páginas (incluido el 404 del build) evaluaban
 * este archivo. Sin variables de entorno, `createBrowserClient` lanzaba error
 * y el build fallaba. Ahora solo se crea cuando alguien usa de verdad el
 * cliente.
 */
let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en el entorno.'
    );
  }

  // La sesión (acceso/refresh token) se guarda en cookies para que el servidor
  // también pueda saber quién está autenticado.
  client = createBrowserClient(supabaseUrl, supabaseAnonKey, {
    isSingleton: true,
  });
  return client;
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const real = getClient();
    const value = Reflect.get(real, prop, real);
    return typeof value === 'function' ? value.bind(real) : value;
  },
});
