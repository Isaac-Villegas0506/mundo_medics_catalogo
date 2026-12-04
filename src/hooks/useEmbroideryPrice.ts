'use client';

import * as React from 'react';
import { getStoreSettings, invalidateSettingsCache } from '@/utils/settingsCache';
import { DEFAULT_EMBROIDERY_PRICE } from '@/utils/embroidery';

/**
 * Precio del bordado personalizado, leído de `settings.embroidery_price`.
 *
 * Usa la caché compartida de ajustes (5 min), igual que `useWhatsappNumber`,
 * para no repetir la consulta en cada tarjeta o modal.
 *
 * Si la clave no existe todavía (migración 011 sin aplicar) o el valor no es
 * numérico, devuelve el precio por defecto documentado en la migración. No
 * inventa un precio distinto: usa el mismo 5.00.
 */
export function useEmbroideryPrice(): number {
  const [price, setPrice] = React.useState<number>(DEFAULT_EMBROIDERY_PRICE);

  React.useEffect(() => {
    let active = true;

    const load = async (force = false) => {
      const settings = await getStoreSettings(force);
      const raw = settings.embroidery_price;
      const parsed = raw === undefined || raw === '' ? NaN : Number(raw);
      if (active) {
        setPrice(Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_EMBROIDERY_PRICE);
      }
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

  return price;
}
