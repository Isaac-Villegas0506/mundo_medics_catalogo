/**
 * Pruebas del buscador de Mundo Medic's.
 *
 * Se ejecutan contra el catálogo REAL (fixture capturado de Supabase en
 * tests/fixtures/catalog.json) con node:test + tsx:
 *
 *   npm run test:search
 *
 * Cada prueba comprueba que la consulta encuentra el producto o categoría
 * correspondiente cuando existe en el catálogo, y que no devuelve ruido.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  buildSearchIndex,
  getSuggestions,
  searchProducts,
  type SearchIndex,
} from '../src/utils/search/engine';
import { normalizeText } from '../src/utils/search/normalize';
import type { Product } from '../src/types/product';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(join(here, 'fixtures/catalog.json'), 'utf-8').replace(/^\uFEFF/, '')
) as {
  products: Product[];
  universities: { id: string; name: string; short_name: string | null }[];
  careers: { id: string; name: string }[];
};

const index: SearchIndex = buildSearchIndex(
  fixture.products,
  fixture.universities,
  fixture.careers
);

/** Nombres de los resultados para una consulta. */
function names(query: string, limit = 50): string[] {
  return searchProducts(index, query, { limit }).hits.map((h) => h.product.name);
}

/** ¿Algún resultado contiene el texto (sin tildes) en su nombre? */
function finds(query: string, needle: string): boolean {
  const target = normalizeText(needle);
  return names(query).some((name) => normalizeText(name).includes(target));
}

function hasCareer(query: string, careerName: string): boolean {
  const career = fixture.careers.find(
    (c) => normalizeText(c.name) === normalizeText(careerName)
  );
  if (!career) return false;
  return searchProducts(index, query).hits.some((h) =>
    (h.product.career_ids ?? []).includes(career.id)
  );
}

test('normalización: tildes, mayúsculas, signos y espacios', () => {
  assert.equal(normalizeText('CHAQUETA DE PSICOLOGÍA'), 'chaqueta de psicologia');
  assert.equal(normalizeText('chaqueta de psicologia'), 'chaqueta de psicologia');
  assert.equal(normalizeText('Chaqueta Psicologia'), 'chaqueta psicologia');
  assert.equal(normalizeText('  chaqueta   médica  '), 'chaqueta medica');
  assert.equal(normalizeText('¿Chaqueta?'), 'chaqueta');
  // La ñ se conserva: "año" no debe volverse "ano".
  assert.equal(normalizeText('Año'), 'año');
});

test('errores ortográficos: sicologia → Psicología', () => {
  assert.ok(finds('sicologia', 'Psicología'));
  assert.ok(hasCareer('sicologia', 'Psicología'));
});

test('errores ortográficos: psicolojia → Psicología', () => {
  assert.ok(finds('psicolojia', 'Psicología'));
});

test('errores ortográficos: enfeermeria → Enfermería', () => {
  assert.ok(finds('enfeermeria', 'Enfermería'));
  assert.ok(hasCareer('enfeermeria', 'Enfermería'));
});

test('enfermeria sin tilde → Enfermería', () => {
  assert.ok(finds('enfermeria', 'Enfermería'));
});

test('errores ortográficos: medcina → Medicina (carrera sin productos aún)', () => {
  // El catálogo real no tiene productos de Medicina: el motor no debe inventar
  // resultados, pero sí reconocer el concepto.
  const result = searchProducts(index, 'medcina');
  assert.ok(result.concepts.some((c) => c.label === 'Medicina'));
  assert.equal(result.hits.length, 0);
});

test('errores ortográficos: obstetriciaa → Obstetricia', () => {
  assert.ok(finds('obstetriciaa', 'Obstetricia'));
});

test('errores ortográficos: farmasia → Farmacia y Bioquímica', () => {
  assert.ok(finds('farmasia', 'Farmacia'));
  assert.ok(hasCareer('farmasia', 'Farmacia y Bioquímica'));
});

test('nutricion → Nutrición', () => {
  assert.ok(finds('nutricion', 'Nutrición'));
});

test('terapi fisica → Terapia Física', () => {
  assert.ok(finds('terapi fisica', 'Terapia Física'));
  assert.ok(hasCareer('terapi fisica', 'Terapia Física'));
});

