'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { AVAILABLE_SIZES, type ColorVariant } from './types';

interface ProductVariantsSectionProps {
  sizes: string[];
  colorVariants: ColorVariant[];
  uploadingColorHex: string | null;
  /** El producto se marca como de un solo color (etiqueta «Color único»). */
  singleColor: boolean;
  onToggleSingleColor: (next: boolean) => void;
  onToggleSize: (size: string) => void;
  onAddColorVariant: (hex: string, name: string) => boolean;
  onRemoveColorVariant: (hex: string) => void;
  onRenameColorVariant: (hex: string, name: string) => void;
  onUploadColorImage: (hex: string, file: File) => void;
  onRemoveColorImage: (hex: string) => void;
}

/** Sección de tallas y variantes de color (tono + nombre + foto por color). */
export default function ProductVariantsSection({
  sizes,
  colorVariants,
  uploadingColorHex,
  singleColor,
  onToggleSingleColor,
  onToggleSize,
  onAddColorVariant,
  onRemoveColorVariant,
  onRenameColorVariant,
  onUploadColorImage,
  onRemoveColorImage,
}: ProductVariantsSectionProps) {
  const [newColorHex, setNewColorHex] = useState('#000000');
  const [newColorName, setNewColorName] = useState('');

  const handleAdd = () => {
    const added = onAddColorVariant(newColorHex, newColorName);
    if (added) {
      setNewColorName('');
      setNewColorHex('#000000');
    }
  };

  return (
    <div className="mm-panel mm-panel-pad">
      <h3 className="mb-5 font-semibold text-[#10244D]">Variantes</h3>

      <div className="flex flex-col gap-6">
        <div>
          <label className="mb-3 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
            Tallas Disponibles
          </label>
          <div className="flex flex-wrap gap-2">
            {AVAILABLE_SIZES.map((size) => {
              const active = sizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => onToggleSize(size)}
                  aria-pressed={active}
                  className={`h-10 w-12 rounded-xl text-sm font-semibold transition-all ${
                    active
                      ? 'bg-[#2460DB] text-white shadow-sm'
                      : 'bg-[#F0F4FC] text-[#465775] hover:bg-[#E8ECF4]'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#AAB3C2]">
            Variantes de color
          </label>

          <label className="mb-3 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E5EAF5] bg-white p-3">
            <input
              type="checkbox"
              checked={singleColor}
              onChange={(e) => onToggleSingleColor(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[#2460DB]"
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-[#10244D]">Color único</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-[#AAB3C2]">
                La tarjeta muestra la etiqueta «Color único» en lugar de círculos de color.
              </span>
            </span>
          </label>

          {singleColor ? (
            <p className="rounded-xl bg-[#F5F7FC] px-3 py-2.5 text-[12px] text-[#AAB3C2]">
              Producto marcado como de color único. Desmarca la casilla para gestionar varias
              variantes de color.
            </p>
          ) : (
            <>
              <p className="mb-3 text-[11px] leading-relaxed text-[#AAB3C2]">
                Añade un tono, ponle nombre y sube la foto de la prenda en ese color.
              </p>

          {colorVariants.length > 0 && (
            <div className="mb-4 flex flex-col gap-2">
              {colorVariants.map((v) => {
                const isUploading = uploadingColorHex === v.hex;
                return (
                  <div
                    key={v.hex}
                    className="flex items-center gap-2.5 rounded-2xl border border-[#E5EAF5] bg-white p-2.5"
                  >
                    <span
                      className="size-9 shrink-0 rounded-full border border-[#E5EAF5] shadow-sm"
                      style={{ background: v.hex }}
                      title={v.hex}
                    />

                    {v.image ? (
                      <div className="relative shrink-0">
                        <div className="relative size-9 overflow-hidden rounded-lg border border-[#E5EAF5] bg-[#F0F4FC]">
                          <Image src={v.image} alt={`Color ${v.name}`} fill sizes="36px" className="object-cover" />
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveColorImage(v.hex)}
                          aria-label={`Quitar la foto de ${v.name}`}
                          className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-black text-white shadow-sm"
                        >
                          <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    ) : (
                      <label
                        className={`flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#F0F4FC] px-2 text-[11px] font-medium text-[#465775] transition-colors hover:bg-[#E8ECF4] ${
                          isUploading ? 'pointer-events-none opacity-60' : ''
                        }`}
                        title="Añadir foto de este color"
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) onUploadColorImage(v.hex, file);
                            e.target.value = '';
                          }}
                        />
                        {isUploading ? (
                          <span className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-[#AAB3C2] border-t-[#465775]" />
                        ) : (
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            add_photo_alternate
                          </span>
                        )}
                        {isUploading ? 'Subiendo' : 'Foto'}
                      </label>
                    )}

                    <input
                      type="text"
                      value={v.name}
                      onChange={(e) => onRenameColorVariant(v.hex, e.target.value)}
                      placeholder="Nombre del color"
                      className="min-w-0 flex-1 rounded-lg border border-transparent bg-[#F5F7FC] px-2.5 py-2 text-[13px] text-[#10244D] outline-none transition-colors focus:border-[#E5EAF5] focus:bg-white"
                    />

                    <button
                      type="button"
                      onClick={() => onRemoveColorVariant(v.hex)}
                      aria-label={`Quitar ${v.name || v.hex}`}
                      className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#AAB3C2] transition-colors hover:bg-[#FDF2F3] hover:text-[#DC4B55]"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {colorVariants.length === 0 && (
            <p className="mb-3 rounded-xl bg-[#F5F7FC] px-3 py-2.5 text-[12px] text-[#AAB3C2]">
              Aún no hay variantes. Añade la primera abajo.
            </p>
          )}

          <div className="rounded-2xl border border-dashed border-[#DCE3F08d0] bg-[#F5F7FC] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative size-10 shrink-0 overflow-hidden rounded-full border border-[#E5EAF5] shadow-sm">
                <div className="absolute inset-0" style={{ backgroundColor: newColorHex }} />
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  aria-label="Elegir tono"
                  className="absolute inset-[-10px] size-16 cursor-pointer border-none opacity-0 outline-none"
                  title="Elegir tono"
                />
              </div>

              <input
                type="text"
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                maxLength={7}
                aria-label="Código hexadecimal"
                className="w-[92px] shrink-0 rounded-xl bg-white px-3 py-2.5 font-mono text-[13px] uppercase text-[#10244D] outline-none ring-1 ring-[#E5EAF5] transition-colors focus:ring-[#10244D]"
                placeholder="#000000"
              />

              <input
                type="text"
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAdd();
                  }
                }}
                placeholder="Nombre · ej. Rojo vino"
                aria-label="Nombre del color"
                className="min-w-[140px] flex-1 rounded-xl bg-white px-3 py-2.5 text-[13px] text-[#10244D] outline-none ring-1 ring-[#E5EAF5] transition-colors focus:ring-[#10244D]"
              />

              <button
                type="button"
                onClick={handleAdd}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2460DB] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#1D4ED8] active:scale-95"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add
                </span>
                Añadir
              </button>
            </div>

            <p className="mt-2 text-[10px] text-[#AAB3C2]">
              Después de añadirla podrás subir la foto de ese color.
            </p>
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
