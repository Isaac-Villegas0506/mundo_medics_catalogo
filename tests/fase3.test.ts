/**
 * Tests Fase 3 — Sistema visual, utilidades compartidas de favoritos y contraste/tokens.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('favorites utils', async () => {
  const { parseFavoritesList } = await import('../src/utils/favorites.ts');

  test('parsea array valido de IDs', () => {
    assert.deepEqual(parseFavoritesList('["id-1","id-2"]'), ['id-1', 'id-2']);
  });

  test('descarta elementos no string y cadenas vacias', () => {
    assert.deepEqual(parseFavoritesList('["id-1", 123, null, "", "id-2"]'), ['id-1', 'id-2']);
  });

  test('devuelve vacio ante JSON corrupto o tipo objeto', () => {
    assert.deepEqual(parseFavoritesList('{mal'), []);
    assert.deepEqual(parseFavoritesList('{"id":"1"}'), []);
    assert.deepEqual(parseFavoritesList(null), []);
  });
});
