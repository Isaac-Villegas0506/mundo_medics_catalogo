'use client';

import React, { useRef, useState } from 'react';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import { SIZE_FILTERS, type SizeFilter } from '@/utils/catalogConstants';
import './advanced-filters-sheet.css';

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
 * Hoja inferior de filtros (Fase 15).
 *
 * Reproduce la referencia: tirador, título «Filtros», fila de seis tallas,
 * interruptor de disponibilidad y pie fijo con «Limpiar» / «Aplicar filtros».
 * Trabaja sobre un borrador local: los cambios solo llegan al catálogo al
 * pulsar «Aplicar filtros».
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
        className={`mmf-sheet-backdrop ${closing ? 'mm-out' : 'mm-in'}`}
        onClick={onClose}
      >
        <div
          className={`mmf-sheet mm-draggable ${closing ? 'mm-out-sheet' : 'mm-in-sheet'}`}
          style={{
            ['--mm-drag-y' as string]: `${dragY}px`,
            transition: settling ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          }}
          onClick={(event) => event.stopPropagation()}
        >
          {/* Tirador */}
          <div
            className="mmf-sheet-grab"
            onPointerDown={onDragStart}
            role="button"
            tabIndex={-1}
            aria-label="Desliza hacia abajo para cerrar los filtros"
            style={{ touchAction: 'none' }}
          >
            <span className="mmf-sheet-handle" />
          </div>

          {/* Encabezado */}
          <div className="mmf-sheet-head">
            <div className="min-w-0">
              <h2 id="advanced-filters-title" className="mmf-sheet-title">
                Filtros
              </h2>
              <p className="mmf-sheet-subtitle">Ajusta el catálogo a lo que necesitas.</p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar filtros"
              className="mmf-sheet-close"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Contenido desplazable */}
          <div className="mmf-sheet-body">
            <section aria-labelledby="size-filter-title">
              <div className="mmf-size-head">
                <h3 id="size-filter-title" className="mmf-size-title">
                  Talla
                </h3>
                <span className="mmf-size-optional">Opcional</span>
              </div>

              <div className="mmf-size-row" role="group" aria-label="Tallas">
                {SIZE_FILTERS.map((size) => {
                  const active = draftSizes.includes(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      className="mmf-size-btn"
                      onClick={() => toggleSize(size)}
                      aria-pressed={active}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="mmf-sheet-divider" />

            <section aria-labelledby="availability-filter-title">
              <h3 id="availability-filter-title" className="mmf-avail-title">
                Disponibilidad
              </h3>

              <button
                type="button"
                role="switch"
                aria-checked={draftAvailableOnly}
                onClick={() => setDraftAvailableOnly((current) => !current)}
                className="mmf-avail-card"
              >
                <span className="min-w-0 text-left">
                  <span className="mmf-avail-main">Solo productos disponibles</span>
                  <span className="mmf-avail-sub">
                    Oculta los artículos agotados o próximos.
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className="mmf-toggle"
                  data-on={draftAvailableOnly ? 'true' : 'false'}
                >
                  <span className="mmf-toggle-knob" />
                </span>
              </button>
            </section>
          </div>

          {/* Pie fijo */}
          <div className="mmf-sheet-footer">
            <button
              type="button"
              onClick={clearDraft}
              disabled={selectedCount === 0}
              className="mmf-sheet-clear"
            >
              Limpiar
            </button>

            <button
              type="button"
              onClick={() => onApply({ sizes: draftSizes, availableOnly: draftAvailableOnly })}
              className="mmf-sheet-apply"
            >
              Aplicar filtros
              {selectedCount > 0 && (
                <span className="mmf-sheet-badge">{selectedCount}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
