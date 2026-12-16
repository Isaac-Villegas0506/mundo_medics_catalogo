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

/* Logos locales de universidad como respaldo cuando la BD no trae logo_url.
   Son los mismos recursos que usa la sección Universidades de Inicio. */
const LOCAL_UNI_LOGOS: Record<string, string> = {
  UTP: '/universities/utp.png',
  UCV: '/universities/ucv.png',
  USS: '/universities/uss.png',
  USAT: '/universities/usat.webp',
};

function localLogoFor(shortName: string | null | undefined): string | null {
  const key = (shortName || '').trim().toUpperCase();
  return LOCAL_UNI_LOGOS[key] ?? null;
}

const OPTION_BASE =
  'inline-flex min-h-11 items-center justify-center rounded-full border px-4 py-2 text-[15px] font-semibold leading-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]';
const OPTION_ON = 'border-[#2460DB] bg-[#2460DB] text-white';
const OPTION_OFF = 'border-[#E5EAF5] bg-white text-[#10244D] hover:bg-[#F0F4FC]';

function optionClass(active: boolean): string {
  return `${OPTION_BASE} ${active ? OPTION_ON : OPTION_OFF}`;
}

const SECTION_CLASS = 'border-b border-[#E8ECF4] py-5';
const SECTION_TITLE_CLASS = 'mb-3 text-base font-semibold text-[#10244D]';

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
 * Reproduce la referencia visual: tirador, título «Filtros», subtítulo, secciones
 * separadas por líneas finas y pie fijo con «Limpiar filtros» / «Aplicar filtros».
 * Todo se edita sobre un borrador local: el catálogo solo cambia al aplicar.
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
              <p className="mmf-sheet-subtitle">Encuentra exactamente lo que necesitas</p>
              <p
                className="mt-1.5 text-[13px] font-medium tabular-nums text-ink-muted"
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
              <section aria-label="Género" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Género</h3>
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
              <section aria-label="Talla" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Talla</h3>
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
              <section aria-label="Universidad" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Universidad</h3>
                <div role="group" aria-label="Universidad">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={optionClass(draft.universityId === '')}
                      aria-pressed={draft.universityId === ''}
                      onClick={() => setDraft((current) => ({ ...current, universityId: '' }))}
                    >
                      Todas
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {facets.universities.map((university) => {
                    const active = draft.universityId === university.id;
                    const logoSrc = university.logo_url || localLogoFor(university.short_name);
                    return (
                      <button
                        key={university.id}
                        type="button"
                        title={university.name}
                        aria-label={university.name}
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((current) => ({ ...current, universityId: university.id }))
                        }
                        className={[
                          'flex h-[68px] w-full items-center justify-center rounded-2xl border px-2 py-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]',
                          active
                            ? 'border-[#2460DB] bg-[#EAF0FF]'
                            : 'border-[#E5EAF5] bg-white hover:bg-[#F0F4FC]',
                        ].join(' ')}
                      >
                        {logoSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoSrc}
                            alt={university.short_name || university.name}
                            loading="lazy"
                            className="max-h-[44px] max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[13px] font-semibold text-[#10244D]">
                            {university.short_name || university.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  </div>
                </div>
              </section>
            )}

            {facets.careers.length > 0 && (
              <section aria-label="Carrera o especialidad" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Carrera o especialidad</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Carrera o especialidad">
                  <button
                    type="button"
                    className={optionClass(draft.careerId === '')}
                    aria-pressed={draft.careerId === ''}
                    onClick={() => setDraft((current) => ({ ...current, careerId: '' }))}
                  >
                    Todas
                  </button>
                  {facets.careers.map((career) => (
                    <button
                      key={career.id}
                      type="button"
                      className={optionClass(draft.careerId === career.id)}
                      aria-pressed={draft.careerId === career.id}
                      onClick={() =>
                        setDraft((current) => ({ ...current, careerId: career.id }))
                      }
                    >
                      {career.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {facets.personalizations.length > 0 && (
              <section aria-label="Personalización" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Personalización</h3>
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
              <section aria-label="Color" className={SECTION_CLASS}>
                <h3 className={SECTION_TITLE_CLASS}>Color</h3>
                <div
                  className="flex flex-wrap items-center gap-3"
                  role="group"
                  aria-label="Color"
                >
                  {facets.colors.map((color) => {
                    const active = draft.colors.includes(color.hex);
                    return (
                      <button
                        key={color.hex}
                        type="button"
                        title={color.name}
                        aria-label={color.name}
                        aria-pressed={active}
                        onClick={() => toggleColor(color.hex)}
                        className={[
                          'relative flex size-9 shrink-0 items-center justify-center rounded-full transition-shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]',
                          active ? 'ring-2 ring-[#2460DB] ring-offset-2' : 'ring-1 ring-[#DCE3F0]',
                        ].join(' ')}
                      >
                        <span
                          className="block size-full rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: color.hex }}
                          aria-hidden="true"
                        />
                        {active && (
                          <span
                            className="material-symbols-outlined pointer-events-none absolute text-[18px] leading-none text-white"
                            style={{ fontVariationSettings: "'wght' 600" }}
                            aria-hidden="true"
                          >
                            check
                          </span>
                        )}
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
