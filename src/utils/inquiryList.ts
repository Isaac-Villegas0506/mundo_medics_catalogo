/**
 * Fase 22 — Lista de consulta (varios productos en un solo mensaje de WhatsApp).
 *
 * El cliente va guardando productos y al final envía UNA consulta con todos,
 * en vez de abrir WhatsApp producto por producto.
 *
 * Se guarda en localStorage (como los favoritos) porque el catálogo es público y
 * no requiere cuenta. El evento `inquiryUpdated` mantiene sincronizadas todas
 * las vistas de la misma pestaña.
 */

export const INQUIRY_KEY = 'inquiry_list';
export const INQUIRY_EVENT = 'inquiryUpdated';

/** Suscripción compatible con `useSyncExternalStore` para sincronizar lista entre componentes y pestañas. */
export function subscribeInquiry(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === INQUIRY_KEY || e.key === null) onStoreChange();
  };
  window.addEventListener(INQUIRY_EVENT, onStoreChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(INQUIRY_EVENT, onStoreChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function getInquirySnapshot(): string {
  if (typeof window === 'undefined') return '[]';
  try {
    return localStorage.getItem(INQUIRY_KEY) || '[]';
  } catch {
    return '[]';
  }
}

export function getInquiryServerSnapshot(): string {
  return '[]';
}

/** Un producto dentro de la lista de consulta. */
export interface InquiryItem {
  id: string;
  name: string;
  color_name?: string;
  /** Hex real del color elegido (para la muestra circular de la lista). */
  color_hex?: string;
  /** El producto está marcado como de color único. */
  single_color?: boolean;
  /** Público objetivo del producto (Mujer / Hombre / Unisex). */
  audience?: string;
  size?: string;
  image_url?: string | null;
  /** Ubicaciones de bordado elegidas (ids de `EMBROIDERY_LOCATIONS`). */
  embroidery_locations?: string[];
  /** Cargo del bordado para esta prenda, ya calculado. */
  embroidery_price?: number;
}

/** Parsea un JSON serializado de lista de consulta tolerando entradas corruptas. */
export function parseInquiryRaw(raw: string | null): InquiryItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is InquiryItem =>
        x && typeof x.id === 'string' && typeof x.name === 'string'
    );
  } catch {
    return [];
  }
}

/** Lee la lista tolerando datos corruptos o ausentes. */
export function getInquiryList(): InquiryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseInquiryRaw(localStorage.getItem(INQUIRY_KEY));
  } catch {
    return [];
  }
}

/** Guarda la lista y avisa a las demás vistas. */
export function saveInquiryList(items: InquiryItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(INQUIRY_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(INQUIRY_EVENT));
  } catch {
    // localStorage lleno o bloqueado: la lista simplemente no persiste.
  }
}

/** Añade (o actualiza) un producto. Devuelve `true` si ya estaba. */
export function addToInquiry(item: InquiryItem): boolean {
  const list = getInquiryList();
  const exists = list.some((x) => x.id === item.id);

  // Si ya estaba, se actualiza color/talla por si los cambió.
  const next = exists
    ? list.map((x) => (x.id === item.id ? { ...x, ...item } : x))
    : [...list, item];

  saveInquiryList(next);
  return exists;
}

export function removeFromInquiry(id: string) {
  saveInquiryList(getInquiryList().filter((x) => x.id !== id));
}

export function clearInquiry() {
  saveInquiryList([]);
}

/**
 * Construye el mensaje de WhatsApp con todos los productos de la lista.
 *
 * Se numera cada producto y se incluyen color y talla cuando existen, para que
 * el dueño pueda responder sin preguntar de nuevo.
 */
export function buildInquiryMessage(items: InquiryItem[], siteUrl?: string): string {
  if (items.length === 0) return 'Hola, tengo una consulta desde la tienda.';

  const baseUrl = (siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '');

  const lineas = items.map((item, i) => {
    const detalles: string[] = [];
    if (item.color_name) detalles.push(`Color: ${item.color_name}`);
    if (item.size) detalles.push(`Talla: ${item.size}`);
    const sufijo = detalles.length > 0 ? ` (${detalles.join(' · ')})` : '';

    /* El bordado se detalla en su propia línea: el dueño necesita saber qué
       ubicaciones pidió el cliente y cuánto suma, sin abrir la ficha. */
    const bordado =
      item.embroidery_locations && item.embroidery_locations.length > 0
        ? `\n   Bordado: ${item.embroidery_locations.join(', ')} (+S/ ${(item.embroidery_price ?? 0).toFixed(2)})`
        : '';

    const enlace = baseUrl
      ? `\n   Ver producto: ${baseUrl}/product?id=${encodeURIComponent(item.id)}`
      : '';

    return `${i + 1}. ${item.name.trim()}${sufijo}${bordado}${enlace}`;
  });

  const conBordado = items.filter(
    (x) => x.embroidery_locations && x.embroidery_locations.length > 0
  );
  const totalBordado = conBordado.reduce((sum, x) => sum + (x.embroidery_price ?? 0), 0);

  const resumen =
    totalBordado > 0
      ? `\nBordado personalizado en ${conBordado.length} prenda${conBordado.length === 1 ? '' : 's'}: +S/ ${totalBordado.toFixed(2)}`
      : '';

  return [
    '¡Hola! Quisiera consultar por estos productos:',
    '',
    ...lineas,
    resumen,
    '',
    `Son ${items.length} producto${items.length === 1 ? '' : 's'}. ¿Me confirmas disponibilidad y precio?`,
  ]
    .filter((line) => line !== '')
    .join('\n');
}
