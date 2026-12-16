'use client';

import React from 'react';
import { AVAILABLE_CUSTOMIZATIONS, AVAILABLE_TAGS, STATUS_OPTIONS } from './types';

interface ProductSidebarSectionProps {
  status: string;
  tags: string[];
  customizationOptions: string[];
  onStatusChange: (status: string) => void;
  onToggleTag: (tag: string) => void;
  onToggleCustomization: (option: string) => void;
}

/** Columna lateral del editor: estado, etiquetas, personalización y auditoría. */
export default function ProductSidebarSection({
  status,
  tags,
  customizationOptions,
  onStatusChange,
  onToggleTag,
  onToggleCustomization,
}: ProductSidebarSectionProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
        <h3 className="mb-5 font-semibold text-[#10244D]">Estado</h3>
        <div className="flex flex-col gap-2">
          {STATUS_OPTIONS.map((s) => (
            <label
              key={s}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-[#E5EAF5] hover:bg-[#F5F7FC]"
            >
              <input
                type="radio"
                name="status"
                value={s}
                checked={status === s}
                onChange={() => onStatusChange(s)}
                className="h-4 w-4 text-[#10244D] focus:ring-[#10244D]"
              />
              <span className="text-sm font-medium text-[#10244D]">{s}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
        <h3 className="mb-5 font-semibold text-[#10244D]">Etiquetas (Badges)</h3>
        <div className="flex flex-wrap gap-2">
          {AVAILABLE_TAGS.map((tag) => {
            const active = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onToggleTag(tag)}
                aria-pressed={active}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#10244D] bg-[#2460DB] text-white'
                    : 'border-[#E5EAF5] bg-white text-[#465775] hover:bg-[#F5F7FC]'
                }`}
              >
                {active && (
                  <span
                    className="material-symbols-outlined mr-1 align-middle text-[12px]"
                    style={{ fontVariationSettings: "'wght' 600" }}
                    aria-hidden="true"
                  >
                    check
                  </span>
                )}
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
        <h3 className="mb-5 font-semibold text-[#10244D]">Personalización</h3>
        <p className="mb-4 text-[11px] leading-relaxed text-[#7B879B]">
          Activa las opciones de personalización disponibles para este producto. Se mostrarán como etiqueta destacada en la tarjeta y vista de detalle.
        </p>
        <div className="flex flex-col gap-2">
          {AVAILABLE_CUSTOMIZATIONS.map((option) => {
            const active = customizationOptions.includes(option);
            return (
              <label
                key={option}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${
                  active
                    ? 'border-[#2460DB]/20 bg-[#EAF0FF]'
                    : 'border-transparent bg-[#F5F7FC] hover:border-[#E5EAF5]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => onToggleCustomization(option)}
                  className="h-4 w-4 rounded text-[#2460DB] focus:ring-[#2460DB]"
                />
                <span className={`text-sm font-medium ${active ? 'text-[#2460DB]' : 'text-[#10244D]'}`}>
                  {option}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="rounded-[24px] border border-[#E5EAF5] bg-gradient-to-br from-[#F5F7FC] to-[#F0F4FC] p-6">
        <div className="mb-2 flex items-center gap-3">
          <span className="material-symbols-outlined text-[20px] text-[#AAB3C2]" aria-hidden="true">
            info
          </span>
          <h3 className="text-sm font-semibold text-[#465775]">Auditoría</h3>
        </div>
        <p className="text-[11px] leading-relaxed text-[#7B879B]">
          Los cambios se guardarán en la base de datos central. Las imágenes se subirán y alojarán en ImageKit y se servirán optimizadas.
        </p>
      </div>
    </div>
  );
}
