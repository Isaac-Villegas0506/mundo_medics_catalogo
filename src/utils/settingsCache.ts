export type StoreSettings = Record<string, string>;
export type SettingsFetcher = () => Promise<{ key: string; value: string }[] | null>;

const TTL_MS = 5 * 60 * 1000; // 5 minutos

// Caché explícita y documentada de la configuración pública (whatsapp, redes,
// mapa). Es la única excepción permitida a "no usar variables de módulo como
// caché": son datos públicos, de solo lectura y cambian muy poco (plan, 8.6).
let cached: { data: StoreSettings; at: number } | null = null;
let inFlight: Promise<StoreSettings> | null = null;

/** Invalida la caché. Se llama al guardar Ajustes en el panel. */
export function invalidateSettingsCache() {
  cached = null;
  inFlight = null;
}

/**
 * Precarga la caché desde datos ya obtenidos en SSR (evita una consulta REST
 * duplicada durante la hidratación de la portada o ficha de producto).
 */
export function seedSettingsCache(data: StoreSettings | null | undefined) {
  if (!data || Object.keys(data).length === 0) return;
  if (cached && Date.now() - cached.at < TTL_MS) return;
  cached = { data, at: Date.now() };
}

/**
 * Devuelve la configuración de la tienda. Reutiliza el resultado durante 5 min
 * y deduplica llamadas simultáneas para no repetir la consulta.
 *
 * Fase 2: lee mediante REST directo (`fetchPublicSettings`) cargado bajo demanda
 * en lugar de arrastrar el SDK completo de Supabase al bundle inicial.
 */
export async function getStoreSettings(
  force = false,
  fetcher?: SettingsFetcher
): Promise<StoreSettings> {
  const now = Date.now();

  if (!force && cached && now - cached.at < TTL_MS) {
    return cached.data;
  }
  if (!force && inFlight) {
    return inFlight;
  }

  inFlight = (async () => {
    const load =
      fetcher ??
      (await import('@/utils/supabase/publicRest')).fetchPublicSettings;
    const data = await load();
    if (!data) {
      // Si falla, devolvemos lo último bueno que tengamos (o vacío).
      return cached?.data ?? {};
    }
    const map = data.reduce<StoreSettings>(
      (acc, curr) => ({ ...acc, [curr.key]: curr.value }),
      {}
    );
    cached = { data: map, at: Date.now() };
    return map;
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}
