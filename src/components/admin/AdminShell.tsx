'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase/client';
import AdminDialog from '@/components/admin/AdminDialog';
import '@/components/admin/admin-ui.css';

/** Birrete de universidades: mismo trazo que el icono del catálogo. */
function GraduationCapIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
      <path d="M22 10v6" />
      <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
    </svg>
  );
}

const navLinks = [
  { icon: 'dashboard', label: 'Dashboard', href: '/admin' },
  { icon: 'inventory_2', label: 'Productos', href: '/admin/products' },
  { icon: 'insights', label: 'Analíticas', href: '/admin/analytics' },
  { icon: 'category', label: 'Categorías', href: '/admin/categories' },
  { icon: 'school', label: 'Universidades', href: '/admin/universities' },
  { icon: 'star', label: 'Destacados', href: '/admin/featured' },
  { icon: 'notifications', label: 'Notificaciones', href: '/admin/push' },
  { icon: 'settings', label: 'Ajustes', href: '/admin/settings' },
];

/** Título del header según la ruta. */
const TITLES: Record<string, string> = {
  '/admin': 'Panel de Control',
  '/admin/products': 'Productos',
  '/admin/analytics': 'Analíticas de productos',
  '/admin/categories': 'Categorías',
  '/admin/featured': 'Destacados',
  '/admin/push': 'Notificaciones Push',
  '/admin/settings': 'Ajustes',
};

/**
 * Fase 33 — Shell del panel.
 *
 * Cambios:
 *  - Se eliminó la campanita de notificaciones: no hacía nada.
 *  - En su lugar: «Ver tienda» (catálogo público) y «Cerrar sesión», ambos
 *    funcionales y con icono.
 *  - El header es más bajo en móvil y no se solapa con el contenido.
 *  - Se añade la barra inferior con el estado activo correcto.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const title = TITLES[pathname] ?? (pathname.startsWith('/admin/products') ? 'Productos' : 'Panel');

  const handleLogout = async () => {
    setLoggingOut(true);
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#F5F7FC] font-sans antialiased text-[#10244D] md:flex-row">
      {/* ── Barra lateral (escritorio) ─────────────────────────────────── */}
      <nav aria-label="Navegación del panel" className="fixed left-0 top-0 z-50 hidden h-dvh w-[248px] flex-col border-r border-[#E5EAF5] bg-white md:flex">
        <div className="px-5 py-7">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Image
              src="/logo-mundo-medics.webp"
              alt="Mundo Medics"
              width={800}
              height={297}
              className="h-[43px] w-auto object-contain"
            />
          </Link>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 px-3">
          {navLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10244D] ${
                  active
                    ? 'bg-[#EAF0FF] text-[#245ED6]'
                    : 'text-[#465775] hover:bg-[#F0F4FC] hover:text-[#10244D]'
                }`}
              >
                {item.icon === 'school' ? (
                  <GraduationCapIcon className="size-[20px] shrink-0" />
                ) : (
                  <span
                    className="material-symbols-outlined text-[20px]"
                    style={{ fontVariationSettings: active ? "'FILL' 1, 'wght' 300" : "'wght' 300" }}
                  >
                    {item.icon}
                  </span>
                )}
                {item.label}
              </Link>
            );
          })}
        </div>

        {/* Acciones del pie */}
        <div className="flex flex-col gap-1 px-3 pb-5">
          <Link
            href="/"
            target="_blank"
            className="flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-[#465775] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10244D]"
          >
            <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }}>
              storefront
            </span>
            Ver tienda
          </Link>
          <button
            onClick={() => setConfirmLogout(true)}
            className="flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium text-[#DC4B55] transition-colors hover:bg-[#FDF2F3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC4B55]"
          >
            <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }}>
              logout
            </span>
            Cerrar sesión
          </button>
        </div>
      </nav>

      {/* ── Contenido ─────────────────────────────────────────────────── */}
      <div className="relative flex w-full min-w-0 flex-1 flex-col md:ml-[260px]">
        {/* Header. En móvil es más bajo (h-14) para no robar espacio. */}
        <header className="sticky top-0 z-40 border-b border-[#E5EAF5] bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[58px] w-full items-center justify-between gap-2 px-3 md:h-[68px] md:px-8">
            <div className="flex min-w-0 items-center gap-2">
              {/* Logo sólo en móvil (en escritorio está en la barra lateral) */}
              <Link href="/admin" className="flex shrink-0 items-center md:hidden">
                <Image
                  src="/logo-mundo-medics.webp"
                  alt="Mundo Medics"
                  width={800}
                  height={297}
                  className="h-[34px] w-auto object-contain"
                />
              </Link>
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#10244D] md:text-[20px]">
                {title}
              </h1>
            </div>

            {/* Acciones: mismas en móvil y escritorio */}
            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href="/"
                target="_blank"
                aria-label="Ver la tienda como cliente"
                title="Ver tienda"
                className="flex size-10 items-center justify-center rounded-full bg-[#F0F4FC] text-[#465775] transition-colors hover:bg-[#E8ECF4] hover:text-[#10244D] active:scale-95"
              >
                <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }}>
                  storefront
                </span>
              </Link>

              <button
                onClick={() => setConfirmLogout(true)}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="flex size-10 items-center justify-center rounded-full bg-[#F0F4FC] text-[#465775] transition-colors hover:bg-[#FDF2F3] hover:text-[#DC4B55] active:scale-95"
              >
                <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'wght' 300" }}>
                  logout
                </span>
              </button>
            </div>
          </div>
        </header>

        {children}
      </div>

      {/* ── Barra inferior (móvil) ────────────────────────────────────── */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-[#E5EAF5] bg-white/95 backdrop-blur-xl pb-safe md:hidden">
        <div className="flex h-16 items-center justify-around px-1">
          {navLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full w-16 flex-col items-center justify-center transition-colors ${
                  active ? 'text-[#245ED6]' : 'text-[#AAB3C2]'
                }`}
              >
                {active && <span className="absolute -top-px h-0.5 w-5 rounded-b-full bg-[#2460DB]" />}
                {item.icon === 'school' ? (
                  <GraduationCapIcon className="size-[22px] shrink-0" />
                ) : (
                  <span
                    className="material-symbols-outlined text-[22px]"
                    style={{ fontVariationSettings: active ? "'FILL' 1, 'wght' 300" : "'wght' 300" }}
                  >
                    {item.icon}
                  </span>
                )}
                <span className="mt-0.5 text-[10px] font-medium">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Confirmación de cierre de sesión */}
      <AdminDialog
        open={confirmLogout}
        variant="confirm"
        title="¿Cerrar sesión?"
        confirmLabel={loggingOut ? 'Cerrando…' : 'Cerrar sesión'}
        confirmDisabled={loggingOut}
        cancelLabel="Cancelar"
        onConfirm={handleLogout}
        onCancel={() => setConfirmLogout(false)}
      >
        Tendrás que volver a introducir tus credenciales para entrar al panel.
      </AdminDialog>
    </div>
  );
}
