'use client';

import React, { useState } from 'react';
import FilterChip from '@/components/catalog/FilterChip';
import { GENDER_FILTERS, type GenderFilter } from '@/utils/catalogConstants';

interface CatalogFiltersProps {
  categories: { id: string; name: string }[];
  activeCategory: string;
  activeGender: GenderFilter;
  universities?: { id: string; name: string; short_name: string | null; logo_url?: string | null }[];
  activeUniversity?: string;
  advancedCount: number;
  onCategoryChange: (category: string) => void;
  onGenderChange: (gender: GenderFilter) => void;
  onUniversityChange?: (universityId: string) => void;
  onOpenAdvanced: () => void;
}

/**
 * Barra de filtros del catálogo.
 *
 * Las categorías y las universidades viven en desplegables: al entrar al
 * catálogo no se ve una lista interminable de chips, solo el filtro activo.
 * Al abrir un desplegable aparecen sus opciones y, al elegir una, se cierra.
 */
export default function CatalogFilters({
  categories,
  activeCategory,
  activeGender,
  universities = [],
  activeUniversity = '',
  advancedCount,
  onCategoryChange,
  onGenderChange,
  onUniversityChange,
  onOpenAdvanced,
}: CatalogFiltersProps) {
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [universityOpen, setUniversityOpen] = useState(false);

  const activeUniversityOption = universities.find((uni) => uni.id === activeUniversity);

  const selectCategory = (name: string) => {
    onCategoryChange(name);
    setCategoryOpen(false);
  };

  const selectUniversity = (id: string) => {
    onUniversityChange?.(id);
    setUniversityOpen(false);
  };

  return (
    <section aria-label="Filtros del catálogo" className="mb-6">
      {/* Fila 1: categorías desplegables + filtros avanzados */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryOpen((open) => !open)}
          aria-expanded={categoryOpen}
          aria-controls="catalog-category-panel"
          className="mm-tap flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className="material-symbols-outlined shrink-0 text-[18px] text-ink-muted"
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              category
            </span>
            <span className="truncate">
              {activeCategory === 'Todos' ? 'Todas las categorías' : activeCategory}
            </span>
          </span>
          <span
            className={`material-symbols-outlined shrink-0 text-[20px] text-ink-muted transition-transform duration-200 ${
              categoryOpen ? 'rotate-180' : ''
            }`}
            style={{ fontVariationSettings: "'wght' 300" }}
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAdvanced}
          aria-haspopup="dialog"
          aria-label={
            advancedCount > 0
              ? `Abrir filtros avanzados, ${advancedCount} activo${advancedCount === 1 ? '' : 's'}`
              : 'Abrir filtros avanzados'
          }
          className={[
            'mm-tap flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-[0.98]',
            advancedCount > 0
              ? 'border-ink bg-ink text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
              : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
          ].join(' ')}
        >
          <svg
            viewBox="0 0 24 24"
            className="size-[15px] shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          <span className="hidden sm:inline">Filtros</span>
          {advancedCount > 0 && (
            <span
              className={[
                'flex size-[17px] items-center justify-center rounded-full text-[10px] font-bold tabular-nums',
                'bg-white/25',
              ].join(' ')}
            >
              {advancedCount}
            </span>
          )}
        </button>
      </div>

      {/* Panel desplegable de categorías */}
      {categoryOpen && (
        <div
          id="catalog-category-panel"
          className="mm-in mt-2 rounded-2xl border border-line bg-surface p-3 shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-zinc-900"
        >
          <div className="flex flex-wrap gap-2">
            <FilterChip
              size="sm"
              active={activeCategory === 'Todos'}
              onClick={() => selectCategory('Todos')}
            >
              Todas
            </FilterChip>
            {categories.map((category) => (
              <FilterChip
                key={category.id}
                size="sm"
                active={category.name === activeCategory}
                onClick={() => selectCategory(category.name)}
              >
                {category.name}
              </FilterChip>
            ))}
          </div>
        </div>
      )}

      {/* Fila 2: público objetivo */}
      <div className="mt-2 flex items-center gap-2">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Público
        </span>
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
          {GENDER_FILTERS.map((gender) => (
            <FilterChip
              key={gender}
              size="sm"
              active={gender === activeGender}
              onClick={() => onGenderChange(gender)}
            >
              {gender}
            </FilterChip>
          ))}
        </div>
      </div>

      {/* Fila 3: universidad desplegable */}
      {universities.length > 0 && onUniversityChange && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setUniversityOpen((open) => !open)}
            aria-expanded={universityOpen}
            aria-controls="catalog-university-panel"
            className="mm-tap flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <span className="flex min-w-0 items-center gap-2">
              {activeUniversityOption?.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeUniversityOption.logo_url}
                  alt=""
                  className="size-5 shrink-0 rounded-sm object-contain"
                  loading="lazy"
                />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  className="size-[18px] shrink-0 text-ink-muted"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 10 12 5 2 10l10 5 10-5Z" />
                  <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
                </svg>
              )}
              <span className="truncate">
                {activeUniversityOption
                  ? activeUniversityOption.short_name || activeUniversityOption.name
                  : 'Todas las universidades'}
              </span>
            </span>
            <span
              className={`material-symbols-outlined shrink-0 text-[20px] text-ink-muted transition-transform duration-200 ${
                universityOpen ? 'rotate-180' : ''
              }`}
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {universityOpen && (
            <div
              id="catalog-university-panel"
              className="mm-in mt-2 rounded-2xl border border-line bg-surface p-3 shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-zinc-900"
            >
              <div className="flex flex-wrap gap-2">
                <FilterChip
                  size="sm"
                  active={!activeUniversity}
                  onClick={() => selectUniversity('')}
                >
                  Todas
                </FilterChip>
                {universities.map((uni) => (
                  <FilterChip
                    key={uni.id}
                    size="sm"
                    active={activeUniversity === uni.id}
                    onClick={() => selectUniversity(uni.id)}
                  >
                    {uni.logo_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={uni.logo_url}
                        alt=""
                        className="size-4 shrink-0 rounded-sm object-contain"
                        loading="lazy"
                      />
                    )}
                    {uni.short_name || uni.name}
                  </FilterChip>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