test('chaqueta medica → Chaqueta médica', () => {
  assert.ok(finds('chaqueta medica', 'Chaqueta'));
  assert.ok(names('chaqueta medica').length > 0);
});

test('scrubs → uniformes médicos (cualquier prenda del catálogo)', () => {
  const result = names('scrubs');
  assert.ok(result.length > 0, 'scrubs debe encontrar prendas');
  // Todas las prendas del catálogo actual son chaquetas clínicas.
  assert.ok(result.every((n) => /chaqueta/i.test(n)));
});

test('chaqueta utp → prendas de UTP', () => {
  const utp = fixture.universities.find((u) => u.short_name === 'UTP');
  assert.ok(utp, 'UTP debe existir en universidades');
  const hits = searchProducts(index, 'chaqueta utp').hits;
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.product.university_id === utp.id));
});

test('ropa universitaria → uniformes universitarios', () => {
  const result = names('ropa universitaria');
  assert.ok(result.length > 0);
});

test('búsqueda con varias palabras: chaqueta negra mujer psicologia UTP', () => {
  // No hay productos negros de Psicología UTP: no debe devolver ruido.
  const hits = searchProducts(index, 'chaqueta negra mujer psicologia UTP').hits;
  for (const hit of hits) {
    assert.ok(
      normalizeText(hit.product.name).includes('psicologia') ||
        normalizeText(hit.product.name).includes('chaqueta')
    );
  }
});

test('búsqueda vacía devuelve cero resultados', () => {
  assert.equal(searchProducts(index, '').hits.length, 0);
  assert.equal(searchProducts(index, '   ').hits.length, 0);
});

test('búsqueda sin coincidencias no devuelve productos', () => {
  const result = searchProducts(index, 'xyzzyqwerty');
  assert.equal(result.hits.length, 0);
});

test('sinónimos: casaca → chaqueta', () => {
  assert.ok(finds('casaca', 'Chaqueta'));
});

test('sinónimos: batas/mandiles no inventan productos', () => {
  // No hay batas en el catálogo: no debe devolver chaquetas por error.
  const result = searchProducts(index, 'bata');
  assert.equal(result.hits.length, 0);
});

test('universidades no se confunden: UCV no devuelve UTP', () => {
  const ucv = fixture.universities.find((u) => u.short_name === 'UCV');
  assert.ok(ucv);
  const hits = searchProducts(index, 'chaqueta ucv').hits;
  // UCV no tiene productos en el catálogo actual.
  assert.equal(hits.length, 0);
  assert.ok(!hits.some((h) => h.product.university_id !== ucv.id));
});

test('universidad por nombre completo: Señor de Sipán → USS', () => {
  const uss = fixture.universities.find((u) => u.short_name === 'USS');
  assert.ok(uss);
  const hits = searchProducts(index, 'señor de sipan').hits;
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.product.university_id === uss.id));
});

test('prefijo: psico → Psicología', () => {
  assert.ok(finds('psico', 'Psicología'));
});

test('prefijo: enfeer → Enfermería', () => {
  const result = searchProducts(index, 'enfeer');
  assert.ok(result.concepts.some((c) => c.label === 'Enfermería'));
  assert.ok(finds('enfeer', 'Enfermería'));
});

test('palabras juntas o separadas: chaquetamedica = chaqueta medica', () => {
  const joined = names('chaquetamedica');
  const separated = names('chaqueta medica');
  assert.ok(joined.length > 0);
  assert.deepEqual(joined.sort(), separated.sort());
});

test('plural y singular: chaquetas = chaqueta', () => {
  assert.ok(finds('chaquetas', 'Chaqueta'));
});

test('género: mujer psicologia devuelve solo productos de mujer', () => {
  const hits = searchProducts(index, 'mujer psicologia').hits;
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.product.audience === 'Mujer'));
});

test('género: hombre enfermeria devuelve solo productos de hombre', () => {
  const hits = searchProducts(index, 'hombre enfermeria').hits;
  assert.ok(hits.length > 0);
  assert.ok(hits.every((h) => h.product.audience === 'Hombre'));
});

test('color: chaqueta blanca encuentra chaquetas blancas', () => {
  const hits = searchProducts(index, 'chaqueta blanca').hits;
  assert.ok(hits.length > 0);
});

test('relevancia: coincidencia exacta de nombre queda primera', () => {
  const hits = searchProducts(index, 'Chaqueta de Psicología').hits;
  assert.ok(hits.length > 0);
  assert.equal(normalizeText(hits[0].product.name), 'chaqueta de psicologia');
});

