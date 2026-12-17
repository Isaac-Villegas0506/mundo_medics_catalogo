'use client';

import React from 'react';
import {
  EMBROIDERY_LOCATIONS,
  formatSoles,
  type EmbroideryLocationId,
} from '@/utils/embroidery';

interface EmbroiderySelectorProps {
  /** Ubicaciones elegidas. Vacío = sin bordado. */
  selected: string[];
  onChange: (next: string[]) => void;
  /** Precio por prenda, leído de `settings.embroidery_price`. */
  unitPrice: number;
}

/**
 * Selector visual de ubicación del bordado.
 *
 * Se dibuja la prenda dos veces (frente y espalda) y cada zona es un botón
 * sobre el esquema, no una lista suelta. El cliente ve dónde va el bordado
 * en vez de leer ocho etiquetas.
 *
 * El precio se cobra UNA vez por prenda: elegir varias zonas no lo multiplica.
 */
export default function EmbroiderySelector({
  selected,
  onChange,
  unitPrice,
}: EmbroiderySelectorProps) {
  const toggle = (id: EmbroideryLocationId) => {
    onChange(
      selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
    );
  };

  const hasEmbroidery = selected.length > 0;
  const front = EMBROIDERY_LOCATIONS.filter((l) => l.view === 'front');
  const back = EMBROIDERY_LOCATIONS.filter((l) => l.view === 'back');

  const zoneClass = (id: string) =>
    [
      'absolute flex items-center justify-center rounded-full border text-[10px] font-semibold transition-[transform,background-color,color,border-color] duration-150',
      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]',
      selected.includes(id)
        ? 'border-[#2460DB] bg-[#2460DB] text-white shadow-md scale-105'
        : 'border-line bg-white/90 text-ink-secondary hover:border-[#2460DB]/40 hover:bg-white',
    ].join(' ');

  return (
    <section className="rounded-2xl border border-line bg-surface-subtle p-4 md:py-3">
      <header className="mb-3 md:mb-1.5">
        <h3 className="text-sm font-semibold text-ink">¿Dónde deseas tu bordado?</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-secondary">
          Selecciona la ubicación en la que deseas personalizar tu uniforme. El bordado
          personalizado tiene un costo adicional de {formatSoles(unitPrice)} por prenda,
          sin importar cuántas ubicaciones elijas.
        </p>
      </header>

      <div className="flex flex-col md:flex-row md:items-start md:gap-6">
      <div className="flex items-start justify-center gap-6 md:shrink-0">
        {/* ── Frente ─────────────────────────────────────────────────────── */}
        <figure className="flex flex-col items-center md:origin-top md:scale-[0.86] md:-mb-[26px]">
          <div className="relative h-[190px] w-[120px]">
            <svg viewBox="0 0 120 190" className="absolute inset-0 h-full w-full" aria-hidden="true">
              {/* Camisa: cuerpo, mangas y cuello */}
              <path
                d="M42 16 L30 22 L14 40 L22 58 L32 50 L32 172 Q60 180 88 172 L88 50 L98 58 L106 40 L90 22 L78 16 Q60 30 42 16 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-line-strong"
              />
              <path d="M42 16 Q60 34 78 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-line-strong" />
            </svg>

            {/* Zonas del frente */}
            <button type="button" onClick={() => toggle('chest-left')} aria-pressed={selected.includes('chest-left')}
              aria-label="Pecho izquierdo" className={`${zoneClass('chest-left')} left-[30px] top-[52px] size-8`}>P</button>
            <button type="button" onClick={() => toggle('chest-right')} aria-pressed={selected.includes('chest-right')}
              aria-label="Pecho derecho" className={`${zoneClass('chest-right')} right-[30px] top-[52px] size-8`}>P</button>
            <button type="button" onClick={() => toggle('front-center')} aria-pressed={selected.includes('front-center')}
              aria-label="Parte frontal central" className={`${zoneClass('front-center')} left-1/2 top-[86px] size-8 -translate-x-1/2`}>C</button>
            <button type="button" onClick={() => toggle('sleeve-left')} aria-pressed={selected.includes('sleeve-left')}
              aria-label="Manga izquierda" className={`${zoneClass('sleeve-left')} left-[8px] top-[46px] size-8`}>M</button>
            <button type="button" onClick={() => toggle('sleeve-right')} aria-pressed={selected.includes('sleeve-right')}
              aria-label="Manga derecha" className={`${zoneClass('sleeve-right')} right-[8px] top-[46px] size-8`}>M</button>
            <button type="button" onClick={() => toggle('side-left')} aria-pressed={selected.includes('side-left')}
              aria-label="Costado izquierdo" className={`${zoneClass('side-left')} left-[26px] top-[126px] size-8`}>L</button>
            <button type="button" onClick={() => toggle('side-right')} aria-pressed={selected.includes('side-right')}
              aria-label="Costado derecho" className={`${zoneClass('side-right')} right-[26px] top-[126px] size-8`}>R</button>
          </div>
          <figcaption className="mt-1 text-[11px] font-medium text-ink-muted">Frente</figcaption>
        </figure>

        {/* ── Espalda ────────────────────────────────────────────────────── */}
        <figure className="flex flex-col items-center md:origin-top md:scale-[0.86] md:-mb-[26px]">
          <div className="relative h-[190px] w-[120px]">
            <svg viewBox="0 0 120 190" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M42 16 L30 22 L14 40 L22 58 L32 50 L32 172 Q60 180 88 172 L88 50 L98 58 L106 40 L90 22 L78 16 Q60 24 42 16 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-line-strong"
              />
            </svg>
            <button type="button" onClick={() => toggle('back')} aria-pressed={selected.includes('back')}
              aria-label="Espalda" className={`${zoneClass('back')} left-1/2 top-[80px] size-8 -translate-x-1/2`}>E</button>
          </div>
          <figcaption className="mt-1 text-[11px] font-medium text-ink-muted">Espalda</figcaption>
        </figure>
      </div>

      <div className="md:min-w-0 md:flex-1">
      {/* Leyenda de zonas para que las iniciales no dependan de adivinar */}
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-ink-muted md:mt-0 md:gap-x-3 md:gap-y-1 md:text-[10.5px]">
        {[...front, ...back].map((l) => (
          <li key={l.id}>
            <span className="font-semibold text-ink-secondary">{l.label.charAt(0)}</span>{' '}
            {l.label}
          </li>
        ))}
      </ul>

      {/* Resumen y opción de no bordar */}
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 md:mt-4 md:flex-col md:items-start md:gap-2">
        <button
          type="button"
          onClick={() => onChange([])}
          className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
            hasEmbroidery
              ? 'text-ink-secondary hover:bg-surface-muted'
              : 'bg-[#2460DB] text-white'
          }`}
        >
          Sin bordado
        </button>

        <p className="text-right text-[12px] text-ink-secondary">
          {hasEmbroidery ? (
            <>
              <span className="font-semibold text-ink">
                {selected.length} {selected.length === 1 ? 'ubicación' : 'ubicaciones'}
              </span>
              {' · '}
              <span className="font-semibold text-ink">+{formatSoles(unitPrice)}</span>
            </>
          ) : (
            'Sin costo adicional'
          )}
        </p>
      </div>
      </div>
      </div>
    </section>
  );
}
