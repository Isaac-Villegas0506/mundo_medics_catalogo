'use client';

import React from 'react';
import { AUDIENCE_OPTIONS } from './types';

interface UniversityOption {
  id: string;
  name: string;
  short_name: string | null;
}

interface CareerOption {
  id: string;
  name: string;
  university_id: string | null;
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
 * Clasificación del producto: público objetivo, universidad y carreras.
 *
 * Los campos son CONDICIONALES, como pide la Fase 5.2:
 *  · Sin universidad, no se muestran carreras (no tiene sentido elegirlas).
 *  · Sin universidad, el producto es "general" y así se indica.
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
  /* Carreras disponibles: las de la universidad elegida, más las genéricas
     (sin universidad) que sirven para productos de uso general. */
  const availableCareers = careers.filter(
    (c) => c.university_id === null || c.university_id === universityId
  );

  return (
    <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
      <h3 className="mb-1 font-semibold text-[#10244D]">Clasificación</h3>
      <p className="mb-4 text-xs text-[#7B879B]">
        Público objetivo, universidad y carreras. Ningún campo es obligatorio: un
        producto general puede quedarse sin universidad.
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

      {/* Universidad */}
      <div className="mb-5">
        <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
          Universidad
        </label>
        <select
          value={universityId}
          onChange={(e) => onUniversityChange(e.target.value)}
          className="w-full rounded-xl border border-transparent bg-[#F5F7FC] px-4 py-2.5 text-sm text-[#10244D] outline-none transition-all focus:border-[#E5EAF5] focus:bg-white"
        >
          <option value="">Producto general (sin universidad)</option>
          {universities.map((u) => (
            <option key={u.id} value={u.id}>
              {u.short_name ? `${u.short_name} — ${u.name}` : u.name}
            </option>
          ))}
        </select>
        {!universityId && (
          <p className="mt-1.5 text-[11px] text-[#7B879B]">
            Producto general: aparecerá en las categorías que elijas, sin filtro de
            universidad.
          </p>
        )}
      </div>

      {/* Carreras: solo si hay universidad o si existen carreras genéricas */}
      {availableCareers.length > 0 && (
        <div>
          <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
            Carreras profesionales
          </label>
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
                  {career.university_id === null && (
                    <span className="ml-1 opacity-60">(general)</span>
                  )}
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
