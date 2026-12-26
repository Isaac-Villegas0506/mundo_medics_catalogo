'use client';

import React from 'react';

/**
 * Mapa de estilos tokenizados para etiquetas y disponibilidad.
 * Usa los tokens de globals.css con contraste AA verificable.
 */
export const TAG_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  Nuevo: {
    bg: 'bg-accent-soft',
    text: 'text-accent',
    border: 'border-accent/15',
  },
  Oferta: {
    bg: 'bg-danger-soft',
    text: 'text-danger',
    border: 'border-danger-line',
  },
  Destacado: {
    bg: 'bg-warning-soft',
    text: 'text-warning',
    border: 'border-warning-line',
  },
  Tendencia: {
    bg: 'bg-trend-soft',
    text: 'text-trend',
    border: 'border-trend/15',
  },
  Varón: {
    bg: 'bg-sky-soft',
    text: 'text-sky',
    border: 'border-sky/15',
  },
  Mujer: {
    bg: 'bg-rose-soft',
    text: 'text-rose',
    border: 'border-rose/15',
  },
  Unisex: {
    bg: 'bg-surface-muted',
    text: 'text-ink-secondary',
    border: 'border-line',
  },
};

export const STATUS_STYLES: Record<string, { bg: string; text: string; border: string; label: string; hint: string }> = {
  Agotado: {
    bg: 'bg-danger-soft',
    text: 'text-danger',
    border: 'border-danger-line',
    label: 'Agotado',
    hint: 'Temporalmente sin stock. Puedes consultar reposición o reserva por WhatsApp.',
  },
  Próximamente: {
    bg: 'bg-warning-soft',
    text: 'text-warning',
    border: 'border-warning-line',
    label: 'Próximamente',
    hint: 'Ingreso próximo al catálogo. Escríbenos por WhatsApp para separarlo o consultar fecha.',
  },
};

const DEFAULT_STYLE = {
  bg: 'bg-surface-muted',
  text: 'text-ink-secondary',
  border: 'border-line',
};

export function getTagStyle(tag: string) {
  return TAG_STYLES[tag] || DEFAULT_STYLE;
}

interface ProductBadgesProps {
  tags?: string[];
  status?: string | null;
  isFeatured?: boolean;
  size?: 'sm' | 'md';
  max?: number;
  /** Clases de posición para el contenedor (por defecto arriba a la izquierda). */
  className?: string;
  /** Disposición de los badges: en columna (por defecto) o en fila. */
  direction?: 'col' | 'row';
}

/**
 * Conjunto de badges sobre la imagen del producto:
 * - Si el producto está Agotado o Próximamente, ese estado encabeza los badges.
 * - Tipografía limpia en sentence case sin uppercase comprimido ni backdrop-blur costoso.
 */
