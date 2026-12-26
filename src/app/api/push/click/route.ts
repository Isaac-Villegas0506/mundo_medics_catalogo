import { NextResponse } from 'next/server';
import { createPublicClient } from '@/utils/supabase/publicServer';

/**
 * Fase 54 — Registra el clic en una notificación push.
 *
 * El service worker llama aquí al pulsar la notificación. Se registra con un
 * contador atómico por RPC; no requiere sesión.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { campaignId?: string };
    const campaignId = typeof body?.campaignId === 'string' ? body.campaignId : '';
    if (!campaignId) {
      return NextResponse.json({ ok: false, error: 'Falta campaignId' }, { status: 400 });
    }

    const supabase = createPublicClient();
    const { error } = await supabase.rpc('push_track_click', { p_campaign_id: campaignId });
    if (error) {
      return NextResponse.json({ ok: false }, { status: 200 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
