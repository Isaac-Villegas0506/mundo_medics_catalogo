/**
 * Fase 48 — Registro de interacciones de producto (analítica avanzada).
 *
 * Un único punto de entrada para todos los eventos, de modo que ninguna
 * tarjeta, modal o ficha pueda contar dos veces la misma acción:
 *
 *   · `view`            → la tarjeta entra en pantalla (IntersectionObserver).
 *   · `modal_open`      → se abre la vista rápida / modal de características.
 *   · `inquiry`         → consulta individual (botón de WhatsApp).
 *   · `inquiry_list`    → consulta de un producto dentro de una lista enviada.
 *   · `card_click`      → clic en la tarjeta (abre el modal).
 *   · `add_to_list`     → producto añadido a la lista de consulta.
 *   · `remove_from_list`→ producto retirado de la lista.
 *   · `share`           → producto compartido.
 *   · `search` / `search_no_results` → búsqueda en el catálogo.
 *   · `filter_apply`    → filtro aplicado (universidad, género, orden).
 *
 * Antiduplicado en dos capas:
 *   1. Cliente: una clave por (producto, tipo, ventana) en sessionStorage.
 *   2. Servidor: la función SQL ignora el mismo evento de la misma sesión
 *      dentro de 30 s (protege frente a re-renders y pestañas duplicadas).
 *
 * Privacidad: se envía un id de sesión anónimo (sessionStorage) y un id de
 * visitante seudónimo (localStorage, UUID v4). Nunca datos personales.
 *
 * Si la migración 016 aún no está aplicada, las llamadas fallan en silencio:
 * la tienda sigue funcionando exactamente igual.
 */

import { callPublicRpc } from '@/utils/supabase/publicRest';

export type ProductEventType =
  | 'view'
  | 'modal_open'
  | 'inquiry'
  | 'card_click'
  | 'add_to_list'
  | 'remove_from_list'
  | 'share';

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
const VISITOR_KEY = 'mm_analytics_visitor';

/** Ventana de deduplicación por tipo (ms). Una vista repetida en la misma
 *  sesión no vuelve a contar; un modal sí puede abrirse varias veces, pero no
 *  dos veces en el mismo instante por un doble render. */
const DEDUPE_WINDOW: Record<ProductEventType, number> = {
  view: 30 * 60 * 1000, // 30 min por sesión
  modal_open: 5 * 1000, // 5 s
  inquiry: 3 * 1000, // 3 s
  card_click: 2 * 1000,
  add_to_list: 2 * 1000,
  remove_from_list: 2 * 1000,
  share: 5 * 1000,
};

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Id de sesión anónimo (UUID v4). Estable durante la pestaña. */
export function getAnalyticsSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = randomId();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * Id de visitante seudónimo (UUID v4). Persiste en localStorage para poder
 * contar visitantes únicos y recurrentes sin crear cuentas ni guardar datos
 * personales. Si el navegador bloquea el almacenamiento, devuelve null.
 */
export function getAnalyticsVisitorId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomId();
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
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

export interface ProductEventOptions {
  /** Metadatos libres del evento (nº de resultados, filtro, etc.). */
  metadata?: Record<string, unknown>;
  /** Tiempo (ms) que el modal estuvo abierto. */
  durationMs?: number;
}

/**
 * Registra una interacción de producto. Nunca lanza y no bloquea la UI.
 * Devuelve `true` si se envió la petición.
 */
export function logProductEvent(
  productId: string,
  eventType: ProductEventType,
  source: ProductEventSource = 'catalog',
  options: ProductEventOptions = {}
): boolean {
  if (!productId) return false;

  const dedupeKey = `mm_ev:${eventType}:${productId}`;
  if (alreadyLogged(dedupeKey, DEDUPE_WINDOW[eventType])) return false;
  markLogged(dedupeKey);

  const sessionId = getAnalyticsSessionId();
  const visitorId = getAnalyticsVisitorId();

  /* Fase 48 — La firma nueva (7 parámetros) vive en la migración 016. Mientras
     no esté aplicada, se cae a la firma de 015 (4 parámetros) para no perder
     el registro de eventos. */
  void (async () => {
    const ok = await callPublicRpc('log_product_event', {
      p_product_id: productId,
      p_event_type: eventType,
      p_source: source,
      p_session_id: sessionId,
      p_visitor_id: visitorId,
      p_metadata: options.metadata ?? null,
      p_duration_ms: options.durationMs ?? null,
    });
    if (!ok) {
      await callPublicRpc('log_product_event', {
        p_product_id: productId,
        p_event_type: eventType,
        p_source: source,
        p_session_id: sessionId,
      });
    }
  })();
  return true;
}

/**
 * Registra el tiempo que el modal de características estuvo abierto.
 *
 * Va como un `modal_open` con `duration_ms` y `metadata.closed = true`. No pasa
 * por el antiduplicado de `modal_open` (que bloquearía el envío si el modal se
 * cerró en menos de 5 s): cada cierre es un envío legítimo.
 */
export function logModalDuration(productId: string, durationMs: number): boolean {
  if (!productId || durationMs < 300) return false;

  /* Solo la firma de 016 admite duración; si no está aplicada, el RPC falla en
     silencio y no se pierde nada crítico (el modal_open ya quedó registrado). */
  void callPublicRpc('log_product_event', {
    p_product_id: productId,
    p_event_type: 'modal_open',
    p_source: 'modal',
    p_session_id: getAnalyticsSessionId(),
    p_visitor_id: getAnalyticsVisitorId(),
    p_metadata: { closed: true },
    p_duration_ms: Math.round(durationMs),
  });
  return true;
}

/**
 * Registra una búsqueda del catálogo. Si no hay resultados se guarda como
 * `search_no_results` para poder listar las búsquedas vacías en el panel.
 */
export function logSearch(query: string, results: number): boolean {
  const clean = query.trim();
  if (clean.length < 2) return false;

  const dedupeKey = `mm_search:${clean.toLowerCase()}`;
  if (alreadyLogged(dedupeKey, 20 * 1000)) return false;
  markLogged(dedupeKey);

  void callPublicRpc('log_search', {
    p_query: clean,
    p_results: Math.max(0, results),
    p_source: 'search',
    p_session_id: getAnalyticsSessionId(),
    p_visitor_id: getAnalyticsVisitorId(),
  });
  return true;
}

/** Registra un filtro aplicado (universidad, género, orden…). */
export function logFilterApply(source: string, metadata: Record<string, unknown>): boolean {
  const key = `mm_filter:${source}:${JSON.stringify(metadata)}`;
  if (alreadyLogged(key, 5 * 1000)) return false;
  markLogged(key);

  void callPublicRpc('log_client_event', {
    p_event_type: 'filter_apply',
    p_source: source,
    p_session_id: getAnalyticsSessionId(),
    p_visitor_id: getAnalyticsVisitorId(),
    p_metadata: metadata,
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
  const visitorId = getAnalyticsVisitorId();

  /* Fase 48 — La firma nueva (4 parámetros) vive en 016; si aún no está
     aplicada, se cae a la de 015 (3 parámetros). */
  void (async () => {
    const ok = await callPublicRpc('log_inquiry_list', {
      p_product_ids: ids,
      p_source: source,
      p_session_id: sessionId,
      p_visitor_id: visitorId,
    });
    if (!ok) {
      await callPublicRpc('log_inquiry_list', {
        p_product_ids: ids,
        p_source: source,
        p_session_id: sessionId,
      });
    }
  })();
  return true;
}
