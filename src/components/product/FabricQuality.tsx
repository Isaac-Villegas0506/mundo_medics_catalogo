import React from 'react';

/**
 * Fase 46 — Calidad de tela del producto.
 *
 * Bloque compartido entre la vista rápida (modal) y la ficha completa. Muestra
 * el `material` del producto como una etiqueta destacada («Calidad de tela:
 * Antifluido») y, si existe, los cuidados de la prenda debajo.
 *
 * Si el producto no tiene material ni cuidados, no pinta nada.
 */
export default function FabricQuality({
  material,
  careInstructions,
  variant = 'modal',
}: {
  material?: string | null;
  careInstructions?: string | null;
  variant?: 'modal' | 'detail';
}) {
  const fabric = (material || '').trim();
  const care = (careInstructions || '').trim();
  if (!fabric && !care) return null;

  const compact = variant === 'modal';

  return (
    <div
      className={
        compact
          ? 'mb-5 border-t border-line-subtle pt-4 md:mb-4 dark:border-zinc-800'
          : 'mb-6 rounded-2xl border border-line bg-surface-subtle p-4 md:p-5'
      }
    >
      {fabric && (
        <div className={compact ? 'flex flex-wrap items-center gap-2' : 'flex flex-wrap items-center gap-2.5'}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full bg-[#EAF0FF] font-semibold leading-none text-[#245ED6] dark:bg-zinc-800 dark:text-zinc-100 ${
              compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-[12px]'
            }`}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontVariationSettings: "'FILL' 1, 'wght' 400", fontSize: compact ? 14 : 16 }}
              aria-hidden="true"
            >
              checkroom
            </span>
            Calidad de tela: {fabric}
          </span>
        </div>
      )}

      {care && (
        <div className={fabric ? 'mt-3' : ''}>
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