export default function ProductBadges({
  tags,
  status,
  isFeatured,
  size = 'sm',
  max = 3,
  className = 'top-2.5 left-2.5',
  direction = 'col',
}: ProductBadgesProps) {
  const statusMeta = status ? STATUS_STYLES[status] : undefined;
  const visibleTags: string[] = [];

  /* El público objetivo (Hombre/Mujer/Unisex) es una clasificación, no un
     badge: si un producto antiguo aún lo trae en `tags`, no se pinta aquí. */
  const LEGACY_GENDER_TAGS = ['Varón', 'Hombre', 'Mujer', 'Unisex'];
  /* Marca técnica de «Color único»: se pinta en la tarjeta, nunca como badge. */
  const HIDDEN_TAGS = [...LEGACY_GENDER_TAGS, 'Color único'];

  const remainingSlots = Math.max(max - (statusMeta ? 1 : 0), 0);

  /* Fase 55 — El destacado manual del administrador se identifica con una
     etiqueta discreta propia y ocupa el primer hueco libre. */
  if (isFeatured) {
    visibleTags.push('__featured__');
  }

  if (tags && tags.length > 0) {
    for (const t of tags) {
      if (t === 'Destacado') continue;
      if (HIDDEN_TAGS.includes(t)) continue;
      if (visibleTags.length >= remainingSlots) break;
      visibleTags.push(t);
    }
  }

  if (!statusMeta && visibleTags.length === 0) return null;

  const sizeClasses =
    size === 'sm'
      ? 'text-[10px] leading-tight px-2 py-[3px] tracking-[0.01em]'
      : 'text-[11px] leading-tight px-2.5 py-1 tracking-[0.01em]';

  return (
    <div
      className={`pointer-events-none absolute z-10 flex ${
        direction === 'row' ? 'flex-row flex-wrap items-center' : 'flex-col items-start'
      } gap-1 ${className}`}
    >
      {statusMeta && (
        <span
          className={`${statusMeta.bg} ${statusMeta.text} ${statusMeta.border} border ${sizeClasses} rounded-md font-semibold shadow-sm backdrop-blur-[2px]`}
        >
          {statusMeta.label}
        </span>
      )}
      {visibleTags.map((tag, idx) => {
        if (tag === '__featured__') {
          return (
            <span
              key={`featured-${idx}`}
              className={`inline-flex items-center gap-1 ${sizeClasses} rounded-md border border-warning-line bg-warning-soft font-semibold text-warning shadow-sm`}
            >
              <span
                className="material-symbols-outlined text-[11px] leading-none"
                style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
                aria-hidden="true"
              >
                star
              </span>
              Destacado
            </span>
          );
        }
        const style = getTagStyle(tag);
        return (
          <span
            key={`${tag}-${idx}`}
            className={`${style.bg} ${style.text} ${style.border} border ${sizeClasses} rounded-md font-semibold shadow-sm`}
          >
            {tag}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Aviso contextual de disponibilidad para modal rápido y ficha de producto.
 * Mantiene visible el estado sin bloquear la consulta por WhatsApp.
 */
export function AvailabilityNotice({ status }: { status?: string | null }) {
  const meta = status ? STATUS_STYLES[status] : undefined;
  if (!meta) return null;

  return (
    <div
      role="status"
      className={`mb-5 flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${meta.bg} ${meta.border} ${meta.text}`}
    >
      <span className="material-symbols-outlined mt-0.5 text-[17px] shrink-0" aria-hidden="true">
        info
      </span>
      <div className="min-w-0">
        <span className="font-semibold">{meta.label}:</span>{' '}
        <span>{meta.hint}</span>
      </div>
    </div>
  );
}

interface CustomizationLabelProps {
  options?: string[];
  variant?: 'modal' | 'full';
}

export function CustomizationLabel({
  options,
  variant = 'full',
  embroideryEnabled = false,
}: CustomizationLabelProps & { embroideryEnabled?: boolean }) {
  const EMBROIDERY = 'Bordado personalizado';
  const hasOption = Boolean(options?.includes(EMBROIDERY));

  /* El producto puede admitir bordado por `embroidery_enabled` sin tener la
     opción marcada en `customization_options`. En ese caso la etiqueta se pinta
     igual, con el texto de venta «con y sin bordado». */
  if (!hasOption && !embroideryEnabled) return null;

  if (variant === 'modal') {
    return (
      <div className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-line bg-surface-subtle py-1.5 pl-1.5 pr-3.5">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#FFF8E6] text-[#8a6a12] dark:bg-zinc-800 dark:text-[#e2c46a]"
          aria-hidden="true"
        >
          <span
            className="material-symbols-outlined text-[15px]"
            style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
          >
            check_circle
          </span>
        </span>
        <h4 className="text-[12.5px] font-semibold leading-none text-ink md:text-[13px]">
          Se vende con y sin bordado
        </h4>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface-subtle p-4 md:p-5">
      <h4 className="text-sm md:text-[15px] font-semibold text-ink mb-1 leading-tight">
        Bordado personalizado disponible
      </h4>
      <p className="text-xs md:text-[13px] text-ink-secondary leading-relaxed font-normal">
        Personalizado con logos de universidades, clínicas, hospitales y empresas
      </p>
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#FFF8E6] text-[#8a6a12] dark:bg-zinc-800 dark:text-[#e2c46a]"
          aria-hidden="true"
        >
          <span
            className="material-symbols-outlined text-[13px]"
            style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
          >
            check_circle
          </span>
        </span>
        <span className="text-xs font-semibold leading-none text-ink md:text-[13px]">
          Se vende con y sin bordado
        </span>
      </div>
    </div>
  );
}
