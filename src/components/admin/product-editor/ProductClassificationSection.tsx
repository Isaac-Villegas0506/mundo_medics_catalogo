'use client';

import React from 'react';
import { AUDIENCE_OPTIONS } from './types';

interface UniversityOption {
  id: string;
  name: string;
  short_name: string | null;
  logo_url?: string | null;
  /** Fase 49: universidad o instituto. */
  kind?: 'universidad' | 'instituto' | null;
}

interface CareerOption {
  id: string;
  name: string;
  university_id: string | null;
}

/* Logos locales de universidad como respaldo cuando la BD no trae logo_url. */
const LOCAL_UNI_LOGOS: Record<string, string> = {
  UTP: '/universities/utp.png',
  UCV: '/universities/ucv.png',
  USS: '/universities/uss.png',
  USAT: '/universities/usat.webp',
};

function localLogoFor(shortName: string | null | undefined): string | null {
  const key = (shortName || '').trim().toUpperCase();
  return LOCAL_UNI_LOGOS[key] ?? null;
}

interface ProductClassificationSectionProps {
  audience: '' | 'Hombre' | 'Mujer' | 'Unisex';
  onAudienceChange: (next: '' | 'Hombre' | 'Mujer' | 'Unisex') => void;
  universityId: string;
  onUniversityChange: (next: string) => void;
  careerIds: string[];
  onToggleCareer: (id: string) => void;
  universities: UniversityOption[];
  careers: CareerOption[];
}

/**
 * Clasificación del producto: público objetivo, logo de universidad y carreras.
 *
 * El flujo es explícito para que los filtros del catálogo se llenen con datos
 * reales:
 *  · Sin logo de universidad → producto general (university_id vacío).
 *  · Con logo de universidad → se elige la universidad y luego la carrera.
 *
 * Un producto puede estar en varias carreras, en una, o en ninguna.
 */
export default function ProductClassificationSection({
  audience,
  onAudienceChange,
  universityId,
  onUniversityChange,
  careerIds,
  onToggleCareer,
  universities,
  careers,
}: ProductClassificationSectionProps) {
  const hasUniversityLogo = universityId !== '';

  /* Las carreras son globales: se ofrecen todas, sin depender de la
     universidad. La universidad es un dato aparte del producto. */
  const availableCareers = careers;

  const selectUniversity = (id: string) => {
    onUniversityChange(id);
  };

  return (
    <div className="mm-panel mm-panel-pad">
      <h3 className="mb-1 font-semibold text-[#10244D]">Clasificación</h3>
      <p className="mb-4 text-xs text-[#7B879B]">
        Público objetivo, logo de universidad y carrera. Estos datos alimentan los
        filtros del catálogo de cada categoría.
      </p>

      {/* Público objetivo: clasificación obligatoria, no una etiqueta */}
      <fieldset className="mb-5">
        <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
          Público objetivo <span className="text-[#DC4B55]">*</span>
        </legend>
        <p className="mb-2.5 text-[11px] text-[#7B879B]">
          ¿Para quién es la prenda? Es una clasificación del producto, no una
          etiqueta: el cliente la usa para filtrar en el catálogo.
        </p>
        <div className="flex flex-wrap gap-2">
          {AUDIENCE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onAudienceChange(option)}
              aria-pressed={audience === option}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                audience === option
                  ? 'bg-[#2460DB] text-white'
                  : 'bg-[#F0F4FC] text-[#465775] hover:bg-[#E8ECF4]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        {!audience && (
          <p className="mt-2 text-[11px] font-medium text-[#DC4B55]">
            Elige Hombre, Mujer o Unisex antes de guardar.
          </p>
        )}
      </fieldset>

      {/* Logo de universidad: sí o no */}
      <fieldset className="mb-5">
        <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
          Logo de universidad o instituto
        </legend>
        <p className="mb-2.5 text-[11px] text-[#7B879B]">
          ¿La prenda lleva el logo bordado de una universidad o instituto?
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectUniversity('')}
            aria-pressed={!hasUniversityLogo}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              !hasUniversityLogo
                ? 'bg-[#2460DB] text-white'
                : 'bg-[#F0F4FC] text-[#465775] hover:bg-[#E8ECF4]'
            }`}
          >
            Sin logo
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasUniversityLogo && universities.length > 0) {
                selectUniversity(universities[0].id);
              }
            }}
            aria-pressed={hasUniversityLogo}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              hasUniversityLogo
                ? 'bg-[#2460DB] text-white'
                : 'bg-[#F0F4FC] text-[#465775] hover:bg-[#E8ECF4]'
            }`}
          >
            Con logo de universidad o instituto
          </button>
        </div>

        {!hasUniversityLogo && (
          <p className="mt-1.5 text-[11px] text-[#7B879B]">
            Producto general: aparecerá en las categorías que elijas, sin filtro de
            universidad ni instituto.
          </p>
        )}
      </fieldset>

      {/* Universidad: solo si lleva logo de universidad */}
      {hasUniversityLogo && (
        <div className="mb-5">
          <label className="mm-label">Universidad o instituto</label>
          <div className="flex flex-wrap gap-2">
            {universities.map((u) => {
              const active = universityId === u.id;
              const logoSrc = u.logo_url || localLogoFor(u.short_name);
              const isInstitute = u.kind === 'instituto';
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => selectUniversity(u.id)}
                  aria-pressed={active}
                  title={`${u.name}${isInstitute ? ' (instituto)' : ' (universidad)'}`}
                  className={`flex h-12 min-w-[92px] flex-col items-center justify-center gap-0.5 rounded-xl border px-3 transition-colors ${
                    active
                      ? 'border-[#2460DB] bg-[#EAF0FF]'
                      : 'border-[#E5EAF5] bg-white hover:bg-[#F0F4FC]'
                  }`}
                >
                  {logoSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoSrc}
                      alt={u.short_name || u.name}
                      className="h-6 w-auto max-w-[74px] object-contain"
                    />
                  ) : (
                    <span className="text-[12px] font-semibold text-[#10244D]">
                      {u.short_name || u.name}
                    </span>
                  )}
                  {isInstitute && (
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#245ED6]">
                      Instituto
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Carreras: solo si hay universidad o si existen carreras genéricas */}
      {availableCareers.length > 0 && (
        <div>
          <label className="mm-label">Carrera o especialidad</label>
          <div className="flex flex-wrap gap-1.5">
            {availableCareers.map((career) => {
              const active = careerIds.includes(career.id);
              return (
                <button
                  key={career.id}
                  type="button"
                  onClick={() => onToggleCareer(career.id)}
                  aria-pressed={active}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#2460DB] text-white'
                      : 'bg-[#F0F4FC] text-[#465775] hover:bg-[#E8ECF4]'
                  }`}
                >
                  {career.name}
                </button>
              );
            })}
          </div>
          {careerIds.length > 0 && (
            <p className="mt-2 text-[11px] text-[#7B879B]">
              {careerIds.length} carrera{careerIds.length === 1 ? '' : 's'} seleccionada
              {careerIds.length === 1 ? '' : 's'}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
