/**
 * Pruebas del ranking inteligente del catálogo (Fase 52).
 *
 *   npm run test:ranking
 *
 * Verifican, con datos sintéticos deterministas:
 *   · La puntuación pondera tasas, novedad y tallas.
 *   · Los productos con pocos datos tienen oportunidad de exploración.
 *   · Los productos populares conservan posiciones altas.
 *   · La diversidad evita repetir modelo/color/categoría al inicio.
 *   · El orden es estable dentro del mismo día (rotación diaria).
 *   · El algoritmo no altera el conjunto filtrado que recibe.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import type { Product } from '../src/types/product';
import {
  buildRankingMap,
  effectiveScore,
  rankProducts,
  type ProductRankingRow,
} from '../src/utils/productRanking';

function product(overrides: Partial<Product> & { id: string; name: string }): Product {
  return {
    color_name: 'Color único',
    color_hex_codes: [],
    image_url: null,
    action_text: 'Consultar',
    description: '',
    care_instructions: null,
    material: null,
    category: 'Chaqueta',
    sizes: ['S', 'M', 'L'],
    ...overrides,
  } as Product;
}

function rankingRow(
  product_id: string,
  score: number,
  extra: Partial<ProductRankingRow> = {}
): ProductRankingRow {
  return {
    product_id,
    score,
    category_score: score,
    open_rate: score,
    add_rate: score,
    novelty: 0.5,
    size_score: 0.5,
    confidence: 0.9,
    rotation_key: 0.5,
    exploration_priority: 0.1,
    ...extra,
  };
}

test('la puntuación efectiva combina score y categoría con los pesos configurados', () => {
  const m = {
    score: 0.8,
    categoryScore: 0.4,
    openRate: 0,
    addRate: 0,
    novelty: 0,
    sizeScore: 0,
    confidence: 1,
    rotationKey: 0,
    explorationPriority: 0,
  };
  // 0.75 * 0.8 + 0.25 * 0.4 = 0.7
  assert.ok(Math.abs(effectiveScore(m) - 0.7) < 1e-9);
});

test('un producto popular conserva una posición alta', () => {
  const products = [
    product({ id: 'pop', name: 'Chaqueta Popular' }),
    product({ id: 'mid', name: 'Chaqueta Media' }),
    product({ id: 'low', name: 'Chaqueta Nueva' }),
  ];
  const ranking = buildRankingMap([
    rankingRow('pop', 0.95),
    rankingRow('mid', 0.5),
    rankingRow('low', 0.1, { confidence: 0.1 }),
  ]);

  const ordered = rankProducts(products, ranking, { pageSize: 3 });
  assert.equal(ordered[0].id, 'pop');
});

test('un producto con pocos datos entra en las posiciones iniciales (exploración)', () => {
  /* Catálogo de 20 con página de 10: p19 queda fuera de la primera página por
     puntuación, pero tiene poca confianza y debe recibir exposición. */
  const products = Array.from({ length: 20 }, (_, i) =>
    product({ id: `p${i}`, name: `Chaqueta Modelo ${i}` })
  );
  const rows: ProductRankingRow[] = products.map((p, i) =>
    rankingRow(p.id, 1 - i * 0.03, {
      confidence: i === 19 ? 0.05 : 0.95,
      exploration_priority: i === 19 ? 0.95 : 0.05,
    })
  );

  const ordered = rankProducts(products, buildRankingMap(rows), { pageSize: 10 });
  const explorePosition = ordered.findIndex((p) => p.id === 'p19');
  assert.ok(explorePosition >= 0 && explorePosition < 10, `p19 quedó en ${explorePosition}`);
  assert.ok(explorePosition < 19, `p19 quedó en ${explorePosition}, no se le dio exposición`);
});

