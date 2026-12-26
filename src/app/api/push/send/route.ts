import { NextResponse } from 'next/server';
import { sendNotification, setVapidDetails } from 'web-push';
import { requireAdmin } from '@/utils/supabase/requireAdmin';
import { createClient } from '@/utils/supabase/server';

/**
 * Fase 54 — Envío de una campaña de notificaciones push (solo admin).
 *
 * Flujo:
 *   1. Verifica que la sesión sea de administrador (fail-closed).
 *   2. Crea la campaña en `push_campaigns` con estado 'sending'.
 *   3. Recorre las suscripciones activas y envía con `web-push` usando las
 *      claves VAPID del servidor (nunca salen al frontend).
 *   4. Registra una fila por envío en `push_deliveries` (ok / error) y
 *      actualiza los contadores de la campaña.
 *   5. Si una suscripción falla por caducidad (404/410), la desactiva.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface CampaignBody {
  title?: string;
  body?: string;
  url?: string;
  imageUrl?: string;
  kind?: string;
  targetUrl?: string;
}

function sanitizeText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.status === 401 ? 'No autenticado' : 'Sin permiso de administración' },
      { status: auth.status === 401 ? 401 : 403 }
    );
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY || '';
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@mundo-medics.local';

  if (!publicKey || !privateKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Faltan las claves VAPID en el servidor (NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY).',
      },
      { status: 503 }
    );
  }

  let payload: CampaignBody;
  try {
    payload = (await request.json()) as CampaignBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Cuerpo inválido' }, { status: 400 });
  }

  const title = sanitizeText(payload.title, 80);
  const body = sanitizeText(payload.body, 200);
  const url = sanitizeText(payload.url, 300) || '/';
  const imageUrl = sanitizeText(payload.imageUrl, 500) || null;
  const kindRaw = sanitizeText(payload.kind, 30) || 'custom';
  const ALLOWED = ['new_product', 'collection', 'promotion', 'discount', 'featured', 'custom'];
  const kind = ALLOWED.includes(kindRaw) ? kindRaw : 'custom';

  if (title.length < 2 || body.length < 2) {
    return NextResponse.json(
      { ok: false, error: 'El título y el mensaje son obligatorios.' },
      { status: 400 }
    );
  }

  setVapidDetails(subject, publicKey, privateKey);

  const supabase = await createClient();

  /* 1. Crear la campaña. */
  const { data: campaign, error: campaignError } = await supabase
    .from('push_campaigns')
    .insert({
      title,
      body,
      url,
      image_url: imageUrl,
      kind,
      status: 'sending',
      created_by: auth.userId,
    })
    .select('id')
    .single();

  if (campaignError || !campaign) {
    return NextResponse.json(
      { ok: false, error: `No se pudo crear la campaña: ${campaignError?.message ?? 'error'}` },
      { status: 500 }
    );
  }

  const campaignId = campaign.id as string;

  /* 2. Suscripciones activas. */
  const { data: subs, error: subsError } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('is_active', true)
    .limit(5000);

  if (subsError) {
    await supabase
      .from('push_campaigns')
      .update({ status: 'failed', error_message: subsError.message })
      .eq('id', campaignId);
    return NextResponse.json(
      { ok: false, error: `No se pudieron leer las suscripciones: ${subsError.message}` },
      { status: 500 }
    );
  }

  const subscriptions = (subs || []) as { id: string; endpoint: string; p256dh: string; auth: string }[];

  const notification = JSON.stringify({
    title,
    body,
    url,
    image: imageUrl,
    campaignId,
    tag: `campaign-${campaignId}`,
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];
  const deliveries: {
    campaign_id: string;
    subscription_id: string;
    status: 'sent' | 'failed';
    error: string | null;
  }[] = [];

  /* 3. Envío secuencial controlado (lotes pequeños para no ahogar al servidor). */
  for (const sub of subscriptions) {
    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        notification,
        { TTL: 60 * 60 * 24, urgency: 'normal' }
      );
      sent++;
      deliveries.push({
        campaign_id: campaignId,
        subscription_id: sub.id,
        status: 'sent',
        error: null,
      });
    } catch (err: unknown) {
      failed++;
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : undefined;
      const message =
        err instanceof Error ? err.message.slice(0, 300) : 'Error de envío';

      deliveries.push({
        campaign_id: campaignId,
        subscription_id: sub.id,
        status: 'failed',
        error: message,
      });

      /* 404 / 410 → la suscripción ya no existe en el navegador. */
      if (statusCode === 404 || statusCode === 410) expiredIds.push(sub.id);
    }
  }

  /* 4. Historial de envíos. */
  if (deliveries.length > 0) {
    for (let i = 0; i < deliveries.length; i += 200) {
      await supabase.from('push_deliveries').insert(deliveries.slice(i, i + 200));
    }
  }

  /* 5. Desactivar caducadas y cerrar la campaña. */
  if (expiredIds.length > 0) {
    await supabase
      .from('push_subscriptions')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .in('id', expiredIds);
  }

  const { error: closeError } = await supabase
    .from('push_campaigns')
    .update({
      status: sent > 0 || subscriptions.length === 0 ? 'sent' : 'failed',
      target_count: subscriptions.length,
      sent_count: sent,
      failed_count: failed,
      sent_at: new Date().toISOString(),
      error_message: failed > 0 && sent === 0 ? 'Ningún envío llegó a su destino.' : null,
    })
    .eq('id', campaignId);

  if (closeError) {
    return NextResponse.json(
      { ok: false, error: `Campaña creada pero no se pudo cerrar: ${closeError.message}`, campaignId },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    campaignId,
    target: subscriptions.length,
    sent,
    failed,
  });
}
