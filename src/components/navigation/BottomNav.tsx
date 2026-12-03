'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { buildWhatsappUrl } from '@/utils/whatsapp';

/** Píxeles de desplazamiento antes de decidir si la barra se oculta. */
const SCROLL_DELTA = 8;

/**
 * Navegación inferior flotante.
 *
 * - Se oculta al bajar y reaparece al subir o al volver al principio de la página.
 * - Es una isla translúcida: nunca cubre contenido porque el layout reserva
 *   el espacio inferior (`.pb-nav`).
 * - Con `prefers-reduced-motion` el estado cambia sin deslizamiento.
 */
export default function BottomNav() {
  const pathname = usePathname();
  const whatsappNumber = useWhatsappNumber();
  const [navState, setNavState] = useState({ path: pathname, hidden: false });
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  /* El estado se asocia a la ruta actual: al cambiar de página se lee como
     visible sin necesidad de un efecto que fuerce otro render. */
  const hidden = navState.path === pathname ? navState.hidden : false;

  useEffect(() => {
    lastScrollY.current = window.scrollY;

    const setHidden = (next: boolean) => {
      setNavState((current) =>
        current.path === pathname && current.hidden === next
          ? current
          : { path: pathname, hidden: next }
      );
    };

    const update = () => {
      const y = Math.max(window.scrollY, 0);
      const delta = y - lastScrollY.current;

      if (y < 48) {
        setHidden(false);
      } else if (delta > SCROLL_DELTA) {
        setHidden(true);
      } else if (delta < -SCROLL_DELTA) {
        setHidden(false);
      }

      if (Math.abs(delta) > SCROLL_DELTA || y < 48) {
        lastScrollY.current = y;
      }
      ticking.current = false;
    };

    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      window.requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const whatsappUrl = buildWhatsappUrl(
    whatsappNumber,
    'Hola, tengo una consulta desde la tienda.'
  );

  const tabs = [
    { icon: 'home', label: 'Inicio', path: '/' },
    { icon: 'grid_view', label: 'Categorías', path: '/categories' },
    { icon: 'favorite', label: 'Guardados', path: '/favorites' },
    { icon: 'chat_bubble', label: 'Consultas', path: whatsappUrl, isExternal: true },
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden">
      <nav
        aria-label="Navegación principal"
        data-hidden={hidden ? 'true' : 'false'}
        className="mm-nav-island pointer-events-auto flex w-full max-w-[420px] items-center justify-around gap-1 rounded-[22px] border border-white/70 bg-surface/80 px-1.5 py-1.5 shadow-[0_8px_28px_rgba(26,26,26,0.10)] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/80 dark:shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
      >
        {tabs.map((item) => {
          const active =
            item.path === '/'
              ? pathname === '/'
              : Boolean(item.path) && pathname.startsWith(item.path);

          const sharedClass = [
            'mm-tap relative flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-[16px] transition-colors',
            active
              ? 'bg-ink/[0.06] text-ink dark:bg-white/10 dark:text-zinc-50'
              : 'text-ink-muted hover:text-ink dark:text-zinc-400 dark:hover:text-zinc-100',
          ].join(' ');

          const inner = (
            <>
              <span
                className="material-symbols-outlined text-[21px] leading-none"
                style={{
                  fontVariationSettings: active ? "'FILL' 1, 'wght' 300" : "'FILL' 0, 'wght' 300",
                }}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span
                className={'mt-1 text-[10px] leading-none tracking-[-0.01em] ' + (active ? 'font-semibold' : 'font-medium')}
              >
                {item.label}
              </span>
            </>
          );

          if (item.isExternal) {
            if (!item.path) {
              return (
                <span
                  key={item.label}
                  aria-disabled="true"
                  title="WhatsApp no configurado"
                  className="flex h-12 min-w-0 flex-1 cursor-not-allowed flex-col items-center justify-center rounded-[16px] text-ink-subtle"
                >
                  <span className="material-symbols-outlined text-[21px] leading-none" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="mt-1 text-[10px] font-medium leading-none">{item.label}</span>
                </span>
              );
            }
            return (
              <a key={item.label} href={item.path} target="_blank" rel="noopener noreferrer" className={sharedClass}>
                {inner}
              </a>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.path}
              aria-current={active ? 'page' : undefined}
              className={sharedClass}
            >
              {inner}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
