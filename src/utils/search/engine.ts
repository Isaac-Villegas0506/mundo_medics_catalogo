/**
 * Motor de búsqueda del catálogo de Mundo Medic's.
 *
 * Sin dependencias externas: el catálogo es pequeño (decenas de productos) y
 * vive en memoria en el cliente, así que un índice propio es más rápido y
 * predecible que cargar un motor completo. La arquitectura queda aislada en
 * este módulo para poder sustituirlo por Orama/Meilisearch si el catálogo
 * crece sin tocar los componentes.
 *
 * Qué hace:
 *  - normaliza la consulta (minúsculas, sin tildes, sin signos)
 *  - expande cada palabra con el diccionario de conceptos (sinónimos,
 *    abreviaturas, carreras, prendas, universidades, colores, público)
 *  - tolera errores de tipeo con distancia de edición y prefijos
 *  - puntúa cada producto por campo (nombre > carrera > prenda > universidad…)
 *  - exige cobertura de la consulta para no devolver ruido
 */

import type { Product } from '@/types/product';
import {
  compactKey,
  isStopword,
  normalizeText,
  tokenSimilarity,
  tokenize,
} from './normalize';
import {
  CONCEPTS,
  conceptTerms,
  conceptsByPrefix,
  conceptsForTerm,
  type Concept,
  type ConceptKind,
} from './dictionary';

export interface SearchUniversity {
  id: string;
  name: string;
  short_name?: string | null;
}

export interface SearchCareer {
  id: string;
  name: string;
}

export interface SearchIndex {
  docs: SearchDoc[];
  universities: Map<string, SearchUniversity>;
  careers: Map<string, SearchCareer>;
}

type FieldKey =
  | 'name'
  | 'code'
  | 'category'
  | 'career'
  | 'university'
  | 'audience'
  | 'color'
  | 'tags'
  | 'sizes'
  | 'description'
  | 'material';

interface IndexedField {
  key: FieldKey;
  weight: number;
  text: string;
  tokens: string[];
}

export interface SearchDoc {
  product: Product;
  name: string;
  nameCompact: string;
  fields: IndexedField[];
  /** Conceptos a los que pertenece el producto (prenda, carrera, universidad…). */
  concepts: Concept[];
  /** Familias de concepto (p. ej. cualquier prenda → familia "prenda"). */
  families: Set<string>;
}

export interface SearchHit {
  product: Product;
  score: number;
  /** Campos donde coincidió la consulta, para resaltar y depurar. */
  matchedFields: FieldKey[];
}

export interface SearchResult {
  hits: SearchHit[];
  /** Conceptos reconocidos en la consulta. */
  concepts: Concept[];
  /** Corrección sugerida ("¿Quisiste decir…?") cuando aporta. */
  corrected: string | null;
  /** Palabras de la consulta que no encontraron coincidencia. */
  unmatched: string[];
}

const FIELD_WEIGHTS: Record<FieldKey, number> = {
  name: 10,
  code: 9,
  career: 7,
  category: 6,
  university: 6,
  audience: 3,
  color: 2.5,
  tags: 2,
  sizes: 1.5,
  description: 1.5,
  material: 1,
};

/** Familias: todos los conceptos de un mismo tipo comparten "familia". */
const FAMILY_BY_KIND: Record<ConceptKind, string> = {
  carrera: 'carrera',
  prenda: 'prenda',
  universidad: 'universidad',
  instituto: 'instituto',
  publico: 'publico',
  color: 'color',
};

/** Campo que mejor representa a cada tipo de concepto, para el ranking. */
const FIELD_FOR_KIND: Record<ConceptKind, FieldKey> = {
  carrera: 'career',
  prenda: 'category',
  universidad: 'university',
  instituto: 'university',
  publico: 'audience',
  color: 'color',
};

