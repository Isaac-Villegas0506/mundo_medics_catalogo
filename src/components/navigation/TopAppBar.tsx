'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import TopBanner from '@/components/navigation/TopBanner';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Suggestion } from '@/utils/search/engine';

interface TopAppBarProps {
  onSearch?: (query: string) => void;
  /** Sugerencias para el texto que se está escribiendo (autocompletado). */
  suggestionsFor?: (query: string) => Suggestion[];
}

const NAV_LINKS = [
  { name: 'Inicio', href: '/' },
  { name: 'Colecciones', href: '/categories' },
  { name: 'Guardados', href: '/favorites' },
];

const PLACEHOLDER = 'Busca prendas, carreras, universidades o especialidades...';

const KIND_ICON: Record<Suggestion['kind'], string> = {
  carrera: 'school',
  prenda: 'checkroom',
  universidad: 'account_balance',
  instituto: 'account_balance',
  publico: 'group',
  color: 'palette',
  producto: 'search',
};

/**
 * Cabecera compacta del catálogo.
 *
 * El logotipo es el único elemento de marca: no se duplica con texto ni se
 * reconstruye. En escritorio la búsqueda vive integrada en la barra; en móvil
 * se despliega bajo ella para no robar espacio al catálogo.
 *
 * El buscador tiene autocompletado: mientras se escribe muestra sugerencias
 * (carreras, prendas, universidades, productos reales) navegables con teclado.
 */