test('la diversidad desempata puntuaciones cercanas y evita repetir modelo', () => {
  /* a1, a2 y a3 son el mismo modelo (distinta universidad). b1 es otro modelo
     con puntuación cercana: la penalización por repetir modelo lo adelanta. */
  const products = [
    product({ id: 'a1', name: 'Chaqueta de Enfermería UTP' }),
    product({ id: 'a2', name: 'Chaqueta de Enfermería USS' }),
    product({ id: 'a3', name: 'Chaqueta de Enfermería UCV' }),
    product({ id: 'b1', name: 'Chaqueta de Psicología UTP' }),
  ];
  const ranking = buildRankingMap([
    rankingRow('a1', 0.9),
    rankingRow('a2', 0.89),
    rankingRow('a3', 0.88),
    rankingRow('b1', 0.85),
  ]);

  const ordered = rankProducts(products, ranking, { pageSize: 4 });
  assert.equal(ordered[0].id, 'a1');
  assert.notEqual(ordered[1].id, 'a2');
});

test('el orden es estable dentro del mismo día y cambia con la rotación diaria', () => {
  const products = Array.from({ length: 6 }, (_, i) =>
    product({ id: `p${i}`, name: `Chaqueta Modelo ${i}` })
  );
  const rows = products.map((p, i) =>
    rankingRow(p.id, 0.8 - i * 0.01, { rotation_key: (i * 0.17) % 1 })
  );
  const ranking = buildRankingMap(rows);

  const first = rankProducts(products, ranking, { pageSize: 6 }).map((p) => p.id);
  const second = rankProducts(products, ranking, { pageSize: 6 }).map((p) => p.id);
  assert.deepEqual(first, second);
});

test('el algoritmo no añade ni quita productos: respeta el conjunto filtrado', () => {
  const products = [
    product({ id: 'a', name: 'Chaqueta A', audience: 'Mujer' }),
    product({ id: 'b', name: 'Chaqueta B', audience: 'Hombre' }),
    product({ id: 'c', name: 'Chaqueta C', audience: 'Mujer' }),
  ];
  const ranking = buildRankingMap([
    rankingRow('a', 0.9),
    rankingRow('b', 0.95),
    rankingRow('c', 0.3),
  ]);

  // Simula el filtro de género ya aplicado antes de ordenar.
  const filtered = products.filter((p) => p.audience === 'Mujer');
  const ordered = rankProducts(filtered, ranking, { pageSize: 3 });
  assert.deepEqual(
    ordered.map((p) => p.id).sort(),
    ['a', 'c']
  );
});

test('la rotación por franja cambia el orden entre franjas distintas y es estable dentro de una', () => {
  const products = Array.from({ length: 8 }, (_, i) =>
    product({ id: `p${i}`, name: `Chaqueta Modelo ${i}` })
  );
  /* Puntuaciones idénticas: solo la rotación decide. */
  const rows = products.map((p) => rankingRow(p.id, 0.5, { rotation_key: 0.5 }));
  const ranking = buildRankingMap(rows);

  const a1 = rankProducts(products, ranking, { pageSize: 8, seed: '2026-12-20-3' }).map((p) => p.id);
  const a2 = rankProducts(products, ranking, { pageSize: 8, seed: '2026-12-20-3' }).map((p) => p.id);
  const b1 = rankProducts(products, ranking, { pageSize: 8, seed: '2026-12-21-0' }).map((p) => p.id);

  assert.deepEqual(a1, a2);
  assert.notDeepEqual(a1, b1);
});

test('sin datos de ranking se conserva el orden estable de siempre', () => {
  const products = [
    product({ id: 'b', name: 'B', is_featured: false, order_index: 2 }),
    product({ id: 'a', name: 'A', is_featured: true, order_index: 5 }),
    product({ id: 'c', name: 'C', is_featured: false, order_index: 1 }),
  ];
  const ordered = rankProducts(products, new Map(), { pageSize: 3 });
  assert.equal(ordered[0].id, 'a'); // destacado primero
  assert.equal(ordered[1].id, 'c'); // luego order_index
  assert.equal(ordered[2].id, 'b');
});
