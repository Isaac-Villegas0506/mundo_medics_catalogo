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
      </div>
    </div>
  );
}
