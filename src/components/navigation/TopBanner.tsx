'use client';

import React, { useEffect, useState } from 'react';
import { getStoreSettings, invalidateSettingsCache } from '@/utils/settingsCache';

/**
 * Franja informativa superior.
 *
 * Va ENCIMA de la cabecera, en el flujo normal del documento (no es `fixed`):
 * así no tapa contenido ni provoca saltos de layout al aparecer.
 *
 * El texto y el encendido/apagado viven en `settings` (`banner_text`,
 * `banner_enabled`), editables desde el panel. No hay textos comerciales
 * inventados: si el dueño no escribe nada, el banner no se muestra.
 */
export default function TopBanner() {
  const [text, setText] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async (force = false) => {
      const settings = await getStoreSettings(force);
      if (!active) return;
      setText((settings.banner_text || '').trim());
      setEnabled(settings.banner_enabled === 'true');
      setReady(true);
    };

    load();

    const handleUpdate = () => {
      invalidateSettingsCache();
      load(true);
    };
    window.addEventListener('settingsUpdated', handleUpdate);
    return () => {
      active = false;
      window.removeEventListener('settingsUpdated', handleUpdate);
    };
  }, []);

  // Sin texto no hay banner, aunque esté activado: evita una franja vacía.
  if (!ready || !enabled || !text) return null;

  return (
    <div
      role="status"
      className="w-full bg-[#2460DB] px-4 py-2 text-center text-[12px] font-medium leading-snug text-white md:text-[13px]"
    >
      <p className="mx-auto max-w-3xl text-balance">{text}</p>
    </div>
  );
}
