'use client';

import React, { useState } from 'react';
import type { AdminCategoryOption } from './types';
import { DEFAULT_MATERIAL_OPTIONS } from '@/utils/materials';

interface ProductBasicInfoSectionProps {
  name: string;
  internalCode: string;
  category: string;
  description: string;
  /** Fase 51: varias calidades de tela por producto. */
  materials: string[];
  /** Lista configurable de materiales (desde Ajustes). */
  materialOptions?: string[];
  careInstructions: string;
  categories: AdminCategoryOption[];
  onNameChange: (value: string) => void;
  onInternalCodeChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onMaterialsChange: (next: string[]) => void;
  /** Crea una calidad de tela nueva: la añade al producto y a la lista de Ajustes. */
  onCreateMaterial?: (option: string) => void | Promise<void>;
  onCareInstructionsChange: (value: string) => void;
}

/** Sección de datos básicos del producto (nombre, SKU, categoría y descripción). */
export default function ProductBasicInfoSection({
  name,
  internalCode,
  category,
  description,
  materials,
  materialOptions,
  careInstructions,
  categories,
  onNameChange,
  onInternalCodeChange,
  onCategoryChange,
  onDescriptionChange,
  onMaterialsChange,
  onCreateMaterial,
  onCareInstructionsChange,
}: ProductBasicInfoSectionProps) {
  const options =
    materialOptions && materialOptions.length > 0
      ? materialOptions
      : [...DEFAULT_MATERIAL_OPTIONS];

  const [addingMaterial, setAddingMaterial] = useState(false);
  const [newMaterial, setNewMaterial] = useState('');
  const [materialError, setMaterialError] = useState<string | null>(null);

  const toggleMaterial = (option: string) => {
    const exists = materials.some((m) => m.toLowerCase() === option.toLowerCase());
    onMaterialsChange(
      exists
        ? materials.filter((m) => m.toLowerCase() !== option.toLowerCase())
        : [...materials, option]
    );
  };

  const submitNewMaterial = async () => {
    const clean = newMaterial.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setMaterialError('Escribe el nombre de la tela.');
      return;
    }
    const already = options.some((o) => o.toLowerCase() === clean.toLowerCase());
    if (already) {
      setMaterialError('Esa tela ya está en la lista.');
      return;
    }
    setMaterialError(null);
    if (onCreateMaterial) {
      await onCreateMaterial(clean);
    } else {
      onMaterialsChange([...materials, clean]);
    }
    setNewMaterial('');
    setAddingMaterial(false);
  };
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

        {/* Fase 46 / Fase 51 — Calidad de tela (varias) y cuidados. Se muestran
            en el modal y en la ficha. */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="mm-label mb-0">Calidad de tela</label>
            {materials.length > 0 && (
              <span className="text-[10px] font-medium text-[#7B879B]">
                {materials.length} seleccionada{materials.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <p className="mb-2 text-[11px] text-[#7B879B]">
            Puedes marcar varias telas para el mismo producto (por ejemplo Antifluido y Drill).
          </p>
          <div className="flex flex-wrap gap-1.5">
            {options.map((option) => {
              const active = materials.some((m) => m.toLowerCase() === option.toLowerCase());
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => toggleMaterial(option)}
                  aria-pressed={active}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#2460DB] bg-[#EAF0FF] text-[#245ED6]'
                      : 'border-[#E5EAF5] bg-white text-[#465775] hover:bg-[#F0F4FC]'
                  }`}
                >
                  {active ? '✓ ' : ''}{option}
                </button>
              );
            })}
            {!addingMaterial && (
              <button
                type="button"
                onClick={() => {
                  setAddingMaterial(true);
                  setMaterialError(null);
                }}
                className="rounded-full border border-dashed border-[#B9C6DE] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#245ED6] transition-colors hover:bg-[#F0F4FC]"
              >
                + Añadir material
              </button>
            )}
          </div>

          {addingMaterial && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newMaterial}
                onChange={(e) => {
                  setNewMaterial(e.target.value);
                  if (materialError) setMaterialError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void submitNewMaterial();
                  }
                  if (e.key === 'Escape') {
                    setAddingMaterial(false);
                    setNewMaterial('');
                    setMaterialError(null);
                  }
                }}
                maxLength={40}
                autoFocus
                className="mm-input h-8 max-w-[200px] py-1 text-[12px]"
                placeholder="Ej. Piqué, Lino, Jersey…"
                aria-label="Nombre del nuevo material"
              />
              <button
                type="button"
                onClick={() => void submitNewMaterial()}
                className="rounded-full border border-[#2460DB] bg-[#EAF0FF] px-3 py-1.5 text-[11px] font-semibold text-[#245ED6] transition-colors hover:bg-[#DCE7FF]"
              >
                Añadir
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingMaterial(false);
                  setNewMaterial('');
                  setMaterialError(null);
                }}
                className="rounded-full border border-[#E5EAF5] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#465775] transition-colors hover:bg-[#F0F4FC]"
              >
                Cancelar
              </button>
            </div>
          )}

          {materialError && (
            <p role="alert" className="mt-1.5 text-[11px] font-medium text-[#DC4B55]">
              {materialError}
            </p>
          )}

          {materials.length > 0 && (
            <p className="mt-2 text-[11px] text-[#7B879B]">
              {materials.join(' · ')}
            </p>
          )}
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
