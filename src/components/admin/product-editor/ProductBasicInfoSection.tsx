'use client';

import React from 'react';
import type { AdminCategoryOption } from './types';

interface ProductBasicInfoSectionProps {
  name: string;
  internalCode: string;
  category: string;
  description: string;
  categories: AdminCategoryOption[];
  onNameChange: (value: string) => void;
  onInternalCodeChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
}

/** Sección de datos básicos del producto (nombre, SKU, categoría y descripción). */
export default function ProductBasicInfoSection({
  name,
  internalCode,
  category,
  description,
  categories,
  onNameChange,
  onInternalCodeChange,
  onCategoryChange,
  onDescriptionChange,
}: ProductBasicInfoSectionProps) {
  return (
    <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
      <h3 className="mb-5 font-semibold text-[#10244D]">Información General</h3>

      <div className="flex flex-col gap-4">
        <div>
          <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
            Nombre del producto
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            className="w-full rounded-xl border border-transparent bg-[#F5F7FC] px-4 py-3 text-sm text-[#10244D] outline-none transition-all focus:border-[#E5EAF5] focus:bg-white"
            placeholder="Ej. Bata Premium Elite"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
              Código Interno (SKU)
            </label>
            <input
              type="text"
              value={internalCode}
              onChange={(e) => onInternalCodeChange(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F5F7FC] px-4 py-3 font-mono text-sm text-[#10244D] outline-none transition-all focus:border-[#E5EAF5] focus:bg-white"
              placeholder="SKU-123"
            />
          </div>
          <div>
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
              Categoría
            </label>
            <select
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full appearance-none rounded-xl border border-transparent bg-[#F5F7FC] px-4 py-3 text-sm text-[#10244D] outline-none transition-all focus:border-[#E5EAF5] focus:bg-white"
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
              Descripción
            </label>
            <span
              className={`text-[10px] font-medium ${
                description.length >= 70 ? 'text-red-400' : 'text-[#AAB3C2]'
              }`}
            >
              {description.length}/70
            </span>
          </div>
          <textarea
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            maxLength={70}
            rows={4}
            className="w-full resize-none rounded-xl border border-transparent bg-[#F5F7FC] px-4 py-3 text-sm text-[#10244D] outline-none transition-all focus:border-[#E5EAF5] focus:bg-white"
            placeholder="Describe las características principales..."
          />
        </div>
      </div>
    </div>
  );
}
