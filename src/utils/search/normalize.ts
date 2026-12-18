/**
 * Normalización de texto para el buscador de Mundo Medic's.
 *
 * Reglas:
 *  - minúsculas
 *  - sin tildes (se conserva la ñ, que sí distingue palabras en español)
 *  - signos y puntuación fuera, salvo el separador de palabras
 *  - espacios repetidos colapsados
 *
 * No se eliminan palabras "vacías" (de, la, un…): el motor las ignora al
 * puntuar, pero se conservan para poder detectar frases exactas.
 */

/** Caracteres que se tratan como espacio en vez de borrarse. */
const WORD_SEPARATORS = /[\s\u00a0\-_/\\|,.;:!?¡¿"'`´¨^~+*<>=()[\]{}]+/g;

/**
 * Normaliza un texto libre: "CHAQUETA DE PSICOLOGÍA" → "chaqueta de psicologia".
 * Devuelve cadena vacía si no queda nada útil.
 */
export function normalizeText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    // Quita diacríticos salvo la tilde de la ñ (U+0303), que se recompone.
    .replace(/[\u0300-\u036f]/g, (match, offset: number, whole: string) => {
      const base = whole[offset - 1];
      return base === 'n' || base === 'N' ? match : '';
    })
    .normalize('NFC')
    .toLowerCase()
    .replace(WORD_SEPARATORS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normaliza y devuelve las palabras (tokens) del texto. */
export function tokenize(raw: string | null | undefined): string[] {
  const text = normalizeText(raw);
  if (!text) return [];
  return text.split(' ').filter(Boolean);
}

/**
 * Palabras que no aportan significado por sí solas. Se ignoran al puntuar
 * SIEMPRE que la consulta tenga otras palabras con contenido.
 */
export const STOPWORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'y', 'o', 'u', 'e', 'a', 'al', 'en', 'con', 'sin', 'por', 'para',
  'que', 'su', 'sus', 'lo', 'le', 'les', 'mi', 'mis', 'tu', 'tus',
  'es', 'son', 'como', 'mas', 'muy', 'se', 'si', 'no', 'ya',
]);

/** ¿Es una palabra sin contenido semántico? */
export function isStopword(token: string): boolean {
  return STOPWORDS.has(token);
}

/**
 * Clave de comparación "compacta": sin espacios ni signos.
 * Sirve para que "chaqueta medica" y "chaquetamedica" se encuentren.
 */
export function compactKey(raw: string | null | undefined): string {
  return normalizeText(raw).replace(/\s+/g, '');
}

/**
 * Distancia de edición (Levenshtein) con tope: si supera `max`, devuelve
 * `max + 1` sin terminar el cálculo. Barata y suficiente para tokens cortos.
 */
export function levenshtein(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[lb];
}

/**
 * Similitud 0..1 entre dos tokens, tolerante a errores de tipeo.
 * 1 = idénticos; 0.9 = uno es prefijo del otro; el resto por distancia.
 */
export function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;

  // Prefijo: "enfe" → "enfermeria", "psico" → "psicologia".
  if (shorter.length >= 3 && longer.startsWith(shorter)) {
    return 0.9 - Math.min(0.25, (longer.length - shorter.length) * 0.01);
  }

  // Abreviatura con letras omitidas: "enfeer" → "enfermeria". Si comparten
  // las 4 primeras letras y el usuario escribió al menos 4, es la misma
  // palabra a medio escribir.
  if (shorter.length >= 4 && longer.slice(0, 4) === shorter.slice(0, 4)) {
    return 0.78;
  }

  // Tope de edición según el largo: palabras cortas exigen más precisión.
  const max = shorter.length <= 4 ? 1 : shorter.length <= 7 ? 2 : 3;
  const dist = levenshtein(a, b, max);
  if (dist > max) return 0;
  return Math.max(0, 1 - dist / longer.length) * 0.85;
}
