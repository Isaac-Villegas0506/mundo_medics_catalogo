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
      <div className="rounded-[24px] border border-black/5 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <h3 className="mb-5 font-semibold text-[#1a1a1a]">Estado</h3>
        <div className="flex flex-col gap-2">
          {STATUS_OPTIONS.map((s) => (
            <label
              key={s}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-black/5 hover:bg-[#f8f8f6]"
            >
              <input
                type="radio"
                name="status"
                value={s}
                checked={status === s}
                onChange={() => onStatusChange(s)}
                className="h-4 w-4 text-[#1a1a1a] focus:ring-[#1a1a1a]"
              />
              <span className="text-sm font-medium text-[#1a1a1a]">{s}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-[24px] border border-black/5 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <h3 className="mb-5 font-semibold text-[#1a1a1a]">Etiquetas (Badges)</h3>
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
                    ? 'border-[#1a1a1a] bg-[#1a1a1a] text-white'
                    : 'border-[#e0e0e0] bg-white text-[#555] hover:bg-[#f8f8f6]'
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

      <div className="rounded-[24px] border border-black/5 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <h3 className="mb-5 font-semibold text-[#1a1a1a]">Personalización</h3>
        <p className="mb-4 text-[11px] leading-relaxed text-[#888]">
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
                    ? 'border-[#1f4ed8]/20 bg-[#e8f1ff]'
                    : 'border-transparent bg-[#f8f8f6] hover:border-black/5'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => onToggleCustomization(option)}
                  className="h-4 w-4 rounded text-[#1f4ed8] focus:ring-[#1f4ed8]"
                />
                <span className={`text-sm font-medium ${active ? 'text-[#1f4ed8]' : 'text-[#1a1a1a]'}`}>
                  {option}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="rounded-[24px] border border-[#ece9e2] bg-gradient-to-br from-[#f8f8f6] to-[#f4f2f0] p-6">
        <div className="mb-2 flex items-center gap-3">
          <span className="material-symbols-outlined text-[20px] text-[#aaa]" aria-hidden="true">
            info
          </span>
          <h3 className="text-sm font-semibold text-[#555]">Auditoría</h3>
        </div>
        <p className="text-[11px] leading-relaxed text-[#888]">
          Los cambios se guardarán en la base de datos central. Las imágenes se subirán y alojarán en ImageKit y se servirán optimizadas.
        </p>
      </div>
    </div>
  );
}
