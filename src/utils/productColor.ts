/**
 * productColor — utilidades para variantes de color
 *
 * Fase 1: centraliza la resolución de variantes y el acceso normalizado
 * tanto desde color_variants (nuevo esquema) como desde el esquema legacy
 * (color_hex_codes / color_images / color_name).
 */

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
      const cleanName = URL_RE.test(rawName) ? '' : rawName.trim();
      return {
        hex: v.hex.toLowerCase(),
        name: cleanName || v.hex.toUpperCase(),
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