test('relevancia: nombre exacto por encima de coincidencia parcial', () => {
  const hits = searchProducts(index, 'chaqueta medica').hits;
  assert.ok(hits.length > 0);
  assert.equal(normalizeText(hits[0].product.name), 'chaqueta medica');
});

test('no duplica productos en los resultados', () => {
  const hits = searchProducts(index, 'chaqueta').hits;
  const ids = hits.map((h) => h.product.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('corrección sugerida: enfeermeria → Enfermería', () => {
  const result = searchProducts(index, 'enfeermeria');
  assert.ok(result.corrected);
  assert.ok(normalizeText(result.corrected).includes('enfermeria'));
});

test('corrección no se ofrece cuando la palabra es exacta', () => {
  const result = searchProducts(index, 'enfermeria');
  assert.equal(result.corrected, null);
});

test('sugerencias: psico → Psicología', () => {
  const suggestions = getSuggestions(index, 'psico');
  assert.ok(suggestions.some((s) => s.label === 'Psicología'));
});

test('sugerencias: enfeer → Enfermería', () => {
  const suggestions = getSuggestions(index, 'enfeer');
  assert.ok(suggestions.some((s) => s.label === 'Enfermería'));
});

test('sugerencias: incluye productos reales del catálogo', () => {
  const suggestions = getSuggestions(index, 'chaqueta de psi');
  assert.ok(suggestions.some((s) => s.kind === 'producto'));
});

test('sugerencias vacías sin texto', () => {
  assert.deepEqual(getSuggestions(index, ''), []);
});

test('todos los resultados son productos reales del catálogo', () => {
  const realIds = new Set(fixture.products.map((p) => p.id));
  for (const query of ['sicologia', 'scrubs', 'chaqueta utp', 'enfermeria', 'psico']) {
    for (const hit of searchProducts(index, query).hits) {
      assert.ok(realIds.has(hit.product.id), `id inventado en "${query}"`);
    }
  }
});

test('ningún producto Oculto aparece en resultados', () => {
  for (const hit of searchProducts(index, 'chaqueta').hits) {
    assert.notEqual(hit.product.status, 'Oculto');
  }
});

/* ── Búsqueda por descripción y código (panel de administración) ─────── */

test('descripción: "ribetes turquesa" encuentra la chaqueta de Enfermería', () => {
  const hits = names('ribetes turquesa');
  assert.ok(hits.length > 0, 'debe encontrar por texto de la descripción');
  assert.ok(hits.every((n) => normalizeText(n).includes('enfermeria')));
});

test('descripción: "vivos azul acero" incluye Farmacia y Bioquímica', () => {
  const hits = names('vivos azul acero');
  assert.ok(hits.length > 0);
  // "azul" es un color compartido: puede traer otras prendas azules, pero
  // Farmacia (cuya descripción dice "vivos azul acero") debe estar.
  assert.ok(hits.some((n) => normalizeText(n).includes('farmacia')));
});

test('descripción: "corte princesa" encuentra Terapia Física', () => {
  assert.ok(finds('corte princesa', 'Terapia Física'));
});

test('descripción: "4 bolsillos" encuentra chaquetas con ese detalle', () => {
  const hits = names('4 bolsillos');
  assert.ok(hits.length > 0);
});

test('descripción: "manga corta" encuentra prendas descritas así', () => {
  assert.ok(names('manga corta').length > 0);
});

test('descripción con error de tipeo: "turqueza" → turquesa', () => {
  assert.ok(names('turqueza').length > 0);
});

test('descripción: "sipan" encuentra Chaqueta Médica (marca en descripción)', () => {
  assert.ok(finds('sipan', 'Chaqueta Médica'));
});

test('código interno: busca por internal_code', () => {
  const withCode = fixture.products.find((p) => p.internal_code);
  if (!withCode) return; // el catálogo real no tiene códigos cargados
  assert.ok(finds(withCode.internal_code as string, withCode.name));
});

test('descripción no ensucia el ranking: el nombre manda', () => {
  const hits = searchProducts(index, 'chaqueta').hits;
  assert.ok(hits.length > 0);
  assert.ok(normalizeText(hits[0].product.name).includes('chaqueta'));
});
