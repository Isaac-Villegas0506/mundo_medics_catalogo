/**
 * Tests Fase 1 — Mundo Medics
 * Usando node:test nativo (Node.js 18+), sin dependencias externas.
 *
 * Ejecutar: node --experimental-strip-types --test tests/fase1.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

// Helpers de utilidades bajo test
// (Importamos directamente como módulos ESM via strip-types)

// ---------------------------------------------------------------------------
// 1. whatsapp.ts — normalizeWhatsappNumber + buildWhatsappUrl
// ---------------------------------------------------------------------------
describe('whatsapp utils', async () => {
  const { normalizeWhatsappNumber, buildWhatsappUrl } = await import('../src/utils/whatsapp.ts');

  test('numero peruano valido', () => {
    assert.equal(normalizeWhatsappNumber('999888777'), '51999888777');
  });

  test('numero con prefijo 51 no duplica', () => {
    assert.equal(normalizeWhatsappNumber('+51 999 888 777'), '51999888777');
  });

  test('numero invalido retorna cadena vacia', () => {
    assert.equal(normalizeWhatsappNumber('123'), '');
  });

  test('buildWhatsappUrl retorna URL valida', () => {
    const url = buildWhatsappUrl('51999888777', 'Hola, estoy interesado');
    assert.ok(url.startsWith('https://wa.me/51999888777'));
  });

  test('buildWhatsappUrl con numero vacio retorna cadena vacia', () => {
    assert.equal(buildWhatsappUrl('', 'mensaje'), '');
  });
});

// ---------------------------------------------------------------------------
// 2. searchTerm.ts — sanitizeSearchTerm
// ---------------------------------------------------------------------------
describe('searchTerm utils', async () => {
  const { sanitizeSearchTerm } = await import('../src/utils/searchTerm.ts');

  test('recorta espacios', () => {
    assert.equal(sanitizeSearchTerm('  casaca  '), 'casaca');
  });

  test('devuelve vacio para solo espacios', () => {
    assert.equal(sanitizeSearchTerm('   '), '');
  });

  test('recorta a maximo 80 caracteres', () => {
    const largo = 'a'.repeat(100);
    assert.equal(sanitizeSearchTerm(largo).length, 80);
  });

  test('null/undefined retorna vacio', () => {
    assert.equal(sanitizeSearchTerm(null as unknown as string), '');
    assert.equal(sanitizeSearchTerm(undefined as unknown as string), '');
  });
});

// ---------------------------------------------------------------------------
// 3. mapUrl.ts — sanitizeMapEmbedUrl
// ---------------------------------------------------------------------------
describe('mapUrl utils', async () => {
  const { sanitizeMapEmbedUrl } = await import('../src/utils/mapUrl.ts');

  test('extrae src de iframe completo', () => {
    const iframe = '<iframe src="https://www.google.com/maps/embed?pb=abc" allowfullscreen></iframe>';
    const result = sanitizeMapEmbedUrl(iframe);
    assert.ok(result.startsWith('https://www.google.com/maps/embed'));
  });

  test('devuelve la URL directa si ya es valida', () => {
    const url = 'https://www.google.com/maps/embed?pb=abc';
    assert.equal(sanitizeMapEmbedUrl(url), url);
  });

  test('rechaza URLs no de google maps', () => {
    const result = sanitizeMapEmbedUrl('https://malicious.com/embed');
    assert.equal(result, '');
  });

  test('cadena vacia retorna vacia', () => {
    assert.equal(sanitizeMapEmbedUrl(''), '');
  });
});

// ---------------------------------------------------------------------------
// 4. productColor.ts — normalizeColorVariants + getVariantAt
// ---------------------------------------------------------------------------
describe('productColor utils', async () => {
  const { normalizeColorVariants, getVariantAt, getSelectedColor } = await import('../src/utils/productColor.ts');

  const productConVariants = {
    color_variants: [
      { hex: '#ff0000', name: 'Rojo vino', image: 'https://img.example.com/rojo.jpg' },
      { hex: '#000000', name: 'Negro', image: '' },
    ],
  };

  const productLegacy = {
    color_hex_codes: ['#ff0000', '#000000'],
    color_name: 'Rojo',
    color_images: { '#ff0000': 'https://img.example.com/rojo.jpg' },
  };

  const productCorrompido = {
    color_variants: [
      { hex: '#ff0000', name: 'https://corrupt-url.com/something', image: '' },
    ],
    color_name: 'Rojo',
  };

  test('usa color_variants cuando existen', () => {
    const variants = normalizeColorVariants(productConVariants);
    assert.equal(variants.length, 2);
    assert.equal(variants[0].name, 'Rojo vino');
  });

  test('fallback a esquema legacy cuando no hay color_variants', () => {
    const variants = normalizeColorVariants(productLegacy);
    assert.equal(variants.length, 2);
    // Con dos colores y color_name, usa el hex en mayúscula
    assert.equal(variants[0].name, '#FF0000');
  });

  test('con un solo color legacy usa color_name', () => {
    const p = { color_hex_codes: ['#ff0000'], color_name: 'Rojo especial' };
    const variants = normalizeColorVariants(p);
    assert.equal(variants[0].name, 'Rojo especial');
  });

  test('limpia nombres corrompidos (URL en campo name)', () => {
    const variants = normalizeColorVariants(productCorrompido);
    assert.equal(variants.length, 1);
    // La URL corrupta se reemplaza por el hex o el color_name
    assert.ok(!variants[0].name.startsWith('http'));
  });

  test('filtra hex invalidos', () => {
    const p = {
      color_variants: [
        { hex: 'no-es-hex', name: 'Malo', image: '' },
        { hex: '#ff0000', name: 'Bueno', image: '' },
      ],
    };
    const variants = normalizeColorVariants(p);
    assert.equal(variants.length, 1);
    assert.equal(variants[0].name, 'Bueno');
  });

  test('convierte un nombre hex crudo en un nombre legible', () => {
 const p = {
 color_variants: [
 { hex: '#ffffff', name: '#ffffff', image: '' },
 { hex: '#00ffff', name: '#00FFFF', image: '' },
 ],
 };
 const variants = normalizeColorVariants(p);
 assert.equal(variants[0].name, 'Blanco');
 assert.equal(variants[1].name, 'Celeste');
 });
 test('getVariantAt en indice valido', () => {
    const variants = normalizeColorVariants(productConVariants);
    const v = getVariantAt(variants, 1);
    assert.equal(v?.name, 'Negro');
  });

  test('getVariantAt fuera de rango usa indice 0', () => {
    const variants = normalizeColorVariants(productConVariants);
    const v = getVariantAt(variants, 99);
    assert.equal(v?.name, 'Rojo vino');
  });

  test('getSelectedColor retorna null sin hexCodes', () => {
    assert.equal(getSelectedColor(null, 'Rojo', 0), null);
    assert.equal(getSelectedColor([], 'Rojo', 0), null);
  });

  test('getSelectedColor con un color usa el nombre', () => {
    const result = getSelectedColor(['#ff0000'], 'Rojo vino', 0);
    assert.equal(result?.label, 'Rojo vino');
  });
});

// ---------------------------------------------------------------------------
// 5. limaDate.ts — getLimaToday + getLimaLastDays
// ---------------------------------------------------------------------------
describe('limaDate utils', async () => {
  const { getLimaToday, getLimaLastDays } = await import('../src/utils/limaDate.ts');

  test('getLimaToday retorna formato YYYY-MM-DD', () => {
    const today = getLimaToday();
    assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('getLimaLastDays retorna 14 dias por defecto', () => {
    const days = getLimaLastDays();
    assert.equal(days.length, 14);
  });

  test('getLimaLastDays retorna dias en orden ascendente', () => {
    const days = getLimaLastDays(5);
    assert.equal(days.length, 5);
    for (let i = 1; i < days.length; i++) {
      assert.ok(days[i] > days[i - 1], 'Los días deben estar en orden ascendente');
    }
  });

  test('getLimaLastDays incluye hoy como ultimo elemento', () => {
    const days = getLimaLastDays(1);
    const today = getLimaToday();
    assert.equal(days[days.length - 1], today);
  });
});

// ---------------------------------------------------------------------------
// 6. catalogConstants.ts — isPubliclyVisible
// ---------------------------------------------------------------------------
describe('catalogConstants utils', async () => {
  const { isPubliclyVisible } = await import('../src/utils/catalogConstants.ts');

  test('status undefined es visible', () => {
    assert.equal(isPubliclyVisible(undefined), true);
  });

  test('status null es visible', () => {
    assert.equal(isPubliclyVisible(null), true);
  });

  test('Disponible es visible', () => {
    assert.equal(isPubliclyVisible('Disponible'), true);
  });

  test('Agotado es visible', () => {
    assert.equal(isPubliclyVisible('Agotado'), true);
  });

  test('Próximamente es visible', () => {
    assert.equal(isPubliclyVisible('Próximamente'), true);
  });

  test('Oculto NO es visible', () => {
    assert.equal(isPubliclyVisible('Oculto'), false);
  });
});
