'use client';

import React from 'react';
import Link from 'next/link';

interface ProductEditorHeaderProps {
  isNew: boolean;
  internalCode: string;
  saving: boolean;
  onSave: () => void;
}

/** Cabecera fija del editor de producto con acciones principales. */
export default function ProductEditorHeader({
  isNew,
  internalCode,
  saving,
  onSave,
}: ProductEditorHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF5] bg-white p-4 md:flex-row md:items-center md:p-5">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/products"
          aria-label="Volver a productos"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[#E5EAF5] bg-white text-[#465775] transition-colors hover:text-[#10244D]"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ fontVariationSettings: "'wght' 300" }}
            aria-hidden="true"
          >
            arrow_back
          </span>
        </Link>
        <div className="min-w-0">
          <h2 className="truncate text-[18px] font-semibold tracking-tight text-[#10244D] md:text-[20px]">
            {isNew ? 'Nuevo Producto' : 'Editar Producto'}
          </h2>
          <span className="text-[11px] uppercase tracking-wider text-[#AAB3C2]">
            {internalCode || 'Borrador'}
          </span>
        </div>
      </div>
      <div className="flex gap-2">
        <Link
          href="/admin/products"
          className="flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold text-[#465775] transition-colors hover:bg-[#F0F4FC] md:flex-none"
        >
          Cancelar
        </Link>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-xl bg-[#2460DB] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>
    </div>
  );
}
