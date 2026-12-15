'use client';

import React from 'react';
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
 * Barra única de filtros: categorías, público objetivo y universidades comparten
 * el mismo lenguaje visual y los filtros avanzados viven detrás de una acción
 * explícita.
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
  return (
    <section aria-label="Filtros del catálogo" className="mb-6">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 pt-1 md:mx-0 md:flex-wrap md:px-0">
        <FilterChip active={activeCategory === 'Todos'} onClick={() => onCategoryChange('Todos')}>
          Todos
        </FilterChip>

        {categories.map((category) => (
          <FilterChip
            key={category.id}
            active={category.name === activeCategory}
            onClick={() => onCategoryChange(category.name)}
          >
            {category.name}
          </FilterChip>
        ))}
      </div>

      <div className="mt-1 flex items-center gap-2">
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

      {universities.length > 0 && onUniversityChange && (
        <div className="mt-1.5 flex items-center gap-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Universidad
          </span>
          <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
            <FilterChip
              size="sm"
              active={!activeUniversity}
              onClick={() => onUniversityChange('')}
            >
              Todas
            </FilterChip>
            {universities.map((uni) => (
              <FilterChip
                key={uni.id}
                size="sm"
                active={activeUniversity === uni.id}
                onClick={() => onUniversityChange(uni.id)}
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
    </section>
  );
}
