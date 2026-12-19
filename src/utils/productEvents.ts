/**
 * Fase 43 — Registro de interacciones de producto (analítica real).
 *
 * Un único punto de entrada para todos los eventos, de modo que ninguna
 * tarjeta, modal o ficha pueda contar dos veces la misma acción:
 *
 *   · `view`         → el producto se muestra en pantalla (tarjeta visible).
 *   · `modal_open`   → se abre la vista rápida / modal de características.
 *   · `inquiry`      → consulta individual (botón de WhatsApp de un producto).
 *   · `inquiry_list` → consulta de un producto dentro de una lista enviada.
 *
 * Antiduplicado en dos capas:
 *   1. Cliente: una clave por (producto, tipo, ventana) en sessionStorage.
 *   2. Servidor: la función SQL ignora el mismo evento de la misma sesión
 *      dentro de 30 s (protege frente a re-renders y pestañas duplicadas).
 *
 * Privacidad: solo se envía un id de sesión anónimo aleatorio (UUID v4
 * guardado en sessionStorage). Nunca datos personales.
 *
 * Si la migración 015 aún no está aplicada, las llamadas fallan en silencio:
 * la tienda sigue funcionando exactamente igual.
 */

import { callPublicRpc } from '@/utils/supabase/publicRest';

export type ProductEventType = 'view' | 'modal_open' | 'inquiry';

/** Origen de la interacción, para poder desglosar en el panel. */
export type ProductEventSource =
  | 'catalog'
  | 'search'
  | 'category'
  | 'favorites'
  | 'modal'
  | 'product_detail'
  | 'related'
  | 'inquiry_panel';

const SESSION_KEY = 'mm_analytics_session';

/** Ventana de deduplicación por tipo (ms). Una vista repetida en la misma
 *  sesión no vuelve a contar; un modal sí puede abrirse varias veces, pero no
 *  dos veces en el mismo instante por un doble render. */
const DEDUPE_WINDOW: Record<ProductEventType, number> = {
  view: 30 * 60 * 1000, // 30 min por sesión
  modal_open: 5 * 1000, // 5 s
  inquiry: 3 * 1000, // 3 s
};

/** Id de sesión anónimo (UUID v4). Estable durante la pestaña. */
export function getAnalyticsSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        id = crypto.randomUUID();
      } else {
        id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      }
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    // Sin sessionStorage: se registra sin id (el servidor no deduplica por sesión).
    return null;
  }
}

/** ¿Ya se registró este evento en la ventana de deduplicación? */
function alreadyLogged(key: string, windowMs: number): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    if (Date.now() - at < windowMs) return true;
    return false;
  } catch {
    return false;
  }
}

function markLogged(key: string) {
  try {
    window.sessionStorage.setItem(key, String(Date.now()));
  } catch {
    /* sin almacenamiento: se acepta el posible duplicado */
  }
}

/**
 * Registra una interacción de producto. Nunca lanza y no bloquea la UI.
 * Devuelve `true` si se envió la petición.
 */
export function logProductEvent(
  productId: string,
  eventType: ProductEventType,
  source: ProductEventSource = 'catalog'
): boolean {
  if (!productId) return false;

  const dedupeKey = `mm_ev:${eventType}:${productId}`;
  if (alreadyLogged(dedupeKey, DEDUPE_WINDOW[eventType])) return false;
  markLogged(dedupeKey);

  const sessionId = getAnalyticsSessionId();
  void callPublicRpc('log_product_event', {
    p_product_id: productId,
    p_event_type: eventType,
    p_source: source,
    p_session_id: sessionId,
  });
  return true;
}

/**
 * Registra el envío de una lista de consulta: una fila de lote y una fila
 * `inquiry_list` por cada producto de la lista. El servidor ignora ids
 * repetidos y productos inexistentes.
 */
export function logInquiryList(
  productIds: string[],
  source: ProductEventSource = 'inquiry_panel'
): boolean {
  const ids = [...new Set(productIds.filter((id) => typeof id === 'string' && id.length > 0))];
  if (ids.length === 0) return false;

  // Ventana corta: evita doble clic en «Consultar por WhatsApp».
  const dedupeKey = `mm_ev:inquiry_list:${ids.slice().sort().join(',')}`;
  if (alreadyLogged(dedupeKey, 3000)) return false;
  markLogged(dedupeKey);

  const sessionId = getAnalyticsSessionId();
  void callPublicRpc('log_inquiry_list', {
    p_product_ids: ids,
    p_source: source,
    p_session_id: sessionId,
  });
  return true;
}
