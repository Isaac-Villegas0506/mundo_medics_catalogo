'use client';

import React from 'react';
import Image from 'next/image';
import type { Product } from '@/types/product';
import type { useSwipeGallery } from '@/hooks/useSwipeGallery';

interface ProductGalleryProps {
  images: string[];
  currentIndex: number;
  productName: string;
  status?: Product['status'];
  onZoom: () => void;
  onPrev: () => void;
  onNext: () => void;
  swipeHandlers: ReturnType<typeof useSwipeGallery>;
  variant: 'modal' | 'detail';
  imageMotionStyle?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * Galería compartida de producto con carrusel táctil y disparador de zoom (Fase 6).
 */
export default function ProductGallery({
  images,
  currentIndex,
  productName,
  status,
  onZoom,
  onPrev,
  onNext,
  swipeHandlers,
  variant,
  imageMotionStyle,
  children,
}: ProductGalleryProps) {
  const isModal = variant === 'modal';

  const stage = (
    <div
      className={
        isModal
          ? 'relative flex min-h-[56dvh] w-full flex-1 touch-pan-y items-center justify-center overflow-hidden rounded-[20px] bg-surface-media md:h-full md:min-h-0'
          : 'relative flex aspect-[4/5] w-full touch-pan-y items-center justify-center bg-surface-media md:fixed md:bottom-0 md:left-0 md:top-0 md:h-[100dvh] md:w-1/2 md:aspect-auto'
      }
      {...swipeHandlers}
    >
      {images.length > 0 ? (
        <>
          <button
            type="button"
            style={isModal ? imageMotionStyle : undefined}
            className={isModal ? 'absolute inset-2 cursor-zoom-in md:inset-6' : 'absolute inset-0 cursor-zoom-in'}
            onClick={onZoom}
            aria-label="Ver imagen ampliada"
          >
            <Image
              key={!isModal ? images[currentIndex] : undefined}
              alt={isModal ? `${productName} - Imagen ${currentIndex + 1}` : productName}
              className={
                isModal
                  ? 'img-reveal pointer-events-none object-contain transition-opacity duration-300'
                  : 'pointer-events-none object-contain'
              }
              src={images[currentIndex]}
              fill
              preload
              fetchPriority="high"
              loading={isModal ? undefined : 'eager'}
              sizes="(max-width: 768px) 100vw, 50vw"
            />
            <span
              className={
                isModal
                  ? 'absolute bottom-2 left-2 z-20 flex size-9 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm'
                  : 'absolute bottom-4 left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm md:bottom-auto md:left-auto md:right-6 md:top-6'
              }
            >
              <span
                className={`material-symbols-outlined ${isModal ? 'text-[18px]' : 'text-[20px]'}`}
                aria-hidden="true"
              >
                zoom_in
              </span>
            </span>
          </button>

          {images.length > 1 && (
            <>
              <div className={`absolute inset-y-0 ${isModal ? 'left-0' : 'left-3'} flex items-center`}>
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Imagen anterior"
                  className={
                    isModal
                      ? 'ml-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface/65 text-ink backdrop-blur-sm transition-colors hover:bg-surface'
                      : 'flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface active:scale-90'
                  }
                >
                  <span
                    className={`material-symbols-outlined ${isModal ? 'text-[20px]' : 'text-[18px]'}`}
                    style={isModal ? undefined : { fontVariationSettings: "'wght' 300" }}
                    aria-hidden="true"
                  >
                    chevron_left
                  </span>
                </button>
              </div>
              <div className={`absolute inset-y-0 ${isModal ? 'right-0' : 'right-3'} flex items-center`}>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Imagen siguiente"
                  className={
                    isModal
                      ? 'mr-2 flex h-11 w-11 items-center justify-center rounded-full bg-surface/65 text-ink backdrop-blur-sm transition-colors hover:bg-surface'
                      : 'flex h-11 w-11 items-center justify-center rounded-full bg-surface/85 text-ink shadow-sm transition-colors hover:bg-surface active:scale-90'
                  }
                >
                  <span
                    className={`material-symbols-outlined ${isModal ? 'text-[20px]' : 'text-[18px]'}`}
                    style={isModal ? undefined : { fontVariationSettings: "'wght' 300" }}
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </button>
              </div>

              {isModal ? (
                <div className="absolute bottom-3.5 left-0 right-0 z-10 flex justify-center gap-1.5 md:bottom-4">
                  {images.map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 w-1.5 rounded-full transition-colors ${
                        idx === currentIndex ? 'bg-ink' : 'bg-white/60'
                      }`}
                    />
                  ))}
                </div>
              ) : (
                <div className="pointer-events-none absolute bottom-6 left-0 right-0 z-10 flex flex-col items-center gap-2">
                  <div className="flex justify-center gap-1.5">
                    {images.map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-1.5 w-1.5 rounded-full transition-colors ${
                          idx === currentIndex ? 'bg-ink' : 'bg-black/25'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="rounded-full bg-surface/80 px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary md:hidden">
                    Desliza para ver más
                  </span>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <span className={`font-normal text-ink-muted ${isModal ? 'text-sm' : ''}`}>
          {status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
        </span>
      )}

      {children}
    </div>
  );

  if (!isModal) return stage;

  return (
    <div className="relative z-0 flex min-h-[56dvh] w-full shrink-0 grow flex-col px-3 md:h-full md:min-h-0 md:w-[45%] md:grow-0 md:px-0 md:py-5 md:pl-5 md:pr-2.5">
      {stage}
    </div>
  );
}
