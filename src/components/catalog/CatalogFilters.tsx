'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CategoryGlyph } from '@/components/catalog/CategoryGlyph';
import { GENDER_FILTERS, type GenderFilter } from '@/utils/catalogConstants';
import './catalog-filters.css';

export interface CatalogCategory {
  id: string;
  name: string;
  image_url?: string | null;
  icon?: string | null;
}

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
  categories: CatalogCategory[];
  activeCategory: string;
  activeGender: GenderFilter;
  universities?: CatalogUniversity[];
  activeUniversity?: string;
  advancedCount: number;
  sortBy: CatalogSortKey;
  viewMode: CatalogViewMode;
  onCategoryChange: (category: string) => void;
  onGenderChange: (gender: GenderFilter) => void;
  onUniversityChange?: (universityId: string) => void;
  onSortChange: (sort: CatalogSortKey) => void;
  onViewChange: (view: CatalogViewMode) => void;
  onOpenAdvanced: () => void;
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

/* ── Iconos lineales (Lucide, trazo 2.3–2.5) ─────────────────────────── */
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

function SlidersIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

/**
 * Bloque de filtros del catálogo — Fase 14.
 *
 * Reproduce la referencia visual en cuatro paneles:
 *  1. Categorías (4 círculos con icono de prenda y barra de selección).
 *  2. Universidades (logotipos en botones compactos + «Ver todas»).
 *  3. Tipo de prenda (píldoras de público: Todas / Hombre / Mujer / Unisex).
 *  4. Barra «Ordenar por» + selector de vista cuadrícula/lista.
 *
 * La lógica de filtrado sigue viviendo en CatalogClient: aquí solo se emiten
 * los cambios por las mismas props de siempre.
 */
export default function CatalogFilters({
  categories,
  activeCategory,
  activeGender,
  universities = [],
  activeUniversity = '',
  advancedCount,
  sortBy,
  viewMode,
  onCategoryChange,
  onGenderChange,
  onUniversityChange,
  onSortChange,
  onViewChange,
  onOpenAdvanced,
}: CatalogFiltersProps) {
  const [categoryOpen, setCategoryOpen] = useState(true);
  const [universityOpen, setUniversityOpen] = useState(true);
  const [genderOpen, setGenderOpen] = useState(true);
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

  const selectCategory = (name: string) => {
    onCategoryChange(activeCategory === name ? 'Todos' : name);
  };

  const selectUniversity = (id: string) => {
    onUniversityChange?.(id);
    setUniPanelOpen(false);
  };

  const activeSortLabel =
    CATALOG_SORT_OPTIONS.find((option) => option.key === sortBy)?.label ?? 'Destacados';

  return (
    <section aria-label="Filtros del catálogo" className="mmf-root">
      {/* ── 1. Categorías ─────────────────────────────────────────────── */}
      <div className="mmf-panel mmf-panel--cats">
        <div className="mmf-head">
          <button
            type="button"
            className="mmf-head-toggle"
            onClick={() => setCategoryOpen((open) => !open)}
            aria-expanded={categoryOpen}
            aria-controls="catalog-category-panel"
          >
            <span className="mmf-head-left">
              <Grid2X2Icon className="mmf-icon size-[clamp(20px,3.8vw,26px)]" />
              <span className="mmf-title">Categorías</span>
            </span>
            <ChevronUpIcon
              className="mmf-chevron size-[clamp(18px,3.4vw,23px)]"
              data-open={categoryOpen ? 'true' : 'false'}
              strokeWidth={2.5}
            />
          </button>

          {/* Filtros de talla y disponibilidad: dentro del panel, sin fila extra. */}
          <button
            type="button"
            onClick={onOpenAdvanced}
            aria-haspopup="dialog"
            aria-label={
              advancedCount > 0
                ? `Abrir filtros de talla y disponibilidad, ${advancedCount} activo${advancedCount === 1 ? '' : 's'}`
                : 'Abrir filtros de talla y disponibilidad'
            }
            className={[
              'mmf-filter-btn mm-tap relative flex size-[clamp(40px,9.2vw,52px)] shrink-0 items-center justify-center rounded-[clamp(13px,2.9vw,17px)] border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] active:scale-[0.97]',
              advancedCount > 0
                ? 'border-[#2460DB] bg-[#2460DB] text-white'
                : 'border-[#E5EAF5] bg-[#F0F4FC] text-[#10244D] hover:border-[#DCE3F0]',
            ].join(' ')}
          >
            <SlidersIcon className="size-[clamp(18px,4.1vw,24px)]" />
            {advancedCount > 0 && (
              <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[#10244D] text-[10px] font-bold tabular-nums text-white">
                {advancedCount}
              </span>
            )}
          </button>
        </div>

        <Collapse open={categoryOpen} id="catalog-category-panel" className="mmf-cats" role="group" ariaLabel="Categorías del catálogo">
          {categories.map((category) => {
            const active = category.name === activeCategory;
            return (
              <button
                key={category.id}
                type="button"
                className="mmf-cat"
                onClick={() => selectCategory(category.name)}
                aria-pressed={active}
              >
                <span className="mmf-cat-circle">
                  <CategoryGlyph name={category.name} className="mmf-cat-icon" />
                </span>
                <span className="mmf-cat-name">{category.name}</span>
                <span className="mmf-cat-bar" aria-hidden="true" />
              </button>
            );
          })}
        </Collapse>
      </div>

      {/* ── 2. Universidades ──────────────────────────────────────────── */}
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

      {/* ── 3. Tipo de prenda (público) ───────────────────────────────── */}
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
            <span className="mmf-title">Tipo de prenda</span>
          </span>
          <ChevronUpIcon
            className="mmf-chevron size-[clamp(18px,3.4vw,23px)]"
            data-open={genderOpen ? 'true' : 'false'}
            strokeWidth={2.5}
          />
        </button>

        <Collapse open={genderOpen} id="catalog-gender-panel" className="mmf-pills" role="group" ariaLabel="Público objetivo">
          {GENDER_FILTERS.map((gender) => (
            <button
              key={gender}
              type="button"
              className="mmf-pill"
              onClick={() => onGenderChange(gender)}
              aria-pressed={gender === activeGender}
            >
              {gender === 'Todos' ? 'Todas' : gender}
            </button>
          ))}
        </Collapse>
      </div>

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
