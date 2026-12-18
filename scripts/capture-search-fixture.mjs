/**
 * Captura el catálogo real de Supabase en tests/fixtures/catalog.json.
 *
 * Uso: node scripts/capture-search-fixture.mjs
 * Lee NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY de .env.local.
 * Solo lectura: no modifica nada en la base.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const env = {};
  try {
    const raw = readFileSync(join(root, '.env.local'), 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].trim();
    }
  } catch {
    /* sin .env.local: se usan las variables del entorno */
  }
  return { ...env, ...process.env };
}

const env = loadEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('Faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}` };

async function get(path) {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers });
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

const products = await get(
  'products?select=id,name,category,audience,university_id,career_ids,tags,color_name,color_variants,sizes,description,material,is_featured,order_index,status,image_url,color_hex_codes,action_text,care_instructions,customization_options,is_set&status=neq.Oculto&order=is_featured.desc,order_index.asc,created_at.desc&limit=500'
);
const universities = await get('universities?select=id,name,short_name,is_active&limit=100');
const careers = await get('careers?select=id,name,university_id,is_active&limit=200');

mkdirSync(join(root, 'tests/fixtures'), { recursive: true });
writeFileSync(
  join(root, 'tests/fixtures/catalog.json'),
  JSON.stringify(
    { capturedAt: new Date().toISOString().slice(0, 10), products, universities, careers },
    null,
    2
  ),
  'utf-8'
);
console.log(
  `Fixture: ${products.length} productos, ${universities.length} universidades, ${careers.length} carreras`
);