function field(key: FieldKey, value: string | string[] | null | undefined): IndexedField {
  const text = Array.isArray(value) ? value.join(' ') : (value ?? '');
  const normalized = normalizeText(text);
  return {
    key,
    weight: FIELD_WEIGHTS[key],
    text: normalized,
    tokens: normalized ? normalized.split(' ') : [],
  };
}

/** Conceptos que describen a un producto a partir de sus propios atributos. */
function conceptsForProduct(
  product: Product,
  careers: Map<string, SearchCareer>,
  universities: Map<string, SearchUniversity>
): Concept[] {
  const found = new Map<string, Concept>();

  // Prenda: por categoría y por nombre.
  const categoryText = normalizeText(product.category);
  const nameText = normalizeText(product.name);
  for (const concept of CONCEPTS) {
    if (concept.kind !== 'prenda') continue;
    if (concept.terms.some((t) => categoryText === t || nameText.includes(t))) {
      found.set(concept.id, concept);
    }
  }
  // Carreras: manda `career_ids` (dato real del producto). El nombre solo
  // sirve de respaldo cuando contiene la etiqueta completa de la carrera
  // ("Chaqueta de Psicología"), nunca una palabra suelta como "médica".
  const careerNames = (product.career_ids ?? [])
    .map((id) => careers.get(id)?.name)
    .filter((n): n is string => Boolean(n));
  for (const concept of CONCEPTS) {
    if (concept.kind !== 'carrera') continue;
    const label = normalizeText(concept.label);
    if (careerNames.some((n) => normalizeText(n) === label || normalizeText(n).includes(label))) {
      found.set(concept.id, concept);
    } else if (nameText.includes(label)) {
      found.set(concept.id, concept);
    }
  }
  // Universidad: por id y por nombre corto dentro del nombre/descripción.
  const uni = product.university_id ? universities.get(product.university_id) : undefined;
  if (uni) {
    const short = normalizeText(uni.short_name || '');
    const full = normalizeText(uni.name);
    for (const concept of CONCEPTS) {
      if (concept.kind !== 'universidad') continue;
      if (concept.terms.includes(short) || concept.terms.includes(full)) {
        found.set(concept.id, concept);
      }
    }
  }
  // Público.
  if (product.audience) {
    const audience = normalizeText(product.audience);
    for (const concept of CONCEPTS) {
      if (concept.kind === 'publico' && concept.terms.includes(audience)) {
        found.set(concept.id, concept);
      }
    }
  }
  // Colores.
  const colorText = normalizeText(
    [product.color_name, ...(product.color_variants ?? []).map((v) => v.name)].join(' ')
  );
  for (const concept of CONCEPTS) {
    if (concept.kind !== 'color') continue;
    if (concept.terms.some((t) => colorText.includes(t))) found.set(concept.id, concept);
  }

  return [...found.values()];
}

/** Construye el índice a partir de los productos reales del catálogo. */
export function buildSearchIndex(
  products: Product[],
  universities: SearchUniversity[] = [],
  careers: SearchCareer[] = []
): SearchIndex {
  const uniMap = new Map(universities.map((u) => [u.id, u]));
  const careerMap = new Map(careers.map((c) => [c.id, c]));

  const docs: SearchDoc[] = products.map((product) => {
    const careerNames = (product.career_ids ?? [])
      .map((id) => careerMap.get(id)?.name)
      .filter((n): n is string => Boolean(n));
    const uni = product.university_id ? uniMap.get(product.university_id) : undefined;
    const uniText = uni ? [uni.name, uni.short_name].filter(Boolean).join(' ') : '';
    const colors = [
      product.color_name,
      ...(product.color_variants ?? []).map((v) => v.name),
    ].filter(Boolean);

    const concepts = conceptsForProduct(product, careerMap, uniMap);
    const families = new Set(concepts.map((c) => FAMILY_BY_KIND[c.kind]));

    return {
      product,
      name: normalizeText(product.name),
      nameCompact: compactKey(product.name),
      fields: [
        field('name', product.name),
        field('code', product.internal_code ?? ''),
        field('category', product.category),
        field('career', careerNames),
        field('university', uniText),
        field('audience', product.audience ?? ''),
        field('color', colors),
        field('tags', product.tags ?? []),
        field('sizes', product.sizes ?? []),
        field('description', product.description ?? ''),
        field('material', [product.material, ...(product.materials ?? [])].filter(Boolean).join(' ')),
      ],
      concepts,
      families,
    };
  });

  return { docs, universities: uniMap, careers: careerMap };
}

