/**
 * Tests Fase 7 — Filtros de género, normalización de parámetros URL y enlaces compartibles.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('gender filter utils', async () => {
  const { GENDER_FILTERS, sanitizeGenderFilter, buildCatalogHref } = await import(
    '../src/utils/catalogConstants.ts'
  );

  test('expone las cuatro opciones esperadas en orden', () => {
    assert.deepEqual([...GENDER_FILTERS], ['Todos', 'Varón', 'Mujer', 'Unisex']);
  });

  test('normaliza variantes sin tilde, mayusculas y alias', () => {
    assert.equal(sanitizeGenderFilter('Varón'), 'Varón');
    assert.equal(sanitizeGenderFilter('varon'), 'Varón');
    assert.equal(sanitizeGenderFilter('HOMBRE'), 'Varón');
    assert.equal(sanitizeGenderFilter(' mujer '), 'Mujer');
    assert.equal(sanitizeGenderFilter('Dama'), 'Mujer');
    assert.equal(sanitizeGenderFilter('unisex'), 'Unisex');
  });

  test('devuelve Todos ante valores vacios o desconocidos', () => {
    assert.equal(sanitizeGenderFilter(undefined), 'Todos');
    assert.equal(sanitizeGenderFilter(null), 'Todos');
    assert.equal(sanitizeGenderFilter(''), 'Todos');
    assert.equal(sanitizeGenderFilter('otro'), 'Todos');
  });

  test('buildCatalogHref construye URLs limpias combinando categoria y genero', () => {
    assert.equal(buildCatalogHref('Todos', 'Todos'), '/');
    assert.equal(buildCatalogHref('Chaquetas', 'Todos'), '/?category=Chaquetas');
    assert.equal(buildCatalogHref('Todos', 'Mujer'), '/?gender=Mujer');
    assert.equal(
      buildCatalogHref('Chaquetas', 'Varón'),
      '/?category=Chaquetas&gender=Var%C3%B3n'
    );
  });
});
