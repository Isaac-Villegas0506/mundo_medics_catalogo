'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import type { Product } from '@/types/product';
import {
  DEFAULT_CATEGORY_FILTERS,
  PERSONALIZATION_OPTIONS,
  countActiveCategoryFilters,
  filterCategoryProducts,
  type CategoryCatalogFilters,
  type CategoryFilterFacets,
} from '@/utils/categoryCatalog';
import './category-filters-sheet.css';

const OPTION_BASE =
  'min-h-11 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]';
const OPTION_ON = 'border-[#2460DB] bg-[#2460DB] text-white';
const OPTION_OFF = 'border-[#E5EAF5] bg-white text-[#465775] hover:bg-[#F0F4FC]';

function optionClass(active: boolean): string {
  return `${OPTION_BASE} ${active ? OPTION_ON : OPTION_OFF}`;
}

interface CategoryFiltersSheetProps {
  title: string;
  filters: CategoryCatalogFilters;
  facets: CategoryFilterFacets;
  products: Product[];
  closing?: boolean;
  onApply: (filters: CategoryCatalogFilters) => void;
  onClose: () => void;
}

/**
 * Hoja inferior de filtros del catálogo de una categoría.
 *
 * Reutiliza el armazón visual de la antigua hoja de filtros (tirador, cabecera,
 * cuerpo desplazable y pie fijo). Todo se edita sobre un borrador local: el
 * catálogo solo cambia al pulsar «Aplicar filtros».
 */
