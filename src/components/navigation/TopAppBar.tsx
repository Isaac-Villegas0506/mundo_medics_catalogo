'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import TopBanner from '@/components/navigation/TopBanner';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface TopAppBarProps {
  onSearch?: (query: string) => void;
}

const NAV_LINKS = [
  { name: 'Inicio', href: '/' },
  { name: 'Colecciones', href: '/categories' },
  { name: 'Guardados', href: '/favorites' },
];

/**
 * Cabecera compacta del catálogo.
 *
 * El logotipo es el único elemento de marca: no se duplica con texto ni se
 * reconstruye. En escritorio la búsqueda vive integrada en la barra; en móvil
 * se despliega bajo ella para no robar espacio al catálogo.
 */
export default function TopAppBar({ onSearch }: TopAppBarProps) {
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const pathname = usePathname();
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const emitSearch = (value: string) => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => onSearch?.(value), 250);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchValue(event.target.value);
    emitSearch(event.target.value);
  };

  const clearSearch = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSearchValue('');
    onSearch?.('');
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

  return (
    <>
      {/* Banner informativo: en el flujo, encima de la cabecera. No es fixed,
          así que no tapa contenido ni provoca saltos de layout. */}
      <TopBanner />

      <header className="sticky top-0 z-50 border-b border-line/80 bg-canvas/95 dark:border-white/10 dark:bg-zinc-950/95">
      <div className="mx-auto grid h-[64px] max-w-[1240px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 md:h-[76px] md:px-6">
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
              src="/logonuevo-trim.webp"
              alt="Mundo Medics"
              width={1958}
              height={467}
              sizes="(max-width: 768px) 196px, 224px"
              quality={90}
              preload
              className="h-auto w-[196px] object-contain md:w-[224px]"
            />
          </span>
          <Image
            src="/logonuevo-trim.webp"
            alt=""
            width={1958}
            height={467}
            sizes="(max-width: 768px) 196px, 224px"
            quality={90}
            preload
            className="h-auto w-[196px] object-contain dark:hidden md:w-[224px]"
          />
        </Link>

        {/* Búsqueda */}
        <div className="flex items-center justify-end">
          {onSearch && (
            <>
              <div className="relative hidden w-[228px] items-center md:flex">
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
                  placeholder="Buscar prendas…"
                  autoComplete="off"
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
          <div className="relative flex items-center">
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
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeMobileSearch();
              }}
              placeholder="Buscar prendas, colores, categorías…"
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted focus:border-ink-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] [&::-webkit-search-cancel-button]:appearance-none"
            />
          </div>
        </div>
      )}
    </header>
    </>
  );
}