export default function TopAppBar({ onSearch, suggestionsFor }: TopAppBarProps) {
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const pathname = usePathname();
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const desktopWrapRef = useRef<HTMLDivElement>(null);
  const mobileWrapRef = useRef<HTMLDivElement>(null);

  const suggestions = useMemo(() => {
    if (!suggestionsFor || !searchValue.trim()) return [];
    return suggestionsFor(searchValue);
  }, [suggestionsFor, searchValue]);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  /* Cierra el desplegable al pulsar fuera. */
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        desktopWrapRef.current?.contains(target) ||
        mobileWrapRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [isOpen]);

  const emitSearch = (value: string) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => onSearch?.(value), 250);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setSearchValue(value);
    setActiveIndex(-1);
    setIsOpen(value.trim().length > 0);
    emitSearch(value);
  };

  const clearSearch = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSearchValue('');
    setIsOpen(false);
    setActiveIndex(-1);
    onSearch?.('');
  };

  const applySuggestion = (suggestion: Suggestion) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSearchValue(suggestion.query);
    setIsOpen(false);
    setActiveIndex(-1);
    onSearch?.(suggestion.query);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (isOpen) {
        setIsOpen(false);
        setActiveIndex(-1);
      } else if (isSearchVisible) {
        closeMobileSearch();
      }
      return;
    }
    if (!suggestions.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        applySuggestion(suggestions[activeIndex]);
      } else {
        setIsOpen(false);
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        onSearch?.(searchValue);
      }
    }
  };

  const closeMobileSearch = () => {
    setIsSearchVisible(false);
    clearSearch();
  };

  const openMobileSearch = () => {
    setIsSearchVisible(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const renderSuggestions = (idPrefix: string) => {
    if (!isOpen || suggestions.length === 0) return null;
    return (
      <ul
        id={`${idPrefix}-suggestions`}
        role="listbox"
        aria-label="Sugerencias de búsqueda"
        className="absolute left-0 right-0 top-[calc(100%+6px)] z-[60] max-h-[320px] overflow-y-auto rounded-xl border border-line bg-surface py-1.5 shadow-[0_14px_36px_rgba(16,36,77,0.14)] dark:border-white/10 dark:bg-zinc-900"
      >
        {suggestions.map((suggestion, index) => (
          <li key={suggestion.key ?? `${suggestion.kind}:${suggestion.label}`} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applySuggestion(suggestion)}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                index === activeIndex
                  ? 'bg-accent-soft text-ink dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-ink-secondary hover:bg-surface-subtle dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <span
                className="material-symbols-outlined text-[17px] text-ink-muted"
                style={{ fontVariationSettings: "'wght' 300" }}
                aria-hidden="true"
              >
                {KIND_ICON[suggestion.kind]}
              </span>
              <span className="min-w-0 flex-1 truncate">{suggestion.label}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      {/* Banner informativo: en el flujo, encima de la cabecera. No es fixed,
          así que no tapa contenido ni provoca saltos de layout. */}
      <TopBanner />

      <header className="sticky top-0 z-50 border-b border-line/80 bg-canvas/95 dark:border-white/10 dark:bg-zinc-950/95">
      <div className="mx-auto grid h-[74px] max-w-[1240px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 md:h-[88px] md:px-6">
        {/* Navegación de escritorio */}
        <nav aria-label="Navegación principal" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? 'page' : undefined}
              className={`relative py-2 text-[13px] font-medium transition-colors ${
                isActive(link.href)
                  ? 'text-ink after:absolute after:inset-x-0 after:-bottom-0.5 after:mx-auto after:h-px after:w-4 after:bg-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* En móvil queda un espacio equivalente para centrar el logotipo */}
        <span className="md:hidden" aria-hidden="true" />

        {/* Marca */}
        <Link
          href="/"
          aria-label="Mundo Medics, ir al inicio"
          className="justify-self-center rounded-sm transition-opacity hover:opacity-80 focus-visible:outline-offset-4"
        >
          <span className="hidden rounded-md bg-white/95 px-2 py-1 dark:block">
            <Image
              src="/logo-mundo-medics.webp"
              alt="Mundo Medics"
              width={800}
              height={297}
              sizes="(max-width: 768px) 216px, 252px"
              quality={90}
              preload
              className="h-[58px] w-auto object-contain md:h-[70px]"
            />
          </span>
          <Image
            src="/logo-mundo-medics.webp"
            alt=""
            width={800}
            height={297}
            sizes="(max-width: 768px) 216px, 252px"
            quality={90}
            preload
            className="h-[58px] w-auto object-contain dark:hidden md:h-[70px]"
          />
        </Link>

        {/* Búsqueda */}
        <div className="flex items-center justify-end">
          {onSearch && (
            <>
              <div ref={desktopWrapRef} className="relative hidden w-[228px] items-center md:flex lg:w-[300px]">
                <span
                  className="material-symbols-outlined pointer-events-none absolute left-3.5 text-[17px] text-ink-muted"
                  style={{ fontVariationSettings: "'wght' 300" }}
                  aria-hidden="true"
                >
                  search
                </span>
                <label htmlFor="catalog-search-desktop" className="sr-only">
                  Buscar productos
                </label>
                <input
                  id="catalog-search-desktop"
                  type="search"
                  value={searchValue}
                  onChange={handleSearchChange}
                  onFocus={() => searchValue.trim() && setIsOpen(true)}
                  onKeyDown={handleKeyDown}
                  placeholder={PLACEHOLDER}
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={isOpen && suggestions.length > 0}
                  aria-controls="catalog-search-desktop-suggestions"
                  aria-autocomplete="list"
                  className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-9 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-line-strong focus:border-ink-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] [&::-webkit-search-cancel-button]:appearance-none"
                />
                {searchValue && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-1.5 flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
                  </button>
                )}
                {renderSuggestions('catalog-search-desktop')}
              </div>

              <button
                type="button"
                onClick={isSearchVisible ? closeMobileSearch : openMobileSearch}
                aria-label={isSearchVisible ? 'Cerrar buscador' : 'Buscar productos'}
                aria-expanded={isSearchVisible}
                aria-controls="catalog-search-mobile"
                className={`flex size-11 items-center justify-center rounded-full transition-colors md:hidden ${
                  isSearchVisible ? 'bg-surface text-ink' : 'text-ink hover:bg-surface/80'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[22px]"
                  style={{ fontVariationSettings: "'wght' 300" }}
                  aria-hidden="true"
                >
                  {isSearchVisible ? 'close' : 'search'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {onSearch && isSearchVisible && (
        <div id="catalog-search-mobile" className="mm-in border-t border-line/70 px-4 pb-3 pt-2.5 md:hidden">
          <div ref={mobileWrapRef} className="relative flex items-center">
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3.5 text-[18px] text-ink-muted"
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              search
            </span>
            <label htmlFor="catalog-search-mobile-field" className="sr-only">
              Buscar productos
            </label>
            <input
              ref={searchInputRef}
              id="catalog-search-mobile-field"
              type="search"
              value={searchValue}
              onChange={handleSearchChange}
              onFocus={() => searchValue.trim() && setIsOpen(true)}
              onKeyDown={handleKeyDown}
              placeholder={PLACEHOLDER}
              autoComplete="off"
              enterKeyHint="search"
              role="combobox"
              aria-expanded={isOpen && suggestions.length > 0}
              aria-controls="catalog-search-mobile-suggestions"
              aria-autocomplete="list"
              className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-10 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-ink-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] [&::-webkit-search-cancel-button]:appearance-none"
            />
            {searchValue && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 flex size-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
              </button>
            )}
            {renderSuggestions('catalog-search-mobile')}
          </div>
        </div>
      )}
    </header>
    </>
  );
}
