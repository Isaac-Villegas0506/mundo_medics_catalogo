'use client';

import React, { useEffect, useRef, useState } from 'react';
import { GENDER_FILTERS, type GenderFilter } from '@/utils/catalogConstants';
import './catalog-filters.css';

export interface CatalogUniversity {
  id: string;
  name: string;
  short_name: string | null;
  logo_url?: string | null;
}

export type CatalogSortKey = 'destacados' | 'nombre-az' | 'nombre-za';
export type CatalogViewMode = 'grid' | 'list';

export const CATALOG_SORT_OPTIONS: { key: CatalogSortKey; label: string }[] = [
  { key: 'destacados', label: 'Destacados' },
  { key: 'nombre-az', label: 'Nombre (A–Z)' },
  { key: 'nombre-za', label: 'Nombre (Z–A)' },
];

interface CatalogFiltersProps {
  activeGender: GenderFilter;
  universities?: CatalogUniversity[];
  activeUniversity?: string;
  availableOnly?: boolean;
  sortBy: CatalogSortKey;
  viewMode: CatalogViewMode;
  onGenderChange: (gender: GenderFilter) => void;
  onUniversityChange?: (universityId: string) => void;
  onAvailableOnlyChange?: (only: boolean) => void;
  onSortChange: (sort: CatalogSortKey) => void;
  onViewChange: (view: CatalogViewMode) => void;
}

/* Logos locales de universidad (Fase 12) como respaldo cuando la BD no trae
   logo_url. Se indexan por nombre corto. */
const LOCAL_UNI_LOGOS: Record<string, string> = {
  UTP: '/universities/utp.png',
  UCV: '/universities/ucv.png',
  USS: '/universities/uss.png',
  USAT: '/universities/usat.webp',
};

function localLogoFor(uni: CatalogUniversity): string | null {
  const key = (uni.short_name || '').trim().toUpperCase();
  return LOCAL_UNI_LOGOS[key] ?? null;
}

/* ── Iconos lineales (trazo 2.3–2.5) ─────────────────────────────────── */
function Grid2X2Icon({ className = '', strokeWidth = 2.4 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />
    </svg>
  );
}

function GraduationCapIcon({ className = '', strokeWidth = 2.3 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
      <path d="M22 10v6" />
      <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
    </svg>
  );
}

function FilterIcon({ className = '', strokeWidth = 2.3 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 3H2l8 9.46V19l4 2v-8.54z" />
    </svg>
  );
}

