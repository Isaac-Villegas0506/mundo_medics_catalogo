import React from 'react';
import { productMaterials } from '@/utils/materials';

/**
 * Fase 46 / Fase 51 — Calidad de tela del producto.
 *
 * Bloque compartido entre la vista rápida (modal) y la ficha completa. Muestra
 * las calidades de tela del producto como etiquetas («Antifluido», «Drill»…)
 * y, si existe, los cuidados de la prenda debajo.
 *
 * Si el producto no tiene material ni cuidados, no pinta nada.
 */
export default function FabricQuality({
  material,
  materials,
  careInstructions,
  variant = 'modal',
}: {
  material?: string | null;
  materials?: string[] | null;
  careInstructions?: string | null;
  variant?: 'modal' | 'detail';
}) {
  const fabrics = productMaterials({ materials, material });
  const care = (careInstructions || '').trim();
  if (fabrics.length === 0 && !care) return null;

  const compact = variant === 'modal';

  return (
    <div
      className={
        compact
          ? 'mb-5 border-t border-line-subtle pt-4 md:mb-4 dark:border-zinc-800'
          : 'mb-6 rounded-2xl border border-line bg-surface-subtle p-4 md:p-5'
      }
    >
      {fabrics.length > 0 && (
        <div className={compact ? 'flex flex-wrap items-center gap-2' : 'flex flex-wrap items-center gap-2.5'}>
          <span
            className={`inline-flex items-center gap-1.5 font-semibold leading-none text-ink-muted dark:text-zinc-400 ${
              compact ? 'text-[11px]' : 'text-[12px]'
            }`}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontVariationSettings: "'FILL' 1, 'wght' 400", fontSize: compact ? 14 : 16 }}
              aria-hidden="true"
            >
              checkroom
            </span>
            Calidad de tela:
          </span>
          {fabrics.map((fabric) => (
            <span
              key={fabric}
              className={`inline-flex items-center rounded-full bg-[#EAF0FF] font-semibold leading-none text-[#245ED6] dark:bg-zinc-800 dark:text-zinc-100 ${
                compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-[12px]'
              }`}
            >
              {fabric}
            </span>
          ))}
        </div>
      )}

      {care && (
        <div className={fabrics.length > 0 ? 'mt-3' : ''}>
          <p
            className={`font-semibold text-ink dark:text-zinc-200 ${
              compact ? 'text-[11px]' : 'text-sm'
            }`}
          >
            Cuidados de la prenda
          </p>
          <p
            className={`mt-1 leading-relaxed text-ink-secondary dark:text-zinc-400 ${
              compact ? 'text-xs' : 'text-xs'
            }`}
          >
            {care}
          </p>
        </div>
      )}
    </div>
  );
}
