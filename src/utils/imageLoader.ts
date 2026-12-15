'use client';

import type { ImageLoaderProps } from 'next/image';

/**
 * Cargador de imágenes para next/image.
 *
 * Problema que corrige (calidad):
 *   Antes todas las fotos de ImageKit pasaban por el optimizador de Next.js
 *   (`/_next/image`). Ese optimizador usa calidad 75 por defecto y vuelve a
 *   comprimir la imagen ya alojada en ImageKit, así que el resultado se veía
 *   apagado y con poco detalle.
 *
 * Ahora:
 *   - Las URLs de ImageKit se piden directamente a ImageKit con el ancho que
 *     necesita la pantalla y calidad 90 por defecto (el `tr:` de ImageKit:
 *     `w-<ancho>,q-<calidad>,f-auto`). ImageKit ya está pensado para eso y
 *     entrega el formato más ligero sin perder detalle visible.
 *   - Si se pide calidad 100 (visor a pantalla completa) se entrega el
 *     archivo ORIGINAL sin transformar, para que el zoom se vea nítido.
 *   - Cualquier otra imagen (Cloudinary antiguo, Supabase, archivos propios)
 *     sigue usando el optimizador de Next.js como antes.
 */

const DEFAULT_QUALITY = 90;

function imageKitLoader(src: string, width: number, quality: number): string {
  const url = new URL(src);

  // Calidad máxima: archivo original, sin recortes ni recomprimir.
  if (quality >= 100) return src;

  const transform = `tr:w-${width},q-${quality},f-auto`;

  /* Formato de ImageKit: https://ik.imagekit.io/<id>/tr:w-640,q-90,f-auto/ruta/foto.jpg
     La transformación va DESPUÉS del id de la cuenta, no justo después del
     dominio. Por eso se separa el primer segmento (el id). */
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length < 2) return src;

  const imagekitId = segments[0];
  const rest = segments.slice(1).filter((s) => !s.startsWith('tr:'));

  url.pathname = `/${imagekitId}/${transform}/${rest.join('/')}`;
  return url.toString();
}

export default function imageLoader({ src, width, quality }: ImageLoaderProps): string {
  if (!src) return src;

  const q = quality && quality > 0 ? quality : DEFAULT_QUALITY;

  if (src.startsWith('https://ik.imagekit.io/')) {
    try {
      return imageKitLoader(src, width, q);
    } catch {
      return src;
    }
  }

  // Datos incrustados o URLs temporales del navegador: no se tocan.
  if (src.startsWith('data:') || src.startsWith('blob:')) return src;

  // Resto de imágenes: optimizador estándar de Next.js.
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${q}`;
}
