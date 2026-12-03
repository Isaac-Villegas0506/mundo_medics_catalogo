'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import type { AdminProductSummary } from './types';

interface ProductSetSectionProps {
  currentProductId: string;
  isSet: boolean;
  includedProducts: string[];
  allProducts: AdminProductSummary[];
  onToggleSet: (next: boolean) => void;
  onUpdateIncluded: (nextIds: string[]) => void;
}

/** Configuración de "Set Completo" y selector buscable de productos incluidos. */
export default function ProductSetSection({
  currentProductId,
  isSet,
  includedProducts,
  allProducts,
  onToggleSet,
  onUpdateIncluded,
}: ProductSetSectionProps) {
  const [productSearch, setProductSearch] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const candidates = allProducts
    .filter((p) => p.id !== currentProductId && !includedProducts.includes(p.id))
    .filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase()));

  return (
    <>
      <button
        type="button"
        onClick={() => onToggleSet(!isSet)}
        aria-pressed={isSet}
        className="flex w-full cursor-pointer items-center justify-between rounded-[24px] border border-black/5 bg-white p-6 text-left shadow-[0_2px_12px_rgba(0,0,0,0.03)]"
      >
        <div>
          <h3 className="font-semibold text-[#1a1a1a]">
            Este producto es un &ldquo;Set Completo&rdquo;
          </h3>
          <p className="mt-1 text-sm text-[#888]">
            Agrupa varios productos en uno solo (ej. Uniforme completo).
          </p>
        </div>
        <div
          className={`relative h-6 w-12 shrink-0 rounded-full transition-colors ${
            isSet ? 'bg-[#1a1a1a]' : 'bg-[#e0e0e0]'
          }`}
        >
          <div
            className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
              isSet ? 'left-7' : 'left-1'
            }`}
          />
        </div>
      </button>

      {isSet && (
        <div className="rounded-[24px] border border-[#1a1a1a]/10 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <h3 className="mb-5 font-semibold text-[#1a1a1a]">Productos Incluidos en el Set</h3>

          <div className="relative z-20 mb-5">
            <button
              type="button"
              onClick={() => setIsDropdownOpen((open) => !open)}
              aria-expanded={isDropdownOpen}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent bg-[#f8f8f6] px-4 py-3 text-sm text-[#555] transition-all hover:border-black/10"
            >
              <span>+ Añadir producto al set...</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                expand_more
              </span>
            </button>

            {isDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)} />
                <div className="absolute left-0 right-0 top-full z-50 mt-2 flex flex-col overflow-hidden rounded-xl border border-black/5 bg-white shadow-xl">
                  <div className="relative border-b border-black/5 p-2">
                    <span
                      className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[16px] text-[#aaa]"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Buscar producto..."
                      className="w-full rounded-lg border-none bg-[#f4f2f0] py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:bg-[#eceae6]"
                      autoFocus
                    />
                  </div>
                  <div className="no-scrollbar max-h-64 overflow-y-auto">
                    {candidates.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onUpdateIncluded([...includedProducts, p.id]);
                          setIsDropdownOpen(false);
                          setProductSearch('');
                        }}
                        className="flex w-full cursor-pointer items-center gap-3 border-b border-black/5 px-4 py-3 text-left transition-colors last:border-0 hover:bg-[#f8f8f6]"
                      >
                        <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg bg-[#e8e8e4]">
                          {p.image_url ? (
                            <Image src={p.image_url} alt={p.name} fill sizes="40px" className="object-cover" />
                          ) : (
                            <span
                              className="material-symbols-outlined flex h-full w-full items-center justify-center text-[16px] text-[#aaa]"
                              aria-hidden="true"
                            >
                              image
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-[#1a1a1a]">{p.name}</span>
                          {p.color_name && <span className="text-[11px] text-[#888]">{p.color_name}</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {includedProducts.map((prodId) => {
              const prod = allProducts.find((p) => p.id === prodId);
              if (!prod) return null;
              return (
                <div
                  key={prodId}
                  className="group flex items-center justify-between rounded-xl border border-[#ece9e2] bg-[#f8f8f6] p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg border border-black/5 bg-[#e8e8e4]">
                      {prod.image_url ? (
                        <Image src={prod.image_url} alt={prod.name} fill sizes="48px" className="object-cover" />
                      ) : (
                        <span
                          className="material-symbols-outlined flex h-full w-full items-center justify-center text-[16px] text-[#aaa]"
                          aria-hidden="true"
                        >
                          image
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold text-[#1a1a1a]">{prod.name}</span>
                      {prod.color_name && <span className="text-[11px] text-[#888]">{prod.color_name}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateIncluded(includedProducts.filter((id) => id !== prodId))}
                    aria-label={`Quitar ${prod.name} del set`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#aaa] transition-colors hover:bg-white hover:text-[#e57373]"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              );
            })}
            {includedProducts.length === 0 && (
              <div className="rounded-xl border-2 border-dashed border-[#ece9e2] p-4 text-center text-sm text-[#aaa]">
                No has añadido ningún producto al set todavía.
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