export default function CategoryFiltersSheet({
  title,
  filters,
  facets,
  products,
  closing = false,
  onApply,
  onClose,
}: CategoryFiltersSheetProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<CategoryCatalogFilters>(() => ({
    ...filters,
    sizes: [...filters.sizes],
    colors: [...filters.colors],
  }));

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

  const activeCount = countActiveCategoryFilters(draft);
  const resultCount = useMemo(
    () => filterCategoryProducts(products, draft).length,
    [products, draft]
  );

  const toggleSize = (size: string) => {
    setDraft((current) => ({
      ...current,
      sizes: current.sizes.includes(size)
        ? current.sizes.filter((value) => value !== size)
        : [...current.sizes, size],
    }));
  };

  const toggleColor = (hex: string) => {
    setDraft((current) => ({
      ...current,
      colors: current.colors.includes(hex)
        ? current.colors.filter((value) => value !== hex)
        : [...current.colors, hex],
    }));
  };

  const clearDraft = () => {
    setDraft((current) => ({
      ...DEFAULT_CATEGORY_FILTERS,
      sizes: [],
      colors: [],
      sort: current.sort,
    }));
  };

  return (
    <dialog
      {...dialogProps}
      aria-labelledby="category-filters-title"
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

          <div className="mmf-sheet-head">
            <div className="min-w-0">
              <h2 id="category-filters-title" className="mmf-sheet-title">
                Filtros
              </h2>
              <p className="mmf-sheet-subtitle">
                {title}. Combina los filtros que necesites.
              </p>
              <p
                className="mt-2 text-sm font-medium text-ink-secondary"
                role="status"
                aria-live="polite"
              >
                {resultCount} producto{resultCount === 1 ? '' : 's'} encontrado
                {resultCount === 1 ? '' : 's'}
              </p>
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

          <div className="mmf-sheet-body">
            {facets.genders.length > 0 && (
              <section aria-label="Género" className="border-b border-[#E8ECF4] py-5">
                <h3 className="mb-3 text-base font-semibold text-ink">Género</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Género">
                  {(['Todos', ...facets.genders] as const).map((gender) => (
                    <button
                      key={gender}
                      type="button"
                      className={optionClass(draft.gender === gender)}
                      aria-pressed={draft.gender === gender}
                      onClick={() => setDraft((current) => ({ ...current, gender }))}
                    >
                      {gender}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {facets.sizes.length > 0 && (
              <section aria-label="Talla" className="border-b border-[#E8ECF4] py-5">
                <h3 className="mb-3 text-base font-semibold text-ink">Talla</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Talla">
                  <button
                    type="button"
                    className={optionClass(draft.sizes.length === 0)}
                    aria-pressed={draft.sizes.length === 0}
                    onClick={() => setDraft((current) => ({ ...current, sizes: [] }))}
                  >
                    Todas
                  </button>
                  {facets.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={optionClass(draft.sizes.includes(size))}
                      aria-pressed={draft.sizes.includes(size)}
                      onClick={() => toggleSize(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {facets.universities.length > 0 && (
              <section aria-label="Universidad" className="border-b border-[#E8ECF4] py-5">
                <h3 className="mb-3 text-base font-semibold text-ink">Universidad</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Universidad">
                  <button
                    type="button"
                    className={optionClass(draft.universityId === '')}
                    aria-pressed={draft.universityId === ''}
                    onClick={() => setDraft((current) => ({ ...current, universityId: '' }))}
                  >
                    Todas
                  </button>
                  {facets.universities.map((university) => (
                    <button
                      key={university.id}
                      type="button"
                      title={university.name}
                      className={optionClass(draft.universityId === university.id)}
                      aria-pressed={draft.universityId === university.id}
                      onClick={() =>
                        setDraft((current) => ({ ...current, universityId: university.id }))
                      }
                    >
                      {university.short_name || university.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {facets.careers.length > 0 && (
              <section aria-label="Carrera o especialidad" className="border-b border-[#E8ECF4] py-5">
                <label
                  htmlFor="category-career-filter"
                  className="mb-3 block text-base font-semibold text-ink"
                >
                  Carrera o especialidad
                </label>
                <select
                  id="category-career-filter"
                  value={draft.careerId}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, careerId: event.target.value }))
                  }
                  className="min-h-11 w-full rounded-xl border border-[#E5EAF5] bg-white px-3 py-2 text-sm font-medium text-[#10244D] outline-none transition-colors focus:border-[#2460DB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]"
                >
                  <option value="">Todas las carreras</option>
                  {facets.careers.map((career) => (
                    <option key={career.id} value={career.id}>
                      {career.name}
                    </option>
                  ))}
                </select>
              </section>
            )}

            {facets.personalizations.length > 0 && (
              <section aria-label="Personalización" className="border-b border-[#E8ECF4] py-5">
                <h3 className="mb-3 text-base font-semibold text-ink">Personalización</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Personalización">
                  {PERSONALIZATION_OPTIONS.filter(
                    (option) =>
                      option.value === 'todos' ||
                      facets.personalizations.some((item) => item.value === option.value)
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={optionClass(draft.personalization === option.value)}
                      aria-pressed={draft.personalization === option.value}
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          personalization: option.value,
                        }))
                      }
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {facets.colors.length > 0 && (
              <section aria-label="Color" className="border-b border-[#E8ECF4] py-5">
                <h3 className="mb-3 text-base font-semibold text-ink">Color</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Color">
                  <button
                    type="button"
                    className={optionClass(draft.colors.length === 0)}
                    aria-pressed={draft.colors.length === 0}
                    onClick={() => setDraft((current) => ({ ...current, colors: [] }))}
                  >
                    Todos
                  </button>
                  {facets.colors.map((color) => {
                    const active = draft.colors.includes(color.hex);
                    return (
                      <button
                        key={color.hex}
                        type="button"
                        className={`${OPTION_BASE} flex items-center gap-2 ${
                          active ? OPTION_ON : OPTION_OFF
                        }`}
                        aria-pressed={active}
                        onClick={() => toggleColor(color.hex)}
                      >
                        <span
                          className="size-5 shrink-0 rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: color.hex }}
                          aria-hidden="true"
                        />
                        {color.name}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {facets.hasUnavailable && (
              <section aria-labelledby="category-availability-title">
                <h3 id="category-availability-title" className="mmf-avail-title">
                  Disponibilidad
                </h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.availableOnly}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      availableOnly: !current.availableOnly,
                    }))
                  }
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
                    data-on={draft.availableOnly ? 'true' : 'false'}
                  >
                    <span className="mmf-toggle-knob" />
                  </span>
                </button>
              </section>
            )}
          </div>

          <div className="mmf-sheet-footer">
            <button
              type="button"
              onClick={clearDraft}
              disabled={activeCount === 0}
              className="mmf-sheet-clear"
            >
              Limpiar filtros
            </button>

            <button
              type="button"
              onClick={() => onApply(draft)}
              className="mmf-sheet-apply"
            >
              Aplicar filtros
              {activeCount > 0 && <span className="mmf-sheet-badge">{activeCount}</span>}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
