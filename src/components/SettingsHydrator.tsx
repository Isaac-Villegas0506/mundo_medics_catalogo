'use client';

import { useState } from 'react';
import { seedSettingsCache, type StoreSettings } from '@/utils/settingsCache';

/**
 * Componente mínimo que siembra la caché en memoria del navegador con los
 * ajustes recibidos por SSR antes de que monten `useWhatsappNumber` u otros hooks.
 * No renderiza nodos DOM ni afecta el SSR entre peticiones.
 */
export default function SettingsHydrator({ settings }: { settings?: StoreSettings }) {
  useState(() => {
    if (typeof window !== 'undefined' && settings) {
      seedSettingsCache(settings);
    }
    return null;
  });

  return null;
}
