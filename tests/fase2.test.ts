/**
 * Tests Fase 2 — Rendimiento, caché en cliente y cliente REST mínimo.
 *
 * Ejecutar: npm test
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('publicRest utils', async () => {
  const { buildPublicRestConfig } = await import('../src/utils/supabase/publicRest.ts');

  test('construye configuracion valida eliminando slash final', () => {
    const cfg = buildPublicRestConfig('https://demo.supabase.co/', 'anon-key-123');
    assert.ok(cfg);
    assert.equal(cfg.baseUrl, 'https://demo.supabase.co');
    assert.equal(cfg.headers.apikey, 'anon-key-123');
    assert.equal(cfg.headers.Authorization, 'Bearer anon-key-123');
  });

  test('devuelve null si falta url o anonKey', () => {
    assert.equal(buildPublicRestConfig('', 'anon-key'), null);
    assert.equal(buildPublicRestConfig('https://demo.supabase.co', ''), null);
  });
});

describe('settingsCache utils', async () => {
  const { seedSettingsCache, getStoreSettings, invalidateSettingsCache } = await import(
    '../src/utils/settingsCache.ts'
  );

  test('seedSettingsCache evita consulta remota cuando ya se paso desde SSR', async () => {
    invalidateSettingsCache();
    seedSettingsCache({ whatsapp_number: '51999888777', show_instagram: 'true' });

    let called = 0;
    const result = await getStoreSettings(false, async () => {
      called += 1;
      return [{ key: 'whatsapp_number', value: '51000000000' }];
    });

    assert.equal(called, 0);
    assert.equal(result.whatsapp_number, '51999888777');
    assert.equal(result.show_instagram, 'true');
  });

  test('seedSettingsCache ignora objeto vacio y permite sembrar uno valido', async () => {
    invalidateSettingsCache();
    seedSettingsCache({});
    seedSettingsCache({ whatsapp_number: '51911222333' });

    const result = await getStoreSettings(false);
    assert.equal(result.whatsapp_number, '51911222333');
  });

  test('deduplica peticiones simultaneas mientras inFlight esta activo', async () => {
    invalidateSettingsCache();
    let calls = 0;
    const slowFetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return [{ key: 'whatsapp_number', value: '51987654321' }];
    };

    const [a, b, c] = await Promise.all([
      getStoreSettings(false, slowFetcher),
      getStoreSettings(false, slowFetcher),
      getStoreSettings(false, slowFetcher),
    ]);

    assert.equal(calls, 1);
    assert.equal(a.whatsapp_number, '51987654321');
    assert.equal(b.whatsapp_number, '51987654321');
    assert.equal(c.whatsapp_number, '51987654321');
  });

  test('conserva ultimo cache valido cuando fetcher remoto falla tras force=true', async () => {
    invalidateSettingsCache();
    seedSettingsCache({ whatsapp_number: '51944555666' });

    const fallback = await getStoreSettings(true, async () => null);
    assert.equal(fallback.whatsapp_number, '51944555666');
  });
});
