/**
 * productColor — utilidades para variantes de color
 *
 * Fase 1: centraliza la resolución de variantes y el acceso normalizado
 * tanto desde color_variants (nuevo esquema) como desde el esquema legacy
 * (color_hex_codes / color_images / color_name).
 */

/**
 * Marca explícita de «Color único».
 *
 * Se guarda como etiqueta técnica dentro de `products.tags` para reutilizar la
 * estructura existente sin migrar el modelo de datos. No es una etiqueta
 * decorativa: las tarjetas y los badges la filtran y nunca la pintan como badge.
 */
export const SINGLE_COLOR_TAG = 'Color único';

/** ¿El administrador marcó este producto como de color único? */
export function isSingleColorProduct(product: { tags?: string[] | null }): boolean {
  return (product.tags || []).includes(SINGLE_COLOR_TAG);
}

/** Variante de color normalizada para uso interno. */
export interface ColorVariant {
  hex: string;
  /** Nombre legible (nunca un hex crudo ni una URL). */
  name: string;
  /** URL de imagen opcional. */
  image: string;
}

/** Color seleccionable, con el nombre que se le puede mostrar al cliente. */
export interface SelectedColor {
  hex: string;
  /** Nombre legible: el real si existe, o el propio hex. */
  label: string;
}

/** Expresión regular para detectar URLs corrompidas en el campo name. */
const URL_RE = /^https?:\/\//i;

/** Expresión regular para validar formato hex #RRGGBB. */
const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Nombres breves para los colores base más habituales del catálogo. */
const READABLE_COLOR_NAMES: Record<string, string> = {
  '#ffffff': 'Blanco',
  '#f8f8f8': 'Blanco',
  '#f5f5f5': 'Blanco',
  '#000000': 'Negro',
  '#808080': 'Gris',
  '#d3d3d3': 'Gris',
  '#ff0000': 'Rojo',
  '#e53935': 'Rojo',
  '#0000ff': 'Azul',
  '#1e90ff': 'Azul',
  '#00ffff': 'Celeste',
  '#87ceeb': 'Celeste',
  '#00ff00': 'Verde',
  '#008000': 'Verde',
  '#ffff00': 'Amarillo',
  '#ffa500': 'Naranja',
  '#800080': 'Morado',
  '#ffc0cb': 'Rosa',
  '#ff69b4': 'Rosa',
  '#8b4513': 'Café',
  '#f5f5dc': 'Beige',
  '#800020': 'Vino',
  '#40e0d0': 'Turquesa',
  '#c8a2c8': 'Lila',
};

/** Devuelve un nombre legible; si el hex no es habitual, conserva el código. */
function readableColorName(hex: string): string {
  return READABLE_COLOR_NAMES[hex.toLowerCase()] || hex.toUpperCase();
}

/**
 * Normaliza las variantes de color de un producto.
 * Prioriza `color_variants`; si está vacío, usa el esquema legacy.
 * Limpia entradas corrompidas (URLs en campo name, hex inválidos).
 *
 * @param product - Objeto parcial del producto con campos de color.
 */
export function normalizeColorVariants(product: {
  color_variants?: { hex: string; name: string; image?: string }[] | null;
  color_hex_codes?: string[] | null;
  color_images?: Record<string, string> | null;
  color_name?: string | null;
}): ColorVariant[] {
  // 1. Intentar desde color_variants
  const fromVariants = (product.color_variants || [])
    .filter((v) => v && v.hex && HEX_RE.test(v.hex))
    .map((v) => {
      // Limpiar nombre corrompido (URL en campo name)
      const rawName = v.name || '';
      const cleanName =
 URL_RE.test(rawName) || HEX_RE.test(rawName.trim()) ? '' : rawName.trim();
      return {
        hex: v.hex.toLowerCase(),
        name: cleanName || readableColorName(v.hex),
        image: v.image && !URL_RE.test(v.hex) ? (v.image || '') : (v.image || ''),
      };
    });

  if (fromVariants.length > 0) return fromVariants;

  // 2. Fallback legacy: color_hex_codes + color_images + color_name
  const hexCodes = (product.color_hex_codes || []).filter((h) => h && HEX_RE.test(h));
  if (hexCodes.length === 0) return [];

  const colorImages = product.color_images || {};
  const colorName = (product.color_name || '').trim();

  return hexCodes.map((hex) => {
    const img = colorImages[hex] || '';
    // Con un solo color y nombre real, usar el nombre; con varios, usar el hex
    const name =
      hexCodes.length === 1 && colorName.length > 0 ? colorName : hex.toUpperCase();
    return { hex: hex.toLowerCase(), name, image: img };
  });
}

/**
 * Indica si un color hex es claro (luminancia relativa alta).
 *
 * Se usa para dar a las muestras claras —blanco, celeste, beige— un borde
 * visible: sin él, una muestra blanca desaparece sobre el fondo blanco de la
 * tarjeta y el cliente no ve que hay un color seleccionable.
 */
export function isLightHex(hex: string): boolean {
  if (!HEX_RE.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.72;
}

/**
 * Devuelve la variante en el índice dado (nunca lanza por índice fuera de rango).
 */
export function getVariantAt(
  variants: ColorVariant[],
  index: number
): ColorVariant | null {
  if (variants.length === 0) return null;
  const safeIndex = Number.isInteger(index) && index >= 0 && index < variants.length ? index : 0;
  return variants[safeIndex] ?? null;
}

/**
 * Función de compatibilidad: igual que antes pero usa color_hex_codes + color_name.
 * Se mantiene para no romper usos existentes.
 */
export function getSelectedColor(
  hexCodes: string[] | null | undefined,
  colorName: string | null | undefined,
  index: number
): SelectedColor | null {
  if (!hexCodes || hexCodes.length === 0) return null;

  const safeIndex = Number.isInteger(index) && index >= 0 && index < hexCodes.length ? index : 0;
  const hex = hexCodes[safeIndex];
  if (!hex) return null;

  const useName = hexCodes.length === 1 && colorName && colorName.trim().length > 0;

  return {
    hex,
    label: useName ? colorName!.trim() : hex.toUpperCase(),
  };
}
