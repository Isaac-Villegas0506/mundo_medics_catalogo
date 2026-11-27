/**
 * Tests Fase 5 — Bloqueo de scroll con conteo de referencias e infraestructura de modales.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('scrollLock manager', async () => {
  const { createScrollLockManager } = await import('../src/utils/scrollLock.ts');

  test('bloquea scroll en el primer modal y solo lo restaura al cerrar todos', () => {
    let overflow = '';
    const manager = createScrollLockManager({
      getOverflow: () => overflow,
      setOverflow: (value) => {
        overflow = value;
      },
    });

    const releaseParent = manager.acquire();
    assert.equal(overflow, 'hidden');
    assert.equal(manager.getCount(), 1);

    const releaseChild = manager.acquire();
    assert.equal(overflow, 'hidden');
    assert.equal(manager.getCount(), 2);

    // Al cerrar el modal hijo, el padre sigue abierto y el scroll permanece bloqueado.
    releaseChild();
    assert.equal(overflow, 'hidden');
    assert.equal(manager.getCount(), 1);

    // Al cerrar el modal padre, se restaura el overflow previo.
    releaseParent();
    assert.equal(overflow, '');
    assert.equal(manager.getCount(), 0);
  });

  test('liberar dos veces es idempotente y preserva overflow previo no vacio', () => {
    let overflow = 'auto';
    const manager = createScrollLockManager({
      getOverflow: () => overflow,
      setOverflow: (value) => {
        overflow = value;
      },
    });

    const releaseA = manager.acquire();
    const releaseB = manager.acquire();
    assert.equal(overflow, 'hidden');

    releaseA();
    releaseA();
    assert.equal(manager.getCount(), 1);
    assert.equal(overflow, 'hidden');

    releaseB();
    assert.equal(manager.getCount(), 0);
    assert.equal(overflow, 'auto');
  });
});

describe('inquiryList store snapshots', async () => {
  const { getInquirySnapshot, getInquiryServerSnapshot } = await import('../src/utils/inquiryList.ts');

  test('devuelve arreglo serializado vacio en entorno sin window', () => {
    assert.equal(getInquiryServerSnapshot(), '[]');
    assert.equal(getInquirySnapshot(), '[]');
  });
});
