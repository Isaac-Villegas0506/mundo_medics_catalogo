'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ClothingIcon } from '@/components/ui/ClothingIcon';
import { GENDER_FILTERS, type GenderFilter } from '@/utils/catalogConstants';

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

interface CatalogFiltersProps {
  categories: CatalogCategory[];
  activeCategory: string;
  activeGender: GenderFilter;
  universities?: CatalogUniversity[];
  activeUniversity?: string;
  advancedCount: number;
  onCategoryChange: (category: string) => void;
  onGenderChange: (gender: GenderFilter) => void;
  onUniversityChange?: (universityId: string) => void;
  onOpenAdvanced: () => void;
}

/* Paleta de la sección (identidad Mundo Medic's). Se usa en valores arbitrarios
   para no alterar los tokens globales del resto del sitio. */
const BLUE = '#155EEF';
const BLUE_SOFT = '#EEF3FF';
const BORDER = '#E9EDF3';

/** Icono de categorías: tres formas que representan un catálogo. */
function CategoryIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 9 8h6l-3-5Z" />
      <circle cx="6.5" cy="15.5" r="3" />
      <path d="M15 13.5 18 19h-6l3-5.5Z" />
    </svg>
  );
}

/** Icono de ajustes: dos deslizadores. */
function SlidersIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

/** Icono de cuadrícula para «Todas» las universidades. */
function GridIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </svg>
  );
}

/** Icono de birrete para el selector de universidades. */
function CapIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 10 12 5 2 10l10 5 10-5Z" />
      <path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
    </svg>
  );
}

