'use client';

import React, { useRef, useState } from 'react';
import FilterChip from '@/components/catalog/FilterChip';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import { SIZE_FILTERS, type SizeFilter } from '@/utils/catalogConstants';

export interface AdvancedFilterValues {
  sizes: SizeFilter[];
  availableOnly: boolean;
}

interface AdvancedFiltersSheetProps extends AdvancedFilterValues {
  closing?: boolean;
  onApply: (values: AdvancedFilterValues) => void;
  onClose: () => void;
}

/**
 * Hoja inferior de filtros adicionales. Trabaja sobre un borrador local:
 * los cambios solo llegan al catálogo al pulsar «Aplicar filtros».
 */
export default function AdvancedFiltersSheet({
  sizes,
  availableOnly,
  closing = false,
  onApply,
  onClose,
}: AdvancedFiltersSheetProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [draftSizes, setDraftSizes] = useState<SizeFilter[]>(sizes);
  const [draftAvailableOnly, setDraftAvailableOnly] = useState(availableOnly);

  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });
  const { dragY, settling, onDragStart } = useDragToClose({
    onClose,
    distanceThreshold: 72,
    velocityThreshold: 0.32,
  });

  const selectedCount = draftSizes.length + (draftAvailableOnly ? 1 : 0);

  const toggleSize = (size: SizeFilter) => {
    setDraftSizes((current) =>
      current.includes(size)
        ? current.filter((value) => value !== size)
        : SIZE_FILTERS.filter((value) => value === size || current.includes(value))
    );
  };

  const clearDraft = () => {
    setDraftSizes([]);
    setDraftAvailableOnly(false);
  };

  return (
    <dialog
      {...dialogProps}
      aria-labelledby="advanced-filters-title"
      className="fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        className={`flex h-full w-full items-end justify-center bg-black/45 md:items-center md:p-6 ${
          closing ? 'mm-out' : 'mm-in'
        }`}
        onClick={onClose}
      >
        <div
          className={`mm-draggable flex max-h-[88dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl md:max-h-[min(78dvh,720px)] md:rounded-2xl ${
            closing ? 'mm-out-sheet' : 'mm-in-sheet'
          }`}
          style={{
            ['--mm-drag-y' as string]: `${dragY}px`,
            transition: settling ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <div
            className="flex h-8 w-full shrink-0 cursor-grab select-none items-center justify-center active:cursor-grabbing md:hidden"
            onPointerDown={onDragStart}
            role="button"
            tabIndex={-1}
            aria-label="Desliza hacia abajo para cerrar los filtros"
            style={{ touchAction: 'none' }}
          >
            <span className="h-1.5 w-10 rounded-full bg-line-strong dark:bg-zinc-700" />
          </div>

          <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-4 pt-2 md:pt-5">
            <div>
              <h2 id="advanced-filters-title" className="text-balance text-2xl font-semibold text-ink">
                Filtros
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                Ajusta el catálogo a lo que necesitas.
              </p>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar filtros"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-90"
            >
              <span className="material-symbols-outlined text-[19px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
            <section aria-labelledby="size-filter-title" className="border-t border-line/80 py-5">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 id="size-filter-title" className="text-[12px] font-semibold text-ink">
                  Talla
                </h3>
                <span className="text-[11px] text-ink-subtle">
                  {draftSizes.length > 0 ? `${draftSizes.length} seleccionada${draftSizes.length === 1 ? '' : 's'}` : 'Opcional'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {SIZE_FILTERS.map((size) => {
                  const active = draftSizes.includes(size);
                  return (
                    <FilterChip
                      key={size}
                      active={active}
                      onClick={() => toggleSize(size)}
                      className="min-w-[52px]"
                    >
                      {size}
                    </FilterChip>
                  );
                })}
              </div>
            </section>

            <section aria-labelledby="availability-filter-title" className="border-t border-line/80 py-5">
              <h3 id="availability-filter-title" className="mb-3 text-[12px] font-semibold text-ink">
                Disponibilidad
              </h3>

              <button
                type="button"
                role="switch"
                aria-checked={draftAvailableOnly}
                onClick={() => setDraftAvailableOnly((current) => !current)}
                className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-colors ${
                  draftAvailableOnly
                    ? 'border-ink/15 bg-surface-subtle dark:border-white/15 dark:bg-zinc-800'
                    : 'border-line bg-surface hover:bg-surface-subtle dark:border-white/10 dark:bg-zinc-900 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-ink">
                    Solo productos disponibles
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-ink-muted">
                    Oculta los artículos agotados o próximos.
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className={`relative flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    draftAvailableOnly ? 'bg-ink dark:bg-white' : 'bg-line-strong dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute left-0.5 size-6 rounded-full bg-white shadow-sm transition-transform duration-200 dark:bg-zinc-900 ${
                      draftAvailableOnly ? 'translate-x-[22px] dark:bg-zinc-900' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </section>
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-line px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
            <button
              type="button"
              onClick={clearDraft}
              disabled={selectedCount === 0}
              className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Limpiar
            </button>

            <button
              type="button"
              onClick={() => onApply({ sizes: draftSizes, availableOnly: draftAvailableOnly })}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[0.99] dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Aplicar filtros
              {selectedCount > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-white/15 text-[10px] font-bold dark:bg-zinc-900/10">
                  {selectedCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
