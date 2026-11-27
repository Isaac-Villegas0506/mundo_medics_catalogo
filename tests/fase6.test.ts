/**
 * Tests Fase 6 — Unificación arquitectónica, mensajes WhatsApp y stores compartidos.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('buildProductWhatsappMessage', async () => {
  const { buildProductWhatsappMessage } = await import('../src/utils/whatsapp.ts');

  test('incluye talla, color y URL limpia para un producto individual', () => {
    const msg = buildProductWhatsappMessage({
      id: 'abc-123',
      name: 'Scrub Quirúrgico Elite',
      isSet: false,
      selectedSize: 'M',
      selectedColorLabel: 'Azul marino',
      siteUrl: 'https://mundomedics.pe/',
    });

    assert.match(msg, /producto: \*Scrub Quirúrgico Elite\*/);
    assert.match(msg, /• Talla: M/);
    assert.match(msg, /• Color: Azul marino/);
    assert.match(msg, /https:\/\/mundomedics\.pe\/product\?id=abc-123&ref=wa2$/);
  });

  test('omite talla y color en sets completos', () => {
    const msg = buildProductWhatsappMessage({
      id: 'set-9',
      name: 'Uniforme Completo',
      isSet: true,
      selectedSize: 'L',
      selectedColorLabel: 'Negro',
      siteUrl: 'https://mundomedics.pe',
    });

    assert.match(msg, /set completo: \*Uniforme Completo\*/);
    assert.doesNotMatch(msg, /Talla:/);
    assert.doesNotMatch(msg, /Color:/);
  });
});

describe('favorites store snapshots', async () => {
  const { getFavoritesSnapshot, getFavoritesServerSnapshot } = await import('../src/utils/favorites.ts');

  test('devuelve arreglo vacio serializado fuera del navegador', () => {
    assert.equal(getFavoritesServerSnapshot(), '[]');
    assert.equal(getFavoritesSnapshot(), '[]');
  });
});
