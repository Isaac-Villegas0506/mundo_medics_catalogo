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
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ece9e2] bg-white p-4 md:flex-row md:items-center md:p-5">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/products"
          aria-label="Volver a productos"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[#ece9e2] bg-white text-[#555] transition-colors hover:text-[#1a1a1a]"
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
          <h2 className="truncate text-[18px] font-semibold tracking-tight text-[#1a1a1a] md:text-[20px]">
            {isNew ? 'Nuevo Producto' : 'Editar Producto'}
          </h2>
          <span className="text-[11px] uppercase tracking-wider text-[#aaa]">
            {internalCode || 'Borrador'}
          </span>
        </div>
      </div>
      <div className="flex gap-2">
        <Link
          href="/admin/products"
          className="flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold text-[#555] transition-colors hover:bg-[#f4f2f0] md:flex-none"
        >
          Cancelar
        </Link>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-xl bg-[#1a1a1a] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#333] disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar Cambios'}
        </button>
      </div>
    </div>
  );
}