/* ── Reconocimiento de conceptos en la consulta ─────────────────────── */

interface QueryConcept {
  concept: Concept;
  /** Calidad del reconocimiento: 1 exacto, <1 aproximado. */
  quality: number;
}

/** Reconoce los conceptos de la consulta (exactos y aproximados). */
function recognizeConcepts(tokens: string[]): QueryConcept[] {
  const found = new Map<string, QueryConcept>();

  const register = (concept: Concept, quality: number) => {
    const prev = found.get(concept.id);
    if (!prev || prev.quality < quality) found.set(concept.id, { concept, quality });
  };

  // 1. Exactos por término completo.
  for (const token of tokens) {
    for (const concept of conceptsForTerm(token)) register(concept, 1);
  }

  // 2. Exactos por frase de dos palabras ("terapia fisica", "azul rey").
  for (let i = 0; i < tokens.length - 1; i++) {
    const bigram = `${tokens[i]} ${tokens[i + 1]}`;
    for (const concept of conceptsForTerm(bigram)) register(concept, 1);
  }

  // 3. Aproximados: cada token contra los términos de todos los conceptos.
  for (const token of tokens) {
    if (token.length < 4) continue;
    for (const concept of CONCEPTS) {
      let best = 0;
      for (const term of conceptTerms(concept)) {
        for (const word of term.split(' ')) {
          const sim = tokenSimilarity(token, word);
          if (sim > best) best = sim;
        }
      }
      if (best >= 0.62) register(concept, best);
    }
  }

  return [...found.values()];
}

/* ── Coincidencia de un token contra un campo ────────────────────────── */

/**
 * Conceptos que corresponden a ESTE token concreto (exacto o aproximado).
 *
 * `exact` distingue dos casos:
 *  - exacto: la palabra es un término del diccionario → se expande a TODOS
 *    los sinónimos del concepto ("sicologia" → "psicologia", "psicologo"…).
 *  - aproximado: la palabra se parece a UN término → solo se usa ese término
 *    ("medcina" → "medicina", nunca "medica").
 */
interface TokenConcept {
  concept: Concept;
  quality: number;
  exact: boolean;
  /** Términos concretos que coincidieron con la palabra escrita. */
  matchedTerms: string[];
}

function conceptsForToken(token: string): TokenConcept[] {
  const out: TokenConcept[] = [];
  for (const concept of CONCEPTS) {
    let best = 0;
    let exact = false;
    const matchedTerms = new Set<string>();

    for (const term of conceptTerms(concept)) {
      if (term === token) {
        exact = true;
        best = 1;
        matchedTerms.add(term);
        continue;
      }
      for (const word of term.split(' ')) {
        if (word === token) {
          exact = true;
          best = 1;
          matchedTerms.add(term);
          continue;
        }
        if (token.length >= 4) {
          const sim = tokenSimilarity(token, word);
          if (sim >= 0.7) {
            if (sim > best) best = sim;
            matchedTerms.add(term);
          }
        }
      }
    }
    if (best >= 0.7) {
      out.push({ concept, quality: best, exact, matchedTerms: [...matchedTerms] });
    }
  }
  return out;
}

