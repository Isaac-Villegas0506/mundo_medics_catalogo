import { NextResponse } from 'next/server';
import { requireAdmin } from '@/utils/supabase/requireAdmin';
import { createImageKitAuth } from '@/utils/imagekit';

/**
 * Fase 11 / Fase 1: firma para subir imágenes directamente a ImageKit.
 *
 * Igual que con Cloudinary, la subida va del navegador a ImageKit sin pasar por
 * el servidor. Aquí sólo se entrega la firma, y sólo a usuarios con sesión y
 * rol de administrador confirmado (fail-closed).
 */
export async function POST() {
  // Verificación admin fail-closed: cualquier error de BD deniega el acceso
  const auth = await requireAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // Firma para ImageKit
  try {
    const imagekitAuth = createImageKitAuth();
    return NextResponse.json(imagekitAuth);
  } catch (e) {
    console.error('[imagekit] no se pudo firmar:', e);
    return NextResponse.json(
      { error: 'La subida de imágenes no está configurada en el servidor.' },
      { status: 500 }
    );
  }
}
