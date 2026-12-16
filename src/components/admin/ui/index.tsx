'use client';

import React from 'react';

/**
 * Sistema de diseño del panel administrativo (Fase 9).
 *
 * Un solo lugar define cabeceras, tarjetas, botones, campos, chips de estado,
 * estados vacíos y esqueletos. Cada pestaña consume estos componentes en lugar
 * de implementar su propio diseño, que es lo que hacía que cada sección se
 * viera distinta.
 *
 * Tokens (los mismos del sitio público, para no crear una segunda identidad):
 *   tinta #10244D · fondo #F5F7FC · superficie blanca · línea #E5EAF5
 *   radio: xl (controles) / 2xl (tarjetas) · sombra suave 0_2px_12px
 */

/* ── Cabecera de página ─────────────────────────────────────────────────── */

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

/** Cabecera idéntica en todas las pestañas: título, subtítulo y acciones. */
export function AdminPageHeader({ title, subtitle, actions }: AdminPageHeaderProps) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1">
        <h1 className="text-balance text-[24px] font-semibold leading-tight tracking-tight text-[#10244D] md:text-[30px]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-[64ch] text-pretty text-[13px] leading-relaxed text-[#465775] md:text-sm">{subtitle}</p>
        )}
        </div>
      {actions && <div className="flex w-full shrink-0 flex-wrap gap-2.5 sm:w-auto">{actions}</div>}
    </header>
  );
}

/* ── Tarjeta ────────────────────────────────────────────────────────────── */

interface AdminCardProps {
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/** Contenedor estándar de contenido: blanca, borde fino, sombra suave. */
export function AdminCard({ title, description, children, className = '' }: AdminCardProps) {
  return (
    <section
      className={`min-w-0 rounded-[22px] border border-[#E5EAF5] bg-white p-4 shadow-[0_4px_18px_rgba(24,55,110,0.045)] md:p-6 ${className}`}
    >
      {title && (
        <header className="mb-4">
          <h2 className="font-semibold text-[#10244D]">{title}</h2>
          {description && <p className="mt-1 text-xs text-[#7B879B]">{description}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

/* ── Botones ────────────────────────────────────────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: 'bg-[#2460DB] text-white hover:bg-[#1D4ED8] active:scale-[0.98]',
  secondary: 'bg-white text-[#10244D] ring-1 ring-[#E5EAF5] hover:bg-[#F5F7FC] active:scale-[0.98]',
  danger: 'bg-white text-[#DC4B55] ring-1 ring-[#F6D5D8] hover:bg-[#FDF2F3] active:scale-[0.98]',
  ghost: 'bg-transparent text-[#465775] hover:bg-[#F0F4FC] active:scale-[0.98]',
};

interface AdminButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

/** Botón único del panel. Sin variantes improvisadas por pestaña. */
export function AdminButton({ variant = 'primary', className = '', ...props }: AdminButtonProps) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-[background-color,color,transform] duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] disabled:cursor-not-allowed disabled:opacity-40 ${BUTTON_STYLES[variant]} ${className}`}
    />
  );
}

/* ── Campos ─────────────────────────────────────────────────────────────── */

interface AdminFieldProps {
  label: string;
  children: React.ReactNode;
  hint?: string;
}

/** Etiqueta + control, con la misma tipografía en todas las pestañas. */
export function AdminField({ label, children, hint }: AdminFieldProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-semibold text-[#465775]">
        {label}
      </legend>
      {children}
      {hint && <p className="mt-1.5 text-[11px] text-[#465775]">{hint}</p>}
    </fieldset>
  );
}

/** Input de texto estándar. */
export function AdminInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-11 w-full rounded-xl border border-[#E5EAF5] bg-white px-4 py-2.5 text-sm text-[#10244D] placeholder:text-[#8994A8] transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus:border-[#2460DB] focus:ring-4 focus:ring-[#2460DB]/12 ${props.className ?? ''}`}
    />
  );
}

/** Textarea estándar. */
export function AdminTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-sm text-[#10244D] placeholder:text-[#8994A8] transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus:border-[#2460DB] focus:ring-4 focus:ring-[#2460DB]/12 ${props.className ?? ''}`}
    />
  );
}

/** Select estándar. */
export function AdminSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`min-h-11 w-full rounded-xl border border-[#E5EAF5] bg-white px-4 py-2.5 text-sm text-[#10244D] transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus:border-[#2460DB] focus:ring-4 focus:ring-[#2460DB]/12 ${props.className ?? ''}`}
    />
  );
}

/* ── Chips de estado ────────────────────────────────────────────────────── */

const STATUS_CHIP: Record<string, { bg: string; text: string; dot: string }> = {
  Disponible: { bg: 'bg-[#EAF7F1]', text: 'text-[#16A36A]', dot: 'bg-[#16A36A]' },
  Agotado: { bg: 'bg-[#FFF8E6]', text: 'text-[#B07A1E]', dot: 'bg-[#D99A26]' },
  Próximamente: { bg: 'bg-[#EAF0FF]', text: 'text-[#245ED6]', dot: 'bg-[#245ED6]' },
  Oculto: { bg: 'bg-[#F0F4FC]', text: 'text-[#7B879B]', dot: 'bg-[#7B879B]' },
  Activa: { bg: 'bg-[#EAF7F1]', text: 'text-[#16A36A]', dot: 'bg-[#16A36A]' },
  Inactiva: { bg: 'bg-[#F0F4FC]', text: 'text-[#7B879B]', dot: 'bg-[#7B879B]' },
};

/** Chip de estado con punto de color. Un solo estilo para todo el panel. */
export function AdminStatusChip({ status }: { status: string }) {
  const meta = STATUS_CHIP[status] ?? STATUS_CHIP.Oculto;
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.text}`}
    >
      <span className={`size-1.5 rounded-full ${meta.dot}`} />
      {status}
    </span>
  );
}

/* ── Estados vacíos y carga ─────────────────────────────────────────────── */

interface AdminEmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/** Birrete SVG para el estado vacío de universidades (no depende de la fuente). */
function EmptyGraduationCap() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mb-3 size-[36px] text-[#C3CCDC]"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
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

/** Estado vacío estándar: icono, título, descripción y acción opcional. */
export function AdminEmptyState({ icon = 'inventory_2', title, description, action }: AdminEmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#E5EAF5] bg-white px-5 py-12 text-center shadow-sm">
      {icon === 'school' ? (
        <EmptyGraduationCap />
      ) : (
        <span
          className="material-symbols-outlined mb-3 text-[36px] text-[#C3CCDC]"
          style={{ fontVariationSettings: "'wght' 300" }}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <p className="text-sm font-semibold text-[#10244D]">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-[#7B879B]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Skeleton de fila de lista, con el mismo ritmo en todas las pestañas. */
export function AdminListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-[#E5EAF5] bg-white p-3 shadow-sm">
          <div className="size-14 shrink-0 rounded-xl skeleton-shimmer" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded skeleton-shimmer" />
            <div className="h-3 w-1/5 rounded skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}
