'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useModalDialog } from '@/hooks/useModalDialog';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { buildWhatsappUrl } from '@/utils/whatsapp';

interface TopAppBarProps {
  onSearch?: (query: string) => void;
}

const NAV_LINKS = [
  { name: 'Inicio', href: '/', icon: 'home' },
  { name: 'Categorías', href: '/categories', icon: 'category' },
  { name: 'Guardados', href: '/favorites', icon: 'favorite' },
];

/**
 * Barra superior unificada (Fase 10 / Fase 3 / Fase 5).
 * Usa animaciones CSS con tiempos Hallmark y cajón lateral sobre `<dialog>` nativo.
 */
export default function TopAppBar({ onSearch }: TopAppBarProps) {
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const pathname = usePathname();
  const whatsappNumber = useWhatsappNumber();
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const sidebar = useDelayedUnmount(isSidebarOpen, 230);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const onPopState = () => setIsSidebarOpen(false);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isSidebarOpen]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchValue(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => onSearch?.(val), 250);
  };

  const handleSearchClose = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setIsSearchVisible(false);
    setSearchValue('');
    onSearch?.('');
  };

  const whatsappUrl = buildWhatsappUrl(
    whatsappNumber,
    'Hola, tengo una consulta desde la tienda.'
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-black/[0.06] bg-canvas/95 md:backdrop-blur-xl dark:border-white/10 dark:bg-zinc-950/95">
        <div className="relative mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4">
          {/* Left Area */}
          <div className="flex w-14 items-center justify-start">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Abrir menú de navegación"
              className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-black/[0.05] active:scale-95 md:flex dark:text-zinc-100 dark:hover:bg-white/[0.08]"
            >
              <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                menu
              </span>
            </button>

            <Link
              href="/"
              aria-label="Ir al inicio de Mundo Medics"
              className="flex h-11 w-11 cursor-pointer items-center justify-start transition-transform active:scale-95 md:hidden"
            >
              <Image src="/logomundomedics.png" alt="Mundo Medics Logo" width={44} height={44} sizes="44px" className="h-10 w-auto object-contain" />
            </Link>
          </div>

          {/* Brand (Center) */}
          <span className="absolute left-1/2 -translate-x-1/2 select-none text-[17px] font-semibold tracking-[-0.02em] text-ink dark:text-zinc-100">
            Mundo Medics
          </span>

          {/* Search Toggle (Right) */}
          <div className="flex w-[84px] items-center justify-end gap-1">
            {onSearch && (
              <button
                type="button"
                aria-label={isSearchVisible ? 'Cerrar buscador' : 'Buscar productos'}
                aria-expanded={isSearchVisible}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors active:scale-95 ${
                  isSearchVisible ? 'bg-black/[0.07] dark:bg-white/[0.07]' : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.05]'
                }`}
                onClick={() => {
                  if (isSearchVisible) {
                    handleSearchClose();
                  } else {
                    setIsSearchVisible(true);
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }
                }}
              >
                <span
                  data-open={isSearchVisible}
                  className="mm-rotate material-symbols-outlined block text-[22px] text-ink dark:text-zinc-100"
                  style={{ fontVariationSettings: "'wght' 300" }}
                  aria-hidden="true"
                >
                  {isSearchVisible ? 'close' : 'search'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Search Bar */}
        {onSearch && (
          <div className="mm-collapse" data-open={isSearchVisible}>
            <div>
              <div className="mx-auto max-w-[1200px] px-4 pb-3">
                <div className="flex h-11 items-center gap-2 rounded-2xl border border-black/[0.09] bg-surface px-4 shadow-[0_2px_14px_rgba(0,0,0,0.05)] dark:border-white/10 dark:bg-zinc-800 dark:shadow-none">
                  <span className="material-symbols-outlined flex-shrink-0 text-[18px] text-ink-muted dark:text-zinc-400" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    value={searchValue}
                    onChange={handleSearchChange}
                    aria-label="Buscar productos"
                    className="flex-1 bg-transparent text-sm font-normal text-ink outline-none placeholder:text-ink-subtle dark:text-zinc-100 dark:placeholder:text-zinc-400"
                    placeholder="Buscar productos…"
                    type="text"
                    tabIndex={isSearchVisible ? 0 : -1}
                  />
                  {searchValue.length > 0 && (
                    <button
                      type="button"
                      aria-label="Limpiar búsqueda"
                      onClick={() => {
                        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                        setSearchValue('');
                        onSearch?.('');
                        searchInputRef.current?.focus();
                      }}
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-muted transition-colors hover:bg-surface-hover dark:bg-zinc-600 dark:hover:bg-zinc-500"
                    >
                      <span className="material-symbols-outlined text-[14px] text-ink-secondary dark:text-zinc-200" aria-hidden="true">
                        close
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {sidebar.shouldRender && (
        <SidebarDrawer
          closing={sidebar.isLeaving}
          pathname={pathname}
          whatsappUrl={whatsappUrl}
          onClose={() => setIsSidebarOpen(false)}
        />
      )}
    </>
  );
}

function SidebarDrawer({
  closing,
  pathname,
  whatsappUrl,
  onClose,
}: {
  closing: boolean;
  pathname: string;
  whatsappUrl: string;
  onClose: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  return (
    <dialog
      {...dialogProps}
      aria-label="Menú lateral"
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        className={`relative h-full w-full bg-black/45 backdrop-blur-sm ${
          closing ? 'mm-out' : 'mm-in'
        }`}
        onClick={onClose}
      >
        <aside
          onClick={(e) => e.stopPropagation()}
          className={`flex h-full w-[280px] flex-col bg-canvas shadow-2xl sm:w-[320px] dark:bg-zinc-900 ${
            closing ? 'mm-out-left' : 'mm-in-left'
          }`}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-black/[0.06] bg-surface px-6 dark:border-zinc-800 dark:bg-zinc-950">
            <span className="text-[17px] font-semibold tracking-tight text-ink dark:text-zinc-100">Menú</span>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-control text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">close</span>
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-4 py-5">
            {NAV_LINKS.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-4 rounded-2xl px-4 py-3.5 transition-colors ${
                    isActive
                      ? 'bg-ink text-white shadow-sm dark:bg-white dark:text-zinc-900'
                      : 'text-ink-secondary hover:bg-surface hover:text-ink hover:shadow-sm dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[21px] ${isActive ? 'text-white dark:text-zinc-900' : 'text-ink-muted dark:text-zinc-400'}`}
                    style={{ fontVariationSettings: isActive ? "'FILL' 1, 'wght' 300" : "'wght' 300" }}
                    aria-hidden="true"
                  >
                    {link.icon}
                  </span>
                  <span className={`text-[15px] font-medium ${isActive ? 'text-white dark:text-zinc-900' : 'text-ink dark:text-zinc-300'}`}>
                    {link.name}
                  </span>
                </Link>
              );
            })}

            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 rounded-2xl px-4 py-3.5 text-ink-secondary transition-colors hover:bg-surface hover:text-ink hover:shadow-sm dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <span className="material-symbols-outlined text-[21px] text-whatsapp" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                  chat_bubble
                </span>
                <span className="text-[15px] font-medium text-ink dark:text-zinc-300">
                  Contactar
                </span>
              </a>
            ) : (
              <span
                aria-disabled="true"
                title="WhatsApp no configurado"
                className="flex cursor-not-allowed items-center gap-4 rounded-2xl px-4 py-3.5 text-ink-subtle dark:text-zinc-600"
              >
                <span className="material-symbols-outlined text-[21px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                  chat_bubble
                </span>
                <span className="text-[15px] font-medium">Contactar</span>
              </span>
            )}
          </nav>

          <div className="shrink-0 border-t border-black/[0.06] bg-surface p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-3">
              <Image src="/logomundomedics.png" alt="Mundo Medics Logo" width={96} height={32} className="h-8 w-auto object-contain" />
              <div className="flex flex-col">
                <span className="text-[13px] font-semibold leading-tight text-ink dark:text-zinc-100">Mundo Medics</span>
                <span className="text-[11px] text-ink-muted dark:text-zinc-400">Catálogo Digital</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </dialog>
  );
}
