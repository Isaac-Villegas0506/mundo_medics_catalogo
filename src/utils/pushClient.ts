/**
 * Fase 54 — Suscripción a notificaciones push (lado navegador).
 *
 * Todo aquí es nativo del navegador: `Notification.requestPermission()`,
 * `ServiceWorkerRegistration.pushManager.subscribe()` y la Web Push API. El
 * permiso REAL lo pide siempre el navegador; el modal solo invita.
 *
 * La suscripción se guarda en Supabase mediante la RPC pública
 * `push_subscribe` (SECURITY DEFINER), nunca escribiendo la tabla a pelo.
 *
 * Si el navegador no soporta push, o el usuario bloquea el permiso, se devuelve
 * un estado claro para que la UI muestre instrucciones sin simular nada.
 */

import { callPublicRpc } from '@/utils/supabase/publicRest';
import { getAnalyticsVisitorId } from '@/utils/productEvents';

export type PushState =
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied'
  | 'subscribed'
  | 'error';

/** Clave pública VAPID (inyectada por el servidor). */
let vapidPublicKey: string | null = null;

/** Pide la clave pública al servidor una sola vez. */
async function getVapidKey(): Promise<string | null> {
  if (vapidPublicKey) return vapidPublicKey;
  try {
    const res = await fetch('/api/push/public-key', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    vapidPublicKey = data.publicKey ?? null;
    return vapidPublicKey;
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
  return output;
}

/** ¿El navegador puede recibir push? */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** Estado actual del permiso en el navegador. */
export function getPermissionState(): NotificationPermission | 'unsupported' {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

/** ¿Hay ya una suscripción activa en este navegador? */
export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** Registra el service worker (idempotente). */
export async function registerPushWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

/**
 * Flujo completo de suscripción.
 * Nunca lanza: devuelve el estado resultante.
 */
export async function subscribeToPush(): Promise<PushState> {
  if (!isPushSupported()) return 'unsupported';

  /* 1. Permiso nativo del navegador (el único que existe). */
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return permission === 'denied' ? 'denied' : 'default';
  }

  /* 2. Service worker + clave pública VAPID. */
  const registration = await registerPushWorker();
  if (!registration) return 'unsupported';

  const publicKey = await getVapidKey();
  if (!publicKey) return 'unsupported';

  try {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return 'unsupported';

    /* 3. Guardar en Supabase mediante la RPC pública. */
    const saved = await callPublicRpc('push_subscribe', {
      p_endpoint: json.endpoint,
      p_p256dh: json.keys.p256dh,
      p_auth: json.keys.auth,
      p_visitor_id: getAnalyticsVisitorId(),
      p_user_agent: navigator.userAgent.slice(0, 300),
    });

    if (!saved) {
      /* El navegador quedó suscrito pero el servidor no guardó la suscripción:
         no se puede decir «activado» porque el envío no llegaría. */
      return 'error';
    }

    return 'subscribed';
  } catch {
    /* El permiso ya está concedido: un fallo aquí es de suscripción/red, no
       de permiso bloqueado. Se informa como error, no como bloqueo. */
    return 'error';
  }
}

/** Desactiva la suscripción en este navegador y en Supabase. */
export async function unsubscribeFromPush(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;

    const endpoint = subscription.endpoint;
    await callPublicRpc('push_unsubscribe', {
      p_endpoint: endpoint,
      p_visitor_id: getAnalyticsVisitorId(),
    });
    await subscription.unsubscribe();
  } catch {
    /* si algo falla, la suscripción local se queda como estaba */
  }
}

/** Marca de la invitación para no volver a mostrarla en un tiempo. */
const INVITE_KEY = 'mm_push_invite';
/** Horas que se oculta la invitación tras pulsar «Ahora no». */
export const INVITE_SNOOZE_HOURS = 72;

export function getInviteSnooze(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(INVITE_KEY);
    if (!raw) return null;
    const at = Number(raw);
    if (!Number.isFinite(at)) return null;
    const elapsed = Date.now() - at;
    if (elapsed > INVITE_SNOOZE_HOURS * 3600 * 1000) return null;
    return at;
  } catch {
    return null;
  }
}

export function snoozeInvite(): void {
  try {
    window.localStorage.setItem(INVITE_KEY, String(Date.now()));
  } catch {
    /* sin almacenamiento: se mostrará de nuevo la próxima visita */
  }
}

export function clearInviteSnooze(): void {
  try {
    window.localStorage.removeItem(INVITE_KEY);
  } catch {
    /* nada */
  }
}
