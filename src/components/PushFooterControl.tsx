'use client';

import React, { useEffect, useState } from 'react';
import {
  getExistingSubscription,
  getPermissionState,
  isPushSupported,
  registerPushWorker,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/utils/pushClient';

type Status = 'checking' | 'unsupported' | 'off' | 'on' | 'blocked';

/**
 * Fase 54 — Control del pie para activar o desactivar las notificaciones push
 * en cualquier momento (sin esperar a la invitación).
 */
export default function PushFooterControl() {
  const [status, setStatus] = useState<Status>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isPushSupported()) {
        if (!cancelled) setStatus('unsupported');
        return;
      }
      await registerPushWorker();
      const permission = getPermissionState();
      const existing = await getExistingSubscription();
      if (cancelled) return;
      if (existing && permission === 'granted') setStatus('on');
      else if (permission === 'denied') setStatus('blocked');
      else setStatus('off');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'checking' || status === 'unsupported') return null;

  const handleToggle = async () => {
    setBusy(true);
    if (status === 'on') {
      await unsubscribeFromPush();
      setStatus('off');
    } else {
      const result = await subscribeToPush();
      if (result === 'subscribed') setStatus('on');
      else if (result === 'denied') setStatus('blocked');
      else setStatus('off');
    }
    setBusy(false);
  };

  if (status === 'blocked') {
    return (
      <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
        Notificaciones bloqueadas por el navegador. Actívalas desde el candado de la barra de direcciones.
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy}
      className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] font-semibold text-ink-secondary transition-colors hover:bg-surface-hover disabled:opacity-60"
    >
      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
        {status === 'on' ? 'notifications_active' : 'notifications_off'}
      </span>
      {busy ? 'Un momento…' : status === 'on' ? 'Desactivar notificaciones' : 'Activar notificaciones'}
    </button>
  );
}
