/**
 * Firma visual mínima de una imagen para detectar fotografías repetidas.
 *
 * El catálogo puede guardar la misma foto dos veces con URLs distintas: la
 * portada (`image_url`) y la foto de una variante de color subida por separado
 * son archivos diferentes con el mismo contenido. Comparar solo la URL no las
 * reconoce como la misma imagen, así que aquí se compara el contenido: cada
 * foto se reduce a una rejilla de 16×16 y se mide la diferencia media por canal.
 *
 * Si el navegador no puede leer los píxeles (CORS, imagen caída), devuelve
 * `null` y quien llama conserva la galería tal cual: nunca se descarta una
 * imagen por un fallo de lectura.
 */

const GRID = 16;

/** Diferencia media por canal (0-255) a partir de la cual dos fotos son la misma. */
export const SAME_IMAGE_THRESHOLD = 6;

export interface ImageSignature {
  /** RGB reducido a GRID×GRID, en orden de filas. */
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

const cache = new Map<string, Promise<ImageSignature | null>>();

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function compute(url: string): Promise<ImageSignature | null> {
  if (typeof document === 'undefined' || !url) return null;
  const img = await loadImage(url);
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = GRID;
    canvas.height = GRID;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, GRID, GRID);
    const { data } = ctx.getImageData(0, 0, GRID, GRID);
    const pixels = new Uint8ClampedArray(GRID * GRID * 3);
    let out = 0;
    for (let i = 0; i < data.length; i += 4) {
      pixels[out++] = data[i];
      pixels[out++] = data[i + 1];
      pixels[out++] = data[i + 2];
    }
    return { pixels, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return null;
  }
}

/** Firma de la imagen, memorizada por URL durante la sesión. */
export function getImageSignature(url: string): Promise<ImageSignature | null> {
  if (!url) return Promise.resolve(null);
  const cached = cache.get(url);
  if (cached) return cached;
  const promise = compute(url);
  cache.set(url, promise);
  return promise;
}

/** Diferencia media por canal entre dos firmas (0 = idénticas). */
export function signatureDifference(a: ImageSignature, b: ImageSignature): number {
  if (a.pixels.length !== b.pixels.length) return Number.POSITIVE_INFINITY;
  let total = 0;
  for (let i = 0; i < a.pixels.length; i += 1) {
    total += Math.abs(a.pixels[i] - b.pixels[i]);
  }
  return total / a.pixels.length;
}

/**
 * ¿Las dos URLs sirven la misma fotografía? Devuelve `false` si alguna no se
 * pudo leer: ante la duda, se conserva la imagen.
 */
export async function areSameImage(urlA: string, urlB: string): Promise<boolean> {
  if (!urlA || !urlB) return false;
  if (urlA.split('#')[0].split('?')[0].trim() === urlB.split('#')[0].split('?')[0].trim()) {
    return true;
  }
  const [a, b] = await Promise.all([getImageSignature(urlA), getImageSignature(urlB)]);
  if (!a || !b) return false;
  if (a.width !== b.width || a.height !== b.height) return false;
  return signatureDifference(a, b) <= SAME_IMAGE_THRESHOLD;
}
