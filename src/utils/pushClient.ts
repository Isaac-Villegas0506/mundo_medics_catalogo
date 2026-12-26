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
  | 'error'
  /** El navegador no pudo registrar el service worker. */
  | 'sw-unavailable'
  /** Falta la clave pública VAPID en el servidor. */
  | 'vapid-missing'
  /** El navegador creó la suscripción pero no se pudo guardar en Supabase. */
  | 'save-failed'
  /** Fallo de red al crear o guardar la suscripción. */
  | 'network-error'
  /** Ya existía una suscripción activa en este navegador. */
  | 'already';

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

  /* 0. ¿Ya hay una suscripción guardada en este navegador? */
  const existing = await getExistingSubscription();
  if (existing) {
    /* Ya suscrito: se asegura que el servidor la tenga y se confirma. */
    const json = existing.toJSON();
    if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
      const saved = await callPublicRpc('push_subscribe', {
        p_endpoint: json.endpoint,
        p_p256dh: json.keys.p256dh,
        p_auth: json.keys.auth,
        p_visitor_id: getAnalyticsVisitorId(),
        p_user_agent: navigator.userAgent.slice(0, 300),
      });
      if (!saved) return 'save-failed';
      return 'subscribed';
    }
  }

  /* 1. Permiso nativo del navegador (el único que existe). */
  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
  if (permission !== 'granted') {
    return permission === 'denied' ? 'denied' : 'default';
  }

  /* 2. Service worker. */
  const registration = await registerPushWorker();
  if (!registration) return 'sw-unavailable';

  /* 3. Clave pública VAPID del servidor. */
  const publicKey = await getVapidKey();
  if (!publicKey) return 'vapid-missing';

  /* 4. Suscripción push del navegador. */
  let subscription: PushSubscription;
  try {
    const current = await registration.pushManager.getSubscription();
    subscription = current ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  } catch {
    /* Fallo al crear la suscripción: red, VAPID mal formada o bloqueo del
       navegador. No es «permiso bloqueado» (ese caso ya se filtró antes). */
    return 'network-error';
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return 'network-error';

  /* 5. Guardar en Supabase mediante la RPC pública. */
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
    return 'save-failed';
  }

  return 'subscribed';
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

/**
 * Fase 56 — El modal de invitación se cerró porque el visitante siguió
 * deslizando (la invitación le interrumpía). Se recuerda solo para esta
 * pestaña: no se le vuelve a interrumpir hasta que abra una nueva.
 */
const INVITE_SESSION_KEY = 'mm_push_invite_scroll_dismissed';

export function markInviteDismissedByScroll(): void {
  try {
    window.sessionStorage.setItem(INVITE_SESSION_KEY, '1');
  } catch {
    /* sin almacenamiento: se respeta el estado en memoria */
  }
}

export function wasInviteDismissedByScroll(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(INVITE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}