/** Flecha de navegación de las tarjetas. */
function ArrowIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/**
 * Barra de navegación del catálogo.
 *
 * Tres niveles, de arriba abajo:
 *  1. Selector desplegable de categorías + botón de filtros avanzados.
 *  2. Carrusel horizontal de tarjetas de categoría (imagen, nombre, flecha).
 *  3. Selector de universidades con logotipos y filtro de público compacto.
 *
 * En móvil las tarjetas y los logotipos se deslizan horizontalmente y dejan
 * ver parte del siguiente elemento; en escritorio se reparten en una rejilla.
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
  const categoryRailRef = useRef<HTMLDivElement>(null);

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
      {/* ── 1. Selector principal + filtros avanzados ─────────────────── */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryOpen((open) => !open)}
          aria-expanded={categoryOpen}
          aria-controls="catalog-category-panel"
          className="mm-tap flex h-[52px] min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl border bg-white px-4 text-left text-[15px] font-semibold text-[#10234B] shadow-[0_2px_10px_rgba(16,35,75,0.05)] transition-colors hover:border-[#cfd8e8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF] dark:bg-zinc-900 dark:text-zinc-100"
          style={{ borderColor: BORDER }}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <CategoryIcon className="size-[22px] shrink-0 text-[#155EEF]" />
            <span className="truncate">
              {activeCategory === 'Todos' ? 'Todas las categorías' : activeCategory}
            </span>
          </span>
          <svg
            viewBox="0 0 24 24"
            className={`size-5 shrink-0 text-[#10234B] transition-transform duration-200 dark:text-zinc-300 ${categoryOpen ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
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
            'mm-tap relative flex size-[52px] shrink-0 items-center justify-center rounded-2xl border shadow-[0_2px_10px_rgba(16,35,75,0.05)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF] active:scale-[0.97]',
            advancedCount > 0
              ? 'border-[#155EEF] bg-[#155EEF] text-white'
              : 'bg-white text-[#10234B] hover:border-[#cfd8e8] dark:bg-zinc-900 dark:text-zinc-100',
          ].join(' ')}
          style={advancedCount > 0 ? undefined : { borderColor: BORDER }}
        >
          <SlidersIcon className="size-[22px]" />
          {advancedCount > 0 && (
            <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[#10234B] text-[10px] font-bold tabular-nums text-white">
              {advancedCount}
            </span>
          )}
        </button>
      </div>

      {/* Panel desplegable de categorías */}
      {categoryOpen && (
        <div
          id="catalog-category-panel"
          className="mm-in mt-2 rounded-2xl border bg-white p-3 shadow-[0_8px_24px_rgba(16,35,75,0.08)] dark:bg-zinc-900"
          style={{ borderColor: BORDER }}
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectCategory('Todos')}
              aria-pressed={activeCategory === 'Todos'}
              className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition-colors ${
                activeCategory === 'Todos'
                  ? 'bg-[#10234B] text-white'
                  : 'bg-[#F7F8FC] text-[#10234B] hover:bg-[#EEF3FF] dark:bg-zinc-800 dark:text-zinc-100'
              }`}
            >
              Todas
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => selectCategory(category.name)}
                aria-pressed={category.name === activeCategory}
                className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition-colors ${
                  category.name === activeCategory
                    ? 'bg-[#10234B] text-white'
                    : 'bg-[#F7F8FC] text-[#10234B] hover:bg-[#EEF3FF] dark:bg-zinc-800 dark:text-zinc-100'
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── 2. Carrusel de tarjetas de categoría ─────────────────────── */}
      {categories.length > 0 && (
        <div className="mt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-[#10234B] dark:text-zinc-100">
              <GridIcon className="size-[18px] text-[#155EEF]" />
              Categorías
            </h2>
            <Link
              href="/categories"
              className="flex items-center gap-1 text-[13px] font-semibold text-[#155EEF] transition-opacity hover:opacity-80"
            >
              Ver todas
              <ArrowIcon className="size-4" />
            </Link>
          </div>

          <div
            ref={categoryRailRef}
            className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] md:overflow-visible md:px-0"
            role="group"
            aria-label="Categorías del catálogo"
          >
            {categories.map((category) => {
              const active = category.name === activeCategory;
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => selectCategory(active ? 'Todos' : category.name)}
                  aria-pressed={active}
                  className={[
                    'group flex w-[132px] shrink-0 snap-start flex-col items-center gap-2.5 rounded-[20px] border bg-white p-3 pb-3 text-center transition-all duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF] md:w-auto',
                    active
                      ? 'border-[#155EEF] shadow-[0_6px_20px_rgba(21,94,239,0.18)] ring-1 ring-[#155EEF]'
                      : 'border-[#E9EDF3] shadow-[0_2px_10px_rgba(16,35,75,0.05)] hover:border-[#cfd8e8] hover:shadow-[0_6px_18px_rgba(16,35,75,0.08)] dark:bg-zinc-900 dark:border-white/10',
                  ].join(' ')}
                >
                  <span
                    className="relative flex size-[72px] items-center justify-center overflow-hidden rounded-full"
                    style={{ backgroundColor: active ? '#E3ECFF' : BLUE_SOFT }}
                  >
                    {category.image_url ? (
                      <Image
                        src={category.image_url}
                        alt=""
                        fill
                        sizes="72px"
                        className="object-contain p-1"
                      />
                    ) : (
                      <ClothingIcon
                        name={category.name}
                        className="size-9 text-[#155EEF]"
                      />
                    )}
                  </span>

                  <span
                    className="line-clamp-2 min-h-[2.4em] text-[13px] font-bold leading-tight text-[#10234B] dark:text-zinc-100"
                  >
                    {category.name}
                  </span>

                  <span
                    className="flex size-8 items-center justify-center rounded-full transition-colors"
                    style={{
                      backgroundColor: active ? BLUE : BLUE_SOFT,
                      color: active ? '#FFFFFF' : BLUE,
                    }}
                    aria-hidden="true"
                  >
                    <ArrowIcon className="size-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 3. Selector de universidades (logotipos) ─────────────────── */}
      {universities.length > 0 && onUniversityChange && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setUniversityOpen((open) => !open)}
            aria-expanded={universityOpen}
            aria-controls="catalog-university-panel"
            className="mm-tap flex h-[52px] w-full items-center justify-between gap-3 rounded-2xl border bg-white px-4 text-left text-[15px] font-semibold text-[#10234B] shadow-[0_2px_10px_rgba(16,35,75,0.05)] transition-colors hover:border-[#cfd8e8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF] dark:bg-zinc-900 dark:text-zinc-100"
            style={{ borderColor: BORDER }}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <CapIcon className="size-[22px] shrink-0 text-[#10234B] dark:text-zinc-300" />
              <span className="truncate">
                {activeUniversityOption
                  ? activeUniversityOption.short_name || activeUniversityOption.name
                  : 'Todas las universidades'}
              </span>
            </span>
            <svg
              viewBox="0 0 24 24"
              className={`size-5 shrink-0 text-[#10234B] transition-transform duration-200 dark:text-zinc-300 ${universityOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {universityOpen && (
            <div
              id="catalog-university-panel"
              className="mm-in mt-2 rounded-2xl border bg-white p-3 shadow-[0_8px_24px_rgba(16,35,75,0.08)] dark:bg-zinc-900"
              style={{ borderColor: BORDER }}
            >
              <div className="flex flex-wrap gap-2">
                {universities.map((uni) => (
                  <button
                    key={uni.id}
                    type="button"
                    onClick={() => selectUniversity(uni.id)}
                    aria-label={uni.short_name || uni.name}
                    aria-pressed={activeUniversity === uni.id}
                    className={`flex h-12 min-w-[84px] items-center justify-center rounded-xl border bg-white px-3 transition-colors ${
                      activeUniversity === uni.id
                        ? 'border-[#155EEF] ring-1 ring-[#155EEF]'
                        : 'border-[#E9EDF3] hover:border-[#cfd8e8]'
                    }`}
                  >
                    {uni.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={uni.logo_url}
                        alt={uni.short_name || uni.name}
                        className="h-7 w-auto max-w-[110px] object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-[#10234B]">
                        {uni.short_name || uni.name}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Carrusel de logotipos: solo imagen, sin nombre en texto */}
          <div
            className="no-scrollbar -mx-4 mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
            role="group"
            aria-label="Universidades"
          >
            <button
              type="button"
              onClick={() => selectUniversity('')}
              aria-label="Todas las universidades"
              aria-pressed={!activeUniversity}
              className={[
                'flex h-14 shrink-0 snap-start items-center gap-2 rounded-full border px-5 text-sm font-bold transition-all active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF]',
                !activeUniversity
                  ? 'border-[#10234B] bg-[#10234B] text-white shadow-[0_4px_14px_rgba(16,35,75,0.18)]'
                  : 'border-[#E9EDF3] bg-white text-[#10234B] hover:border-[#cfd8e8] dark:bg-zinc-900 dark:text-zinc-100',
              ].join(' ')}
            >
              <GridIcon className="size-[18px]" />
              Todas
            </button>

            {universities.map((uni) => {
              const active = activeUniversity === uni.id;
              return (
                <button
                  key={uni.id}
                  type="button"
                  onClick={() => selectUniversity(active ? '' : uni.id)}
                  aria-label={uni.short_name || uni.name}
                  aria-pressed={active}
                  className={[
                    'flex h-14 shrink-0 snap-start items-center justify-center rounded-full border bg-white px-5 transition-all active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#155EEF]',
                    active
                      ? 'border-[#155EEF] shadow-[0_4px_14px_rgba(21,94,239,0.18)] ring-1 ring-[#155EEF]'
                      : 'border-[#E9EDF3] hover:border-[#cfd8e8] hover:shadow-[0_4px_12px_rgba(16,35,75,0.06)]',
                  ].join(' ')}
                >
                  {uni.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={uni.logo_url}
                      alt={uni.short_name || uni.name}
                      className="h-8 w-auto max-w-[116px] object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-sm font-bold text-[#10234B]">
                      {uni.short_name || uni.name}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 4. Público objetivo: control compacto y discreto ─────────── */}
      <div className="mt-3 flex items-center gap-2">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Público
        </span>
        <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {GENDER_FILTERS.map((gender) => {
            const active = gender === activeGender;
            return (
              <button
                key={gender}
                type="button"
                onClick={() => onGenderChange(gender)}
                aria-pressed={active}
                className={`min-h-9 shrink-0 rounded-lg px-3 text-[12px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#10234B] text-white'
                    : 'bg-white text-[#10234B] ring-1 ring-[#E9EDF3] hover:bg-[#F7F8FC] dark:bg-zinc-900 dark:text-zinc-100 dark:ring-white/10'
                }`}
              >
                {gender}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