/** Coincidencia de un token "libre" (no es concepto) contra un campo. */
function matchRawToken(token: string, fieldTokens: string[], fieldText: string): number {
  if (fieldTokens.length === 0) return 0;
  if (fieldTokens.includes(token)) return 1;

  let best = 0;
  // Prefijo ("entall" → "entallada").
  if (token.length >= 3) {
    for (const ft of fieldTokens) {
      if (ft.startsWith(token)) {
        best = Math.max(best, 0.9 - Math.min(0.2, (ft.length - token.length) * 0.01));
      }
    }
  }
  // Aproximado por distancia de edición.
  for (const ft of fieldTokens) {
    const sim = tokenSimilarity(token, ft);
    if (sim > best) best = sim;
  }
  // Palabra pegada: "chaquetamedica" contiene "chaqueta" y "medica".
  if (token.length >= 8) {
    for (const ft of fieldTokens) {
      if (ft.length >= 4 && token.includes(ft)) best = Math.max(best, 0.8);
    }
    if (fieldText.replace(/\s+/g, '').includes(token)) best = Math.max(best, 0.95);
  }
  return best;
}

/**
 * Coincidencia de un token-concepto contra un campo: vale si el campo
 * contiene cualquiera de los términos equivalentes del concepto.
 */
function matchConceptInField(
  token: string,
  concept: Concept,
  quality: number,
  exact: boolean,
  matchedTerms: string[],
  fieldTokens: string[],
  fieldText: string
): number {
  if (fieldTokens.length === 0) return 0;
  let best = 0;
  const compactField = fieldText.replace(/\s+/g, '');

  // Si la palabra se reconoció de forma aproximada, solo valen los términos
  // que realmente se parecían a ella; no todo el concepto.
  const terms = exact ? conceptTerms(concept) : matchedTerms;

  for (const term of terms) {
    if (term.includes(' ')) {
      if (fieldText.includes(term) || compactField.includes(term.replace(/\s+/g, ''))) {
        best = Math.max(best, 0.95 * quality);
      }
      continue;
    }
    if (fieldTokens.includes(term)) {
      best = Math.max(best, 0.9 * quality);
      continue;
    }
    // Singular/plural y variantes muy cercanas: "chaqueta" ↔ "chaquetas".
    // No se acepta un prefijo corto cualquiera: "medica" NO es "medicina".
    for (const ft of fieldTokens) {
      if (ft.length < 4 || term.length < 4) continue;
      const plural =
        ft === `${term}s` ||
        ft === `${term}es` ||
        term === `${ft}s` ||
        term === `${ft}es`;
      if (plural) {
        best = Math.max(best, 0.85 * quality);
        continue;
      }
      const sim = tokenSimilarity(term, ft);
      if (sim >= 0.9) best = Math.max(best, sim * 0.85 * quality);
    }
  }
  // La propia palabra escrita por el usuario, si el campo la contiene.
  if (fieldTokens.includes(token)) best = Math.max(best, 0.9);
  return best;
}

/* ── Búsqueda ────────────────────────────────────────────────────────── */

export interface SearchOptions {
  /** Número máximo de resultados (0 = todos). */
  limit?: number;
}

