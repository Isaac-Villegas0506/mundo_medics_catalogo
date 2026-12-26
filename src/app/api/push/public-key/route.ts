import { NextResponse } from 'next/server';

/**
 * Fase 54 — Devuelve la clave pública VAPID al navegador.
 * La clave privada NUNCA sale del servidor.
 */
export async function GET() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '';
  if (!publicKey) {
    return NextResponse.json(
      { ok: false, error: 'Notificaciones push no configuradas en el servidor.' },
      { status: 503 }
    );
  }
  return NextResponse.json({ ok: true, publicKey });
}
