/**
 * Fase 52 — Ordenamiento inteligente del catálogo.
 *
 * La puntuación por producto se calcula en Supabase (vista `product_ranking`,
 * migración 019) a partir de los eventos reales que ya registra la tienda
 * (`view`, `modal_open`, `add_to_list`, `inquiry`, `inquiry_list`):
 *
 *   35 % tasa de apertura del modal sobre impresiones
 *   35 % tasa de incorporación a la lista de consulta sobre impresiones
 *   15 % novedad del producto
 *   15 % disponibilidad de tallas
 *
 * Aquí, en el cliente/servidor, se aplica lo que depende del conjunto filtrado
 * que está viendo el visitante:
 *
 *   · Popularidad relativa dentro de cada categoría (un producto popular de una
 *     categoría no desplaza a los de otra).
 *   · Diversidad: se evita concentrar el mismo modelo, color o categoría en las
 *     primeras posiciones.
 *   · Exploración: ~22 % de las posiciones iniciales se reservan a productos con
 *     pocos datos (poca confianza), elegidos por su prioridad de exploración y
 *     una rotación diaria estable, nunca al azar.
 *   · Rotación: el orden cambia como mucho una vez al día (hora de Lima), así
 *     que no baila durante la navegación de un mismo visitante.
 *
 * Todo es determinista: mismos datos + mismo día → mismo orden.
 */

import type { Product } from '@/types/product';

/** Pesos de la puntuación. Cambiarlos aquí cambia el orden en toda la tienda. */
export const RANKING_WEIGHTS = {
  /** Peso de la puntuación absoluta del producto (tasas + novedad + tallas). */
  score: 0.75,
  /** Peso de la popularidad relativa dentro de su categoría. */
  category: 0.25,
} as const;

/** Fracción de las posiciones iniciales reservada a exploración. */
export const EXPLORATION_SHARE = 0.25;

/** Confianza por debajo de la cual un producto se considera «con pocos datos». */
export const LOW_CONFIDENCE_THRESHOLD = 0.5;

/** Horas por franja de rotación: el orden se renueva cada 4 h (hora de Lima). */
export const ROTATION_BUCKET_HOURS = 4;

/**
 * Clave de rotación por franja horaria. Estable durante toda la navegación de
 * una visita (el servidor y el cliente calculan lo mismo) y cambia entre
 * franjas, para que distintas visitas vean distintas primeras posiciones.
 */
export function rotationBucket(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = Number(get('hour'));
  const bucket = Math.floor(hour / ROTATION_BUCKET_HOURS);
  return `${get('year')}-${get('month')}-${get('day')}-${bucket}`;
}

