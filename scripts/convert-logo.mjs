/**
 * Convierte el logo nuevo (JPG con fondo negro) a WebP con fondo transparente
 * para reemplazar public/logo-mundo-medics.webp.
 *
 * Uso: node scripts/convert-logo.mjs "<ruta del jpg>"
 *
 * El original trae el fondo negro y el texto en azul marino muy oscuro
 * (~RGB 3,18,51). Se hace transparente el negro y se conserva el texto: el
 * alfa sale de la distancia al negro, y el color se "des-premultiplica" para
 * que no quede un halo gris sobre fondos claros.
 */
import sharp from 'sharp';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2];
if (!src) {
  console.error('Falta la ruta del JPG de origen');
  process.exit(1);
}

const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

const T0 = 6; // por debajo: negro puro → transparente
const T1 = 46; // por encima: opaco (el azul marino del texto ya es opaco)

const out = Buffer.alloc(data.length);
for (let i = 0; i < data.length; i += 4) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  const maxc = Math.max(r, g, b);

  let a = (maxc - T0) / (T1 - T0);
  if (a < 0) a = 0;
  if (a > 1) a = 1;

  if (a === 0) {
    out[i] = 0;
    out[i + 1] = 0;
    out[i + 2] = 0;
    out[i + 3] = 0;
    continue;
  }

  // Des-premultiplicar: el pixel venía compuesto sobre negro.
  const inv = 1 / a;
  out[i] = Math.min(255, Math.round(r * inv));
  out[i + 1] = Math.min(255, Math.round(g * inv));
  out[i + 2] = Math.min(255, Math.round(b * inv));
  out[i + 3] = Math.round(a * 255);
}

const target = join(root, 'public', 'logo-mundo-medics.webp');
await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
  .webp({ quality: 92, alphaQuality: 100 })
  .toFile(target);

console.log(`escrito: ${target} (${info.width}x${info.height})`);
