'use client';

import React from 'react';
import Image from 'next/image';
import type { UploadingFile } from './types';

interface ProductMediaSectionProps {
  gallery: string[];
  uploadingFiles: UploadingFile[];
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUpdateGallery: (next: string[]) => void;
}

/** Galería de imágenes del editor con subida, orden táctil y portada principal. */
export default function ProductMediaSection({
  gallery,
  uploadingFiles,
  onUpload,
  onUpdateGallery,
}: ProductMediaSectionProps) {
  return (
    <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
      <div className="mb-5 flex items-center justify-between">
        <h3 className="font-semibold text-[#10244D]">Galería de Imágenes</h3>
        <label className="cursor-pointer rounded-lg bg-[#F0F4FC] px-3 py-1.5 text-xs font-semibold text-[#465775] transition-colors hover:bg-[#E8ECF4]">
          Subir Fotos
          <input type="file" multiple accept="image/*" className="hidden" onChange={onUpload} />
        </label>
      </div>

      <ul className="flex flex-wrap gap-3 pb-2">
        {gallery.map((url, i) => (
          <li
            key={`${i}-${url}`}
            className="flex w-28 shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E5EAF5] bg-[#F5F7FC] sm:w-32"
          >
            <div className="relative aspect-square w-full bg-[#F0F4FC]">
              <Image src={url} alt={`Foto ${i + 1}`} fill sizes="128px" className="object-cover" />

              {i === 0 && (
                <div className="absolute left-1.5 top-1.5 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-bold shadow-sm">
                  Principal
                </div>
              )}

              <button
                type="button"
                onClick={() => onUpdateGallery(gallery.filter((_, idx) => idx !== i))}
                aria-label={`Eliminar foto ${i + 1}`}
                className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-[#DC4B55] text-white shadow-sm transition-colors hover:bg-[#C03A45] active:scale-90"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-[#E5EAF5] bg-white px-1 py-1">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => {
                  const next = [...gallery];
                  const [moved] = next.splice(i, 1);
                  next.splice(i - 1, 0, moved);
                  onUpdateGallery(next);
                }}
                aria-label={`Mover foto ${i + 1} a la izquierda`}
                className="flex size-8 items-center justify-center rounded-lg text-[#465775] transition-colors hover:bg-[#F0F4FC] disabled:opacity-25"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>

              {i > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = [...gallery];
                    const [moved] = next.splice(i, 1);
                    next.unshift(moved);
                    onUpdateGallery(next);
                  }}
                  aria-label={`Usar foto ${i + 1} como principal`}
                  title="Usar como principal"
                  className="flex size-8 items-center justify-center rounded-lg text-[#B07A1E] transition-colors hover:bg-[#FFF8E6]"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    star
                  </span>
                </button>
              ) : (
                <span className="text-[10px] font-semibold text-[#7B879B]">#1</span>
              )}

              <button
                type="button"
                disabled={i === gallery.length - 1}
                onClick={() => {
                  const next = [...gallery];
                  const [moved] = next.splice(i, 1);
                  next.splice(i + 1, 0, moved);
                  onUpdateGallery(next);
                }}
                aria-label={`Mover foto ${i + 1} a la derecha`}
                className="flex size-8 items-center justify-center rounded-lg text-[#465775] transition-colors hover:bg-[#F0F4FC] disabled:opacity-25"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </li>
        ))}

        {uploadingFiles.map((file) => (
          <li
            key={file.id}
            className="relative h-28 w-28 flex-shrink-0 overflow-hidden rounded-2xl border border-[#E5EAF5] bg-[#F0F4FC]"
          >
            {/* Preview local vía blob URL durante subida */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={file.url}
              alt={`Uploading ${file.file.name}`}
              className="h-full w-full object-cover opacity-50 blur-[2px]"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/20">
                <div
                  className="h-full bg-[#2460DB] transition-[width] duration-300"
                  style={{ width: `${file.progress}%` }}
                />
              </div>
              <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#10244D] shadow-sm">
                {Math.round(file.progress)}%
              </span>
            </div>
          </li>
        ))}

        <li className="shrink-0">
          <label className="flex h-28 w-28 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E5EAF5] bg-[#F5F7FC] text-[#7B879B] transition-colors hover:border-[#C3CCDC] hover:bg-[#F0F4FC]">
            <span
              className="material-symbols-outlined mb-1 text-[24px]"
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              add_photo_alternate
            </span>
            <span className="text-[11px] font-medium">Añadir</span>
            <input type="file" multiple accept="image/*" className="hidden" onChange={onUpload} />
          </label>
        </li>
      </ul>
    </div>
  );
}