/** Hash estable de texto → número 0..1 (mismo producto + franja → mismo valor). */
function seedHash(seed: string, productId: string): number {
  let h = 2166136261;
  const input = `${seed}:${productId}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Penalizaciones de diversidad (se restan al score efectivo). */
export const DIVERSITY_PENALTY = {
  /** Mismo modelo (nombre sin universidad) ya mostrado. */
  family: 0.18,
  /** Mismo color ya mostrado. */
  color: 0.1,
  /** Misma categoría ya mostrada. */
  category: 0.12,
} as const;

export interface ProductRankingRow {
  product_id: string;
  category?: string | null;
  open_rate?: number | string | null;
  add_rate?: number | string | null;
  novelty?: number | string | null;
  size_score?: number | string | null;
  score?: number | string | null;
  category_score?: number | string | null;
  confidence?: number | string | null;
  rotation_key?: number | string | null;
  exploration_priority?: number | string | null;
}

export interface RankingMetrics {
  score: number;
  categoryScore: number;
  openRate: number;
  addRate: number;
  novelty: number;
  sizeScore: number;
  confidence: number;
  rotationKey: number;
  explorationPriority: number;
}

const EMPTY_METRICS: RankingMetrics = {
  score: 0,
  categoryScore: 0,
  openRate: 0,
  addRate: 0,
  novelty: 0,
  sizeScore: 0,
  confidence: 0,
  rotationKey: 0,
  explorationPriority: 0,
};

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Convierte las filas de `product_ranking` en un mapa id → métricas. */
export function buildRankingMap(rows: ProductRankingRow[] | null | undefined): Map<string, RankingMetrics> {
  const map = new Map<string, RankingMetrics>();
  for (const row of rows ?? []) {
    if (!row?.product_id) continue;
    map.set(row.product_id, {
      score: num(row.score),
      categoryScore: num(row.category_score),
      openRate: num(row.open_rate),
      addRate: num(row.add_rate),
      novelty: num(row.novelty),
      sizeScore: num(row.size_score),
      confidence: num(row.confidence),
      rotationKey: num(row.rotation_key),
      explorationPriority: num(row.exploration_priority),
    });
  }
  return map;
}

/** Métricas de un producto (ceros si aún no tiene datos). */
export function metricsFor(
  map: Map<string, RankingMetrics> | undefined,
  productId: string
): RankingMetrics {
  return map?.get(productId) ?? EMPTY_METRICS;
}

/** Puntuación efectiva: absoluta + relativa de categoría. */
export function effectiveScore(metrics: RankingMetrics): number {
  return (
    RANKING_WEIGHTS.score * metrics.score +
    RANKING_WEIGHTS.category * metrics.categoryScore
  );
}

/** Clave de modelo: nombre normalizado sin el nombre de la universidad. */
export function familyKey(product: Product): string {
  const base = (product.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  // Se quitan los tokens de universidad/instituto que suelen ir al final.
  return base
    .replace(/\b(utp|ucv|uss|usat|ms|unprg|unfv|pucp|upc|unmsm|unac|unsa|unp)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Clave de color: nombre del color normalizado (o el hex si no hay nombre). */
export function colorKey(product: Product): string {
  const name = (product.color_name || '').trim().toLowerCase();
  if (name && name !== 'color único' && name !== 'color unico') return name;
  const hex = (product.color_hex_codes || [])[0];
  return hex ? String(hex).toLowerCase() : 'unico';
}

function compareTieBreak(a: Product, b: Product): number {
  const fa = a.is_featured ? 1 : 0;
  const fb = b.is_featured ? 1 : 0;
  if (fb !== fa) return fb - fa;
  const oa = a.order_index ?? 0;
  const ob = b.order_index ?? 0;
  if (oa !== ob) return oa - ob;
  return (b.created_at ?? '').localeCompare(a.created_at ?? '');
}

/**
 * Ordena los productos del catálogo con el ranking inteligente.
 *
 * @param products  Productos ya filtrados por el visitante (categoría,
 *                  universidad, género, tallas…). El algoritmo nunca los mezcla
 *                  fuera de ese conjunto: respeta siempre los filtros.
 * @param ranking   Mapa id → métricas (vista `product_ranking`).
 * @param options   `pageSize` para saber cuántas posiciones iniciales reservar
 *                  a exploración; `seed` para pruebas (por defecto, día Lima).
 */
export function rankProducts(
  products: Product[],
  ranking: Map<string, RankingMetrics> | undefined,
  options: { pageSize?: number; seed?: string } = {}
): Product[] {
  if (products.length <= 1) return [...products];

  /* Sin datos de ranking (migración 019 pendiente o catálogo recién creado) no
     hay nada que puntuar: se conserva el orden estable de siempre. */
  if (!ranking || ranking.size === 0) {
    return [...products].sort(compareTieBreak);
  }

  const pageSize = Math.max(1, options.pageSize ?? 16);
  const seed = options.seed ?? rotationBucket();
  const metrics = (p: Product) => metricsFor(ranking, p.id);

  /* 1. Orden base por puntuación efectiva. */
  const ordered = [...products].sort((a, b) => {
    const diff = effectiveScore(metrics(b)) - effectiveScore(metrics(a));
    if (Math.abs(diff) > 1e-9) return diff;
    return compareTieBreak(a, b);
  });

  /* 2. Pasada de diversidad: se elige de forma voraz penalizando repetir
     modelo, color o categoría en lo ya colocado. */
  const remaining = [...ordered];
  const diverse: Product[] = [];
  const seenFamilies = new Map<string, number>();
  const seenColors = new Map<string, number>();
  const seenCategories = new Map<string, number>();

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestValue = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const m = metrics(candidate);
      let value = effectiveScore(m);

      const family = familyKey(candidate);
      const color = colorKey(candidate);
      const category = (candidate.category || '').toLowerCase();

      if ((seenFamilies.get(family) ?? 0) > 0) value -= DIVERSITY_PENALTY.family;
      if ((seenColors.get(color) ?? 0) > 0) value -= DIVERSITY_PENALTY.color;
      if ((seenCategories.get(category) ?? 0) > 0) value -= DIVERSITY_PENALTY.category;

      /* La rotación de la franja desempata de forma estable dentro de esa
         franja: mismos datos + misma franja → mismo orden. */
      value += (0.6 * m.rotationKey + 0.4 * seedHash(seed, candidate.id)) * 0.04;

      if (value > bestValue + 1e-12) {
        bestValue = value;
        bestIndex = i;
      }
    }

    const chosen = remaining.splice(bestIndex, 1)[0];
    diverse.push(chosen);
    const family = familyKey(chosen);
    const color = colorKey(chosen);
    const category = (chosen.category || '').toLowerCase();
    seenFamilies.set(family, (seenFamilies.get(family) ?? 0) + 1);
    seenColors.set(color, (seenColors.get(color) ?? 0) + 1);
    seenCategories.set(category, (seenCategories.get(category) ?? 0) + 1);
  }

  /* 3. Exploración: se reservan algunas posiciones iniciales para productos con
     pocos datos. Se eligen por prioridad de exploración (más alta primero) y
     rotación diaria; nunca al azar. */
  const slots = Math.min(
    Math.floor(pageSize * EXPLORATION_SHARE),
    Math.max(0, Math.floor(pageSize / 4)),
    diverse.length - 1
  );

  if (slots <= 0) return diverse;

  const topCount = Math.min(pageSize, diverse.length);

  const explorationCandidates = diverse
    .filter((p) => {
      const m = metrics(p);
      return m.confidence < LOW_CONFIDENCE_THRESHOLD;
    })
    .sort((a, b) => {
      const ma = metrics(a);
      const mb = metrics(b);
      /* La prioridad de exploración manda (0.7) y la franja horaria añade
         variedad (0.3): dentro de la misma franja el orden es estable, y entre
         franjas cambian los productos reservados sin volverse aleatorio. */
      const ka = 0.7 * ma.explorationPriority + 0.3 * seedHash(seed, a.id);
      const kb = 0.7 * mb.explorationPriority + 0.3 * seedHash(seed, b.id);
      const diff = kb - ka;
      if (Math.abs(diff) > 1e-9) return diff;
      return compareTieBreak(a, b);
    })
    .slice(0, slots);

  if (explorationCandidates.length === 0) return diverse;

  /* Posiciones reservadas repartidas en la primera página, sin tocar la nº 1.
     Cada producto explorado entra en una posición concreta y se eleva por
     encima de los siguientes, de modo que siempre aparece en la página. */
  const reserved = new Set<number>();
  for (let i = 0; i < explorationCandidates.length; i++) {
    const position = Math.min(
      topCount - 1,
      Math.round(((i + 1) * topCount) / (explorationCandidates.length + 1))
    );
    if (position > 0 && reserved.size < slots) reserved.add(position);
  }

  const exploreIds = new Set(explorationCandidates.map((p) => p.id));
  const rest = diverse.filter((p) => !exploreIds.has(p.id));
  const result: Product[] = [];
  let restIndex = 0;
  let exploreIndex = 0;

  for (let i = 0; i < diverse.length; i++) {
    if (reserved.has(i) && exploreIndex < explorationCandidates.length) {
      result.push(explorationCandidates[exploreIndex++]);
    } else if (restIndex < rest.length) {
      result.push(rest[restIndex++]);
    } else if (exploreIndex < explorationCandidates.length) {
      result.push(explorationCandidates[exploreIndex++]);
    }
  }

  return result;
}

/** Añade las métricas del ranking a cada producto (para el panel y el orden). */
export function attachRanking(
  products: Product[],
  ranking: Map<string, RankingMetrics> | undefined
): Product[] {
  return products.map((p) => {
    const m = metricsFor(ranking, p.id);
    return {
      ...p,
      popularity: effectiveScore(m),
      ranking: m,
    };
  });
}
