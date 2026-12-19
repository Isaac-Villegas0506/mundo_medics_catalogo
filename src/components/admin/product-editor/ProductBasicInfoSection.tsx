'use client';

import React from 'react';
import type { AdminCategoryOption } from './types';

interface ProductBasicInfoSectionProps {
  name: string;
  internalCode: string;
  category: string;
  description: string;
  material: string;
  careInstructions: string;
  categories: AdminCategoryOption[];
  onNameChange: (value: string) => void;
  onInternalCodeChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onMaterialChange: (value: string) => void;
  onCareInstructionsChange: (value: string) => void;
}

/** Calidades de tela habituales. El campo admite cualquier otro texto. */
const MATERIAL_OPTIONS = ['Antifluido', 'Drill', 'Tafeta'] as const;

/** Sección de datos básicos del producto (nombre, SKU, categoría y descripción). */
export default function ProductBasicInfoSection({
  name,
  internalCode,
  category,
  description,
  material,
  careInstructions,
  categories,
  onNameChange,
  onInternalCodeChange,
  onCategoryChange,
  onDescriptionChange,
  onMaterialChange,
  onCareInstructionsChange,
}: ProductBasicInfoSectionProps) {
  return (
    <div className="mm-panel mm-panel-pad">
      <h3 className="mb-5 font-semibold text-[#10244D]">Información General</h3>

      <div className="flex flex-col gap-4">
        <div>
          <label className="mm-label">
            Nombre del producto
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            className="mm-input"
            placeholder="Ej. Bata Premium Elite"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mm-label">
              Código Interno (SKU)
            </label>
            <input
              type="text"
              value={internalCode}
              onChange={(e) => onInternalCodeChange(e.target.value)}
              className="mm-input font-mono"
              placeholder="SKU-123"
            />
          </div>
          <div>
            <label className="mm-label">
              Categoría
            </label>
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="mm-input appearance-none"
            >
              <option value="">Seleccionar...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="mm-label">
              Descripción
            </label>
            <span
              className={`text-[10px] font-medium ${
                description.length >= 148 ? 'text-red-400' : 'text-[#AAB3C2]'
              }`}
            >
              {description.length}/148
            </span>
          </div>
          <textarea
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            maxLength={148}
            rows={4}
            className="mm-input resize-none"
            placeholder="Describe las características principales..."
          />
        </div>

        {/* Fase 46 — Calidad de tela y cuidados. Se muestran en el modal y en la ficha. */}
        <div>
          <label className="mm-label">Calidad de tela</label>
          <input
            type="text"
            value={material}
            onChange={(e) => onMaterialChange(e.target.value)}
            className="mm-input"
            placeholder="Ej. Antifluido"
            list="material-options"
          />
          <datalist id="material-options">
            {MATERIAL_OPTIONS.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MATERIAL_OPTIONS.map((option) => {
              const active = material.trim().toLowerCase() === option.toLowerCase();
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onMaterialChange(option)}
                  aria-pressed={active}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#2460DB] bg-[#EAF0FF] text-[#245ED6]'
                      : 'border-[#E5EAF5] bg-white text-[#465775] hover:bg-[#F0F4FC]'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mm-label">Cuidados de la prenda</label>
          <textarea
            value={careInstructions}
            onChange={(e) => onCareInstructionsChange(e.target.value)}
            rows={2}
            className="mm-input resize-none"
            placeholder="Ej. Lavar a mano, no usar lejía."
          />
        </div>
      </div>
    </div>
  );
}