function ChevronUpIcon({
  className = '',
  strokeWidth = 2.5,
  ...rest
}: { className?: string; strokeWidth?: number } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

function ChevronDownIcon({
  className = '',
  strokeWidth = 2.3,
  ...rest
}: { className?: string; strokeWidth?: number } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function ArrowRightIcon({ className = '', strokeWidth = 2.3 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function ArrowDownUpIcon({ className = '', strokeWidth = 2.3 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3 16 4 4 4-4M7 20V4M21 8l-4-4-4 4M17 4v16" />
    </svg>
  );
}

function ListIcon({ className = '', strokeWidth = 2.3 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}

/**
 * Contenedor plegable con animación de altura (Fase 18).
 *
 * Mantiene el contenido montado y anima `grid-template-rows` de 0fr a 1fr,
 * así el panel crece y se encoge con suavidad en vez de aparecer de golpe.
 * Cuando está cerrado queda `inert` para que el teclado no entre en él.
 */
function Collapse({
  open,
  id,
  className = '',
  role,
  ariaLabel,
  children,
}: {
  open: boolean;
  id?: string;
  className?: string;
  role?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      id={id}
      className="mmf-collapse"
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
      inert={!open ? true : undefined}
    >
      <div className="mmf-collapse-inner">
        <div className={className} role={role} aria-label={ariaLabel}>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Bloque de filtros de Inicio.
 *
 * El panel de Categorías y el botón de tallas se retiraron de Inicio: las
 * categorías ahora viven en la pestaña Categorías y las tallas en el catálogo
 * de cada categoría. Aquí quedan Universidades, Género y Disponibilidad, más
 * el orden y la vista de productos.
 */
export default function CatalogFilters({
  activeGender,
  universities = [],
  activeUniversity = '',
  availableOnly = false,
  sortBy,
  viewMode,
  onGenderChange,
  onUniversityChange,
  onAvailableOnlyChange,
  onSortChange,
  onViewChange,
}: CatalogFiltersProps) {
  const [universityOpen, setUniversityOpen] = useState(true);
  const [genderOpen, setGenderOpen] = useState(true);
  const [availabilityOpen, setAvailabilityOpen] = useState(true);
  const [uniPanelOpen, setUniPanelOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onDocPointer = (event: MouseEvent | TouchEvent) => {
      if (!sortWrapRef.current?.contains(event.target as Node)) setSortMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSortMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocPointer);
    document.addEventListener('touchstart', onDocPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocPointer);
      document.removeEventListener('touchstart', onDocPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [sortMenuOpen]);

  const selectUniversity = (id: string) => {
    onUniversityChange?.(id);
    setUniPanelOpen(false);
  };

  const activeSortLabel =
    CATALOG_SORT_OPTIONS.find((option) => option.key === sortBy)?.label ?? 'Destacados';

  return (
    <section aria-label="Filtros del catálogo" className="mmf-root">
      {/* ── 1. Universidades ──────────────────────────────────────────── */}
      {universities.length > 0 && onUniversityChange && (
        <div className="mmf-panel">
          <button
            type="button"
            className="mmf-head"
            onClick={() => setUniversityOpen((open) => !open)}
            aria-expanded={universityOpen}
            aria-controls="catalog-university-panel"
          >
            <span className="mmf-head-left">
              <GraduationCapIcon className="mmf-icon size-[clamp(22px,4.2vw,29px)]" />
              <span className="mmf-title">Universidades</span>
            </span>
            <ChevronUpIcon
              className="mmf-chevron size-[clamp(18px,3.4vw,23px)]"
              data-open={universityOpen ? 'true' : 'false'}
              strokeWidth={2.5}
            />
          </button>

          <Collapse open={universityOpen} id="catalog-university-panel" className="mmf-unis" role="group" ariaLabel="Universidades">
              {universities.map((uni) => {
                const active = activeUniversity === uni.id;
                const logoSrc = uni.logo_url || localLogoFor(uni);
                return (
                  <button
                    key={uni.id}
                    type="button"
                    className="mmf-uni"
                    onClick={() => selectUniversity(active ? '' : uni.id)}
                    aria-label={uni.short_name || uni.name}
                    aria-pressed={active}
                  >
                    {logoSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoSrc}
                        alt={uni.short_name || uni.name}
                        loading="lazy"
                      />
                    ) : (
                      <span className="mmf-uni-fallback">{uni.short_name || uni.name}</span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                className="mmf-ver"
                onClick={() => setUniPanelOpen((open) => !open)}
                aria-expanded={uniPanelOpen}
                aria-controls="catalog-university-list"
              >
                Ver todas
                <ArrowRightIcon className="mmf-ver-icon size-[clamp(13px,2.5vw,17px)]" />
              </button>
          </Collapse>

          <Collapse open={universityOpen && uniPanelOpen} id="catalog-university-list" className="mmf-uni-panel">
            <button
              type="button"
              className="mmf-uni-chip"
              onClick={() => selectUniversity('')}
              aria-pressed={!activeUniversity}
            >
              Todas
            </button>
            {universities.map((uni) => (
              <button
                key={`chip-${uni.id}`}
                type="button"
                className="mmf-uni-chip"
                onClick={() => selectUniversity(uni.id)}
                aria-pressed={activeUniversity === uni.id}
              >
                {uni.short_name || uni.name}
              </button>
            ))}
          </Collapse>
        </div>
      )}

      {/* ── 2. Género ─────────────────────────────────────────────────── */}
      <div className="mmf-panel">
        <button
          type="button"
          className="mmf-head"
          onClick={() => setGenderOpen((open) => !open)}
          aria-expanded={genderOpen}
          aria-controls="catalog-gender-panel"
        >
          <span className="mmf-head-left">
            <FilterIcon className="mmf-icon size-[clamp(21px,4vw,27px)]" />
            <span className="mmf-title">Género</span>
          </span>
          <ChevronUpIcon
            className="mmf-chevron size-[clamp(18px,3.4vw,23px)]"
            data-open={genderOpen ? 'true' : 'false'}
            strokeWidth={2.5}
          />
        </button>

        <Collapse open={genderOpen} id="catalog-gender-panel" className="mmf-pills" role="group" ariaLabel="Género">
          {GENDER_FILTERS.map((gender) => (
            <button
              key={gender}
              type="button"
              className="mmf-pill"
              onClick={() => onGenderChange(gender)}
              aria-pressed={gender === activeGender}
            >
              {gender}
            </button>
          ))}
        </Collapse>
      </div>

      {/* ── 3. Disponibilidad ─────────────────────────────────────────── */}
      {onAvailableOnlyChange && (
        <div className="mmf-panel">
          <button
            type="button"
            className="mmf-head"
            onClick={() => setAvailabilityOpen((open) => !open)}
            aria-expanded={availabilityOpen}
            aria-controls="catalog-availability-panel"
          >
            <span className="mmf-head-left">
              <span
                className="material-symbols-outlined mmf-icon text-[clamp(21px,4vw,27px)]"
                style={{ fontVariationSettings: "'wght' 300" }}
                aria-hidden="true"
              >
                check_circle
              </span>
              <span className="mmf-title">Disponibilidad</span>
            </span>
            <ChevronUpIcon
              className="mmf-chevron size-[clamp(18px,3.4vw,23px)]"
              data-open={availabilityOpen ? 'true' : 'false'}
              strokeWidth={2.5}
            />
          </button>

          <Collapse open={availabilityOpen} id="catalog-availability-panel" className="mmf-pills" role="group" ariaLabel="Disponibilidad">
            <button
              type="button"
              className="mmf-pill"
              onClick={() => onAvailableOnlyChange(false)}
              aria-pressed={!availableOnly}
            >
              Todos
            </button>
            <button
              type="button"
              className="mmf-pill"
              onClick={() => onAvailableOnlyChange(true)}
              aria-pressed={availableOnly}
            >
              Solo disponibles
            </button>
          </Collapse>
        </div>
      )}

      {/* ── 4. Ordenar por + vista ────────────────────────────────────── */}
      <div className="mmf-panel mmf-sort" ref={sortWrapRef}>
        <button
          type="button"
          className="mmf-sort-btn"
          onClick={() => setSortMenuOpen((open) => !open)}
          aria-haspopup="listbox"
          aria-expanded={sortMenuOpen}
          aria-label={`Ordenar por: ${activeSortLabel}`}
        >
          <ArrowDownUpIcon className="mmf-sort-icon size-[clamp(20px,3.8vw,26px)]" />
          <span>Ordenar por</span>
          <ChevronDownIcon
            className="mmf-sort-chevron size-[clamp(16px,3vw,20px)]"
            data-open={sortMenuOpen ? 'true' : 'false'}
            strokeWidth={2.3}
          />
        </button>

        <span className="mmf-divider" aria-hidden="true" />

        <div className="mmf-views" role="group" aria-label="Vista de productos">
          <button
            type="button"
            className="mmf-view"
            onClick={() => onViewChange('grid')}
            aria-pressed={viewMode === 'grid'}
            aria-label="Vista de cuadrícula"
          >
            <Grid2X2Icon className="size-[clamp(19px,3.7vw,25px)]" strokeWidth={2.3} />
          </button>
          <button
            type="button"
            className="mmf-view"
            onClick={() => onViewChange('list')}
            aria-pressed={viewMode === 'list'}
            aria-label="Vista de lista"
          >
            <ListIcon className="size-[clamp(19px,3.7vw,25px)]" strokeWidth={2.3} />
          </button>
        </div>

        {sortMenuOpen && (
          <div className="mmf-sort-menu" role="listbox" aria-label="Criterios de orden">
            {CATALOG_SORT_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                role="option"
                className="mmf-sort-option"
                aria-selected={option.key === sortBy}
                onClick={() => {
                  onSortChange(option.key);
                  setSortMenuOpen(false);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
