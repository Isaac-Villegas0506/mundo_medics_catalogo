'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  clearInviteSnooze,
  getExistingSubscription,
  getInviteSnooze,
  getPermissionState,
  isPushSupported,
  registerPushWorker,
  snoozeInvite,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/utils/pushClient';

type View = 'hidden' | 'invite' | 'blocked' | 'subscribed' | 'error';

/**
 * Fase 54 — Modal pequeño que invita a activar las notificaciones push.
 *
 * El permiso real lo pide el navegador (Notification.requestPermission()).
 * Aquí solo se explica, se invita y se muestra el resultado. Control de
 * frecuencia: si el usuario pulsa «Ahora no» se oculta 72 h; si ya está
 * suscrito o el navegador no soporta push, no se vuelve a invitar.
 */
export default function PushInviteModal() {
  const [view, setView] = useState<View>('hidden');
  const [busy, setBusy] = useState(false);
  const [errorDetail, setErrorDetail] = useState('');

  const decide = useCallback(async () => {
    if (!isPushSupported()) {
      setView('hidden');
      return;
    }

    /* Ya suscrito: no invitar nunca. */
    await registerPushWorker();
    const existing = await getExistingSubscription();
    if (existing) {
      const permission = getPermissionState();
      if (permission === 'granted') {
        setView('hidden');
        return;
      }
    }

    const permission = getPermissionState();
    if (permission === 'denied') {
      /* Permiso bloqueado: no invitar de nuevo automáticamente. */
      setView('hidden');
      return;
    }

    /* Con permiso concedido pero sin suscripción, sí hay que invitar: el
       visitante dio el permiso pero el envío quedó a medias (p. ej. fallo de
       red), y debe poder terminar de activarlas. */

    /* Invitación: respeta la pausa de «Ahora no». */
    if (getInviteSnooze()) {
      setView('hidden');
      return;
    }

    setView('invite');
  }, []);

  useEffect(() => {
    /* Pequeño retraso para no competir con la carga inicial del catálogo. */
    const timer = setTimeout(() => {
      void decide();
    }, 3500);
    return () => clearTimeout(timer);
  }, [decide]);

  const handleActivate = async () => {
    setBusy(true);
    const result = await subscribeToPush();
    setBusy(false);
    if (result === 'subscribed') {
      clearInviteSnooze();
      setView('subscribed');
      setTimeout(() => setView('hidden'), 3200);
      return;
    }
    if (result === 'denied') {
      setView('blocked');
      return;
    }
    if (result === 'unsupported') {
      setErrorDetail('Tu navegador no permite notificaciones push. Prueba con Chrome, Edge, Firefox o Safari actualizados.');
      setView('error');
      return;
    }
    if (result === 'sw-unavailable') {
      setErrorDetail('El navegador no pudo registrar el servicio de notificaciones. Recarga la página e inténtalo de nuevo.');
      setView('error');
      return;
    }
    if (result === 'vapid-missing') {
      setErrorDetail('Las notificaciones no están configuradas en el servidor (falta la clave VAPID).');
      setView('error');
      return;
    }
    if (result === 'save-failed') {
      setErrorDetail('Se concedió el permiso, pero no se pudo guardar la suscripción en el servidor. Inténtalo de nuevo en unos minutos.');
      setView('error');
      return;
    }
    if (result === 'network-error') {
      setErrorDetail('No se pudo conectar con el servicio de notificaciones. Revisa tu conexión e inténtalo de nuevo.');
      setView('error');
      return;
    }
    setErrorDetail('No se pudieron activar las notificaciones. Inténtalo de nuevo en unos segundos.');
    setView('error');
  };

  const handleLater = () => {
    snoozeInvite();
    setView('hidden');
  };

  const handleDeactivate = async () => {
    setBusy(true);
    await unsubscribeFromPush();
    setBusy(false);
    setView('hidden');
  };

  if (view === 'hidden') return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="push-invite-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleLater();
      }}
    >
      <div className="mm-in-sheet w-full max-w-[360px] overflow-hidden rounded-[24px] border border-line/70 bg-surface shadow-[0_24px_70px_rgba(0,0,0,0.18)] dark:border-white/10 dark:bg-zinc-900">
        {/* Cabecera ilustrada */}
        <div className="relative flex justify-center bg-[#EAF0FF] px-5 pb-4 pt-6 dark:bg-zinc-800">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-[0_8px_24px_rgba(36,96,219,0.18)] dark:bg-zinc-900">
            <span
              className="material-symbols-outlined text-[30px] text-[#245ED6] dark:text-zinc-100"
              style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
              aria-hidden="true"
            >
              notifications_active
            </span>
          </div>
          <button
            type="button"
            onClick={handleLater}
            aria-label="Cerrar invitación"
            className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-white/80 dark:text-zinc-400"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="px-5 pb-5 pt-4 text-center">
          {view === 'invite' && (
            <>
              <h2
                id="push-invite-title"
                className="text-balance text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink dark:text-zinc-100"
              >
                ¡No te pierdas nuestras novedades!
              </h2>
              <p className="mt-2 text-pretty text-[13px] leading-relaxed text-ink-secondary dark:text-zinc-400">
                Activa las notificaciones de Mundo Medic&apos;s y sé de los primeros en
                enterarte de nuevos productos, promociones exclusivas y descuentos especiales.
              </p>

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleActivate()}
                  disabled={busy}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#2460DB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    notifications
                  </span>
                  {busy ? 'Activando…' : 'Activar notificaciones'}
                </button>
                <button
                  type="button"
                  onClick={handleLater}
                  className="min-h-10 rounded-xl px-4 py-2 text-[13px] font-semibold text-ink-muted transition-colors hover:bg-surface-hover dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  Ahora no
                </button>
              </div>
            </>
          )}

          {view === 'blocked' && (
            <>
              <h2
                id="push-invite-title"
                className="text-balance text-[16px] font-semibold leading-snug text-ink dark:text-zinc-100"
              >
                Tu navegador bloqueó las notificaciones
              </h2>
              <p className="mt-2 text-pretty text-[12px] leading-relaxed text-ink-secondary dark:text-zinc-400">
                Para activarlas, abre el candado o la configuración del sitio en la barra
                de direcciones y permite «Notificaciones». Después podrás activarlas aquí.
              </p>
              <button
                type="button"
                onClick={() => setView('hidden')}
                className="mt-4 min-h-10 w-full rounded-xl bg-[#2460DB] px-4 py-2.5 text-sm font-semibold text-white"
              >
                Entendido
              </button>
            </>
          )}

          {view === 'subscribed' && (
            <>
              <div className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-[#EAF7F1]">
                <span className="material-symbols-outlined text-[22px] text-[#16A36A]" aria-hidden="true">
                  check
                </span>
              </div>
              <h2
                id="push-invite-title"
                className="text-[16px] font-semibold text-ink dark:text-zinc-100"
              >
                Notificaciones activadas
              </h2>
              <p className="mt-1.5 text-[12px] text-ink-secondary dark:text-zinc-400">
                Te avisaremos de nuevos productos y promociones.
              </p>
              <button
                type="button"
                onClick={() => void handleDeactivate()}
                disabled={busy}
                className="mt-4 min-h-10 w-full rounded-xl border border-line px-4 py-2 text-[12px] font-semibold text-ink-muted"
              >
                Desactivar notificaciones
              </button>
            </>
          )}

          {view === 'error' && (
            <>
              <h2
                id="push-invite-title"
                className="text-[16px] font-semibold text-ink dark:text-zinc-100"
              >
                No se pudieron activar
              </h2>
              <p className="mt-2 text-pretty text-[12px] text-ink-secondary dark:text-zinc-400">
                {errorDetail || 'Inténtalo de nuevo en unos segundos o más tarde.'}
              </p>
              <button
                type="button"
                onClick={() => setView('hidden')}
                className="mt-4 min-h-10 w-full rounded-xl bg-[#2460DB] px-4 py-2.5 text-sm font-semibold text-white"
              >
                Cerrar
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
