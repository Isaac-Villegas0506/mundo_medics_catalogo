'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { buildWhatsappUrl } from '@/utils/whatsapp';

export default function BottomNav() {
  const pathname = usePathname();
  const whatsappNumber = useWhatsappNumber();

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
    <nav aria-label="Navegación móvil" className="fixed bottom-0 z-40 w-full border-t border-black/5 bg-surface/95 pb-safe md:hidden">
      <div className="flex h-16 items-center justify-around px-2">
        {tabs.map((item) => {
          const active = item.path === '/' ? pathname === '/' : Boolean(item.path) && pathname.startsWith(item.path);
          const sharedClass = `relative flex h-full w-16 flex-col items-center justify-center transition-colors ${
            active ? 'text-ink' : 'text-ink-muted hover:text-ink'
          }`;

          const inner = (
            <>
              {active && (
                <div className="mm-in absolute -top-[1px] h-[2px] w-5 rounded-b-full bg-ink" />
              )}
              <span
                className="material-symbols-outlined text-[23px]"
                style={{ fontVariationSettings: active ? "'FILL' 1, 'wght' 300" : "'wght' 300" }}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="mt-0.5 text-[11px] font-medium leading-tight">{item.label}</span>
            </>
          );

          if (item.isExternal) {
            if (!item.path) {
              return (
                <span
                  key={item.label}
                  aria-disabled="true"
                  title="WhatsApp no configurado"
                  className="relative flex h-full w-16 cursor-not-allowed flex-col items-center justify-center text-ink-subtle"
                >
                  <span className="material-symbols-outlined text-[23px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium leading-tight">{item.label}</span>
                </span>
              );
            }
            return (
              <a
                key={item.label}
                href={item.path}
                target="_blank"
                rel="noopener noreferrer"
                className={sharedClass}
              >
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
      </div>
    </nav>
  );
}
