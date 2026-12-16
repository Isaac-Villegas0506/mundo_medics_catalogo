'use client';

import React from 'react';
import Image from 'next/image';
import type { UploadingFile } from './types';

interface ProductEmbroiderySectionProps {
  enabled: boolean;
  onToggle: (next: boolean) => void;
  referenceImages: string[];
  onUpdateImages: (next: string[]) => void;
  uploadingFiles: UploadingFile[];
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Precio por prenda, para mostrarlo en el texto de ayuda. */
  unitPrice: number;
}

/**
 * Sección "Bordado personalizado" del editor de producto.
 *
 * Las imágenes de referencia viven en `embroidery_reference_images`, un campo
 * SEPARADO de `gallery`. Así una referencia nunca reemplaza la foto principal
 * ni aparece como portada del producto.
 *
 * Borrar una referencia no toca las fotos normales del producto.
 */
export default function ProductEmbroiderySection({
  enabled,
  onToggle,
  referenceImages,
  onUpdateImages,
  uploadingFiles,
  onUpload,
  unitPrice,
}: ProductEmbroiderySectionProps) {
  return (
    <div className="rounded-[24px] border border-[#E5EAF5] bg-white p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)]">
      <div className="mb-1 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold text-[#10244D]">Bordado personalizado</h3>
          <p className="mt-1 text-xs text-[#7B879B]">
            Se cobra S/ {unitPrice.toFixed(2)} por prenda, sin importar cuántas
            ubicaciones elija el cliente. El precio se cambia en Ajustes.
          </p>
        </div>

        {/* Interruptor: permitir o no bordado en este producto */}
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Permitir bordado personalizado"
          onClick={() => onToggle(!enabled)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
            enabled ? 'bg-[#2460DB]' : 'bg-[#d8d5cf]'
          }`}
        >
          <span
            className={`absolute top-1 size-5 rounded-full bg-white shadow-sm transition-[left] duration-200 ${
              enabled ? 'left-6' : 'left-1'
            }`}
          />
        </button>
      </div>

      <p className="mb-4 text-xs font-medium text-[#465775]">
        {enabled ? 'Este producto admite bordado personalizado.' : 'No permitir bordado personalizado.'}
      </p>

      {/* Solo se muestra si el bordado está activo */}
      {enabled && (
        <>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-[#10244D]">Imagen de referencia</h4>
              <p className="mt-0.5 text-[11px] text-[#7B879B]">
                La misma prenda con un bordado de ejemplo. Se muestra al cliente con un
                marco dorado y la etiqueta «BORDADO PERSONALIZADO», para que no la
                confunda con el producto tal cual se entrega.
              </p>
            </div>
            <label className="cursor-pointer rounded-lg bg-[#F0F4FC] px-3 py-1.5 text-xs font-semibold text-[#465775] transition-colors hover:bg-[#E8ECF4]">
              Subir
              <input type="file" multiple accept="image/*" className="hidden" onChange={onUpload} />
            </label>
          </div>

          <ul className="flex flex-wrap gap-3">
            {referenceImages.map((url, i) => (
              <li
                key={`${i}-${url}`}
                className="relative w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#c9a227] bg-[#F5F7FC] sm:w-32"
              >
                <div className="relative aspect-square w-full bg-[#F0F4FC]">
                  <Image
                    src={url}
                    alt={`Referencia de bordado ${i + 1}`}
                    fill
                    sizes="128px"
                    className="object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-[#c9a227] px-1 py-0.5 text-center text-[9px] font-bold tracking-wide text-white">
                    BORDADO
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateImages(referenceImages.filter((_, idx) => idx !== i))}
                    aria-label={`Eliminar referencia ${i + 1}`}
                    className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-[#DC4B55] text-white shadow-sm transition-colors hover:bg-[#C03A45] active:scale-90"
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </li>
            ))}

            {uploadingFiles.map((file) => (
              <li
                key={file.id}
                className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#c9a227]/40 bg-[#F0F4FC] sm:h-32 sm:w-32"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={file.url}
                  alt={`Subiendo ${file.file.name}`}
                  className="h-full w-full object-cover opacity-50 blur-[2px]"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-bold text-[#10244D]">
                    {Math.round(file.progress)}%
                  </span>
                </div>
              </li>
            ))}

            {referenceImages.length === 0 && uploadingFiles.length === 0 && (
              <li className="flex h-28 w-full items-center justify-center rounded-2xl border-2 border-dashed border-[#E5EAF5] bg-[#F5F7FC] text-[11px] text-[#7B879B] sm:h-32">
                Sin imagen de referencia. El cliente verá solo las fotos del producto.
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