export function searchProducts(
  index: SearchIndex,
  rawQuery: string,
  options: SearchOptions = {}
): SearchResult {
  const normalized = normalizeText(rawQuery);
  if (!normalized) {
    return { hits: [], concepts: [], corrected: null, unmatched: [] };
  }

  const allTokens = tokenize(rawQuery);
  const contentTokens = allTokens.filter((t) => !isStopword(t));
  const tokens = contentTokens.length > 0 ? contentTokens : allTokens;

  const queryConcepts = recognizeConcepts(tokens);
  const concepts = queryConcepts.map((q) => q.concept);
  const compactQuery = compactKey(rawQuery);

  /* Cada token se resuelve una sola vez: o es un concepto del diccionario
     (y entonces manda el concepto) o es texto libre que se compara difuso. */
  const tokenPlans = tokens.map((token) => ({
    token,
    concepts: conceptsForToken(token),
  }));

  const hits: SearchHit[] = [];
  const unmatchedTokens = new Set<string>();

  for (const doc of index.docs) {
    let total = 0;
    let matched = 0;
    const matchedFields = new Set<FieldKey>();

    for (const plan of tokenPlans) {
      const { token, concepts: tokenConcepts } = plan;
      let best = 0;
      let bestField: FieldKey | null = null;

      if (tokenConcepts.length > 0) {
        // 1. El producto pertenece a alguno de los conceptos de la palabra.
        //    Solo con reconocimiento exacto: "medcina" (aproximado a Medicina)
        //    no debe traer "Chaqueta Médica" por parecerse a "médica".
        for (const { concept, quality, exact } of tokenConcepts) {
          if (exact && doc.concepts.some((c) => c.id === concept.id)) {
            const score = 7 * quality;
            if (score > best) {
              best = score;
              bestField = FIELD_FOR_KIND[concept.kind];
            }
          } else if (exact && concept.generic && doc.families.has('prenda')) {
            // "uniforme", "scrubs", "ropa médica": cualquier prenda vale.
            const score = 4.5 * quality;
            if (score > best) {
              best = score;
              bestField = 'category';
            }
          }
        }
        // 2. El campo contiene literalmente algún término del concepto.
        for (const { concept, quality, exact, matchedTerms } of tokenConcepts) {
          for (const f of doc.fields) {
            const q = matchConceptInField(
              token,
              concept,
              quality,
              exact,
              matchedTerms,
              f.tokens,
              f.text
            );
            if (q <= 0) continue;
            const score = q * f.weight;
            if (score > best) {
              best = score;
              bestField = f.key;
            }
          }
        }
      } else {
        for (const f of doc.fields) {
          const q = matchRawToken(token, f.tokens, f.text);
          if (q <= 0) continue;
          const score = q * f.weight;
          if (score > best) {
            best = score;
            bestField = f.key;
          }
        }
      }

      if (best > 0) {
        matched++;
        total += best;
        if (bestField) matchedFields.add(bestField);
      } else {
        unmatchedTokens.add(token);
      }
    }

    if (matched === 0) continue;

    const coverage = matched / tokens.length;
    // Con muchas palabras, exigimos al menos la mitad; con una o dos, todas.
    const minCoverage = tokens.length >= 3 ? 0.5 : 1;
    if (coverage < minCoverage) continue;

    // Penaliza lo que no cubre la consulta completa.
    if (coverage < 1) total *= coverage * coverage;

    // Bonificaciones de frase y nombre exacto.
    if (compactQuery.length >= 4 && doc.nameCompact.includes(compactQuery)) {
      total += 25;
      matchedFields.add('name');
    }
    if (doc.name === normalized) total += 40;
    else if (doc.name.startsWith(normalized)) total += 12;

    // Desempate estable: destacados primero, luego orden manual.
    const featuredBonus = doc.product.is_featured ? 0.5 : 0;

    /* Fase 43 — La popularidad es criterio SECUNDARIO: solo desempata, no
       altera la relevancia. Se acota a un valor pequeño (máx. ~0.9) para que
       un producto muy consultado no adelante a uno que coincide mejor. */
    const popularityBonus = Math.min(Math.max(doc.product.popularity ?? 0, 0), 30) * 0.03;

    hits.push({
      product: doc.product,
      score: total + featuredBonus + popularityBonus,
      matchedFields: [...matchedFields],
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const pa = a.product.popularity ?? 0;
    const pb = b.product.popularity ?? 0;
    if (Math.abs(pb - pa) > 1e-9) return pb - pa;
    const fa = a.product.is_featured ? 1 : 0;
    const fb = b.product.is_featured ? 1 : 0;
    if (fb !== fa) return fb - fa;
    const oa = a.product.order_index ?? 0;
    const ob = b.product.order_index ?? 0;
    if (oa !== ob) return oa - ob;
    return a.product.name.localeCompare(b.product.name, 'es');
  });

  const limited = options.limit && options.limit > 0 ? hits.slice(0, options.limit) : hits;

  return {
    hits: limited,
    concepts,
    corrected: buildCorrection(tokens, queryConcepts, concepts),
    unmatched: [...unmatchedTokens],
  };
}

/**
 * "¿Quisiste decir…?" solo cuando la consulta tiene una palabra que no es un
 * concepto exacto pero se parece mucho a uno. Nunca corrige palabras ambiguas
 * ni esconde resultados: es un aviso, no un reemplazo.
 */
function buildCorrection(
  tokens: string[],
  queryConcepts: QueryConcept[],
  concepts: Concept[]
): string | null {
  const exact = new Set<string>();
  for (const c of concepts) for (const t of conceptTerms(c)) exact.add(t);

  let changed = false;
  const correctedTokens = tokens.map((token) => {
    if (exact.has(token)) return token;
    let best: { label: string; quality: number } | null = null;
    for (const { concept, quality } of queryConcepts) {
      if (quality >= 0.7 && quality < 1) {
        const label = concept.label.toLowerCase();
        if (!best || quality > best.quality) best = { label, quality };
      }
    }
    if (best) {
      changed = true;
      return best.label;
    }
    return token;
  });

  if (!changed) return null;
  const corrected = correctedTokens.join(' ');
  return corrected;
}

/* ── Sugerencias para el autocompletado ──────────────────────────────── */

export interface Suggestion {
  label: string;
  /** Texto que se coloca en el buscador al elegirla. */
  query: string;
  kind: ConceptKind | 'producto';
  /**
   * Clave estable para React. Dos productos distintos pueden compartir nombre
   * (p. ej. la misma chaqueta en Mujer y en Hombre), así que la etiqueta sola
   * no sirve como key: se usa el id del producto cuando existe.
   */
  key?: string;
}

/**
 * Sugerencias mientras se escribe: conceptos (carrera, prenda, universidad…)
 * y nombres reales de productos. Ordenadas por relevancia.
 */
export function getSuggestions(
  index: SearchIndex,
  rawQuery: string,
  limit = 6
): Suggestion[] {
  const normalized = normalizeText(rawQuery);
  if (!normalized) return [];
  const tokens = tokenize(rawQuery);
  const last = tokens[tokens.length - 1] ?? normalized;

  const out = new Map<string, Suggestion>();

  // 1. Conceptos por prefijo del texto completo y de la última palabra.
  for (const concept of [...conceptsByPrefix(normalized), ...conceptsByPrefix(last)]) {
    if (out.has(concept.id)) continue;
    out.set(concept.id, {
      label: concept.label,
      query: concept.label,
      kind: concept.kind,
    });
  }

  // 2. Conceptos aproximados ("enfeer" → Enfermería).
  if (last.length >= 4) {
    for (const concept of CONCEPTS) {
      let best = 0;
      for (const term of conceptTerms(concept)) {
        for (const word of term.split(' ')) {
          const sim = tokenSimilarity(last, word);
          if (sim > best) best = sim;
        }
      }
      if (best >= 0.7 && !out.has(concept.id)) {
        out.set(concept.id, {
          label: concept.label,
          query: concept.label,
          kind: concept.kind,
        });
      }
    }
  }

  // 3. Productos reales cuyo nombre empieza o contiene lo escrito.
  for (const doc of index.docs) {
    if (doc.name.startsWith(normalized) || doc.name.includes(normalized)) {
      const key = `producto:${doc.product.id}`;
      if (!out.has(key)) {
        out.set(key, {
          label: doc.product.name,
          query: doc.product.name,
          kind: 'producto',
          key,
        });
      }
    }
  }

  return [...out.values()].slice(0, limit);
}

/** Re-exporta utilidades para pruebas y componentes. */
export { normalizeText, tokenize, compactKey };
