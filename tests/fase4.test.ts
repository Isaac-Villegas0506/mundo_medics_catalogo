/**
 * Tests Fase 4 — Experiencia móvil y utilidades de lista de consulta.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('inquiryList utils', async () => {
  const { parseInquiryRaw, buildInquiryMessage } = await import('../src/utils/inquiryList.ts');

  test('parseInquiryRaw filtra entradas corruptas sin id o sin nombre', () => {
    const raw = JSON.stringify([
      { id: 'p1', name: 'Chaqueta Quirúrgica', color_name: 'Azul marino', size: 'M' },
      { id: 123, name: 'Invalido' },
      { id: 'p2' },
      null,
    ]);
    assert.deepEqual(parseInquiryRaw(raw), [
      { id: 'p1', name: 'Chaqueta Quirúrgica', color_name: 'Azul marino', size: 'M' },
    ]);
  });

  test('parseInquiryRaw devuelve vacio ante null o JSON roto', () => {
    assert.deepEqual(parseInquiryRaw(null), []);
    assert.deepEqual(parseInquiryRaw('{roto'), []);
    assert.deepEqual(parseInquiryRaw('{"id":"p1"}'), []);
  });

  test('buildInquiryMessage incluye color, talla y conteo correcto', () => {
    const msg = buildInquiryMessage([
      { id: 'p1', name: 'Scrub Classic', color_name: 'Rojo vino', size: 'S' },
      { id: 'p2', name: 'Bata Clínica' },
    ]);
    assert.match(msg, /1\. Scrub Classic \(Color: Rojo vino · Talla: S\)/);
    assert.match(msg, /2\. Bata Clínica$/m);
    assert.match(msg, /Son 2 productos\./);
  });

  test('buildInquiryMessage usa texto base cuando la lista esta vacia', () => {
    assert.equal(buildInquiryMessage([]), 'Hola, tengo una consulta desde la tienda.');
  });
});
