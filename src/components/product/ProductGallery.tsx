'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type { Product } from '@/types/product';
import type { useSwipeGallery } from '@/hooks/useSwipeGallery';

/**
 * Toma el color medio de los bordes de la foto para que el lienzo del modal
 * continúe el fondo de la imagen sin columnas visibles. Es una lectura local
 * del bitmap ya cargado; si el navegador la bloquea, se conserva el fondo base.
 */
function sampleEdgeColor(image: HTMLImageElement): string | null {
  try {
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;

    const addPixel = (x: number, y: number) => {
      const offset = (y * size + x) * 4;
      if (data[offset + 3] < 200) return;
      red += data[offset];
      green += data[offset + 1];
      blue += data[offset + 2];
      count += 1;
    };

    for (let index = 0; index < size; index += 1) {
      addPixel(index, 0);
      addPixel(index, size - 1);
      addPixel(0, index);
      addPixel(size - 1, index);
    }

    if (count === 0) return null;
    return `rgb(${Math.round(red / count)} ${Math.round(green / count)} ${Math.round(blue / count)})`;
  } catch {
    return null;
  }
}

/** Clave de comparación de URL: sin query ni hash (misma foto, otra transformación). */
function imageKey(url: string): string {
  return url.split('#')[0].split('?')[0].trim();
}

/** ¿La imagen activa es una referencia de bordado? Compara por URL normalizada. */
function isEmbroideryReference(activeImage: string | undefined, references: string[]): boolean {
  if (!activeImage || references.length === 0) return false;
  const key = imageKey(activeImage);
  return references.some((ref) => imageKey(ref) === key);
}

interface ProductGalleryProps {
  images: string[];
  currentIndex: number;
  productName: string;
  status?: Product['status'];
  onZoom: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectImage: (index: number) => void;
  swipeHandlers: ReturnType<typeof useSwipeGallery>;
  variant: 'modal' | 'detail';
  imageMotionStyle?: React.CSSProperties;
  children?: React.ReactNode;
  /**
   * Imágenes de REFERENCIA de bordado. Se muestran con marco dorado y la
   * etiqueta «BORDADO PERSONALIZADO» para que el cliente no las confunda con
   * el producto tal cual se entrega. Nunca se mezclan con la galería normal.
   */
  embroideryImages?: string[];
}

/**
 * Galería compartida de producto.
 *
 * La fotografía ocupa el marco completo: no hay marco interno, borde de imagen
 * ni relleno decorativo. En móvil se recorre deslizando; las miniaturas viven
 * debajo de la imagen y siguen la selección aunque cambie el color.
 */
export default function ProductGallery({
  images,
  currentIndex,
  productName,
  status,
  onZoom,
  onPrev,
  onNext,
  onSelectImage,
  swipeHandlers,
  variant,
  imageMotionStyle,
  children,
  embroideryImages = [],
}: ProductGalleryProps) {
  const isModal = variant === 'modal';
  const hasMultiple = images.length > 1;
 const activeImage = images[currentIndex];
 const [stageTint, setStageTint] = useState<{ src: string; color: string } | null>(null);
 const stageColor = stageTint?.src === activeImage ? stageTint.color : null;
  const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const previousIndexRef = useRef(currentIndex);

  /* Burbuja que señala la miniatura con marco dorado. Se muestra la primera
     vez (igual que la burbuja de la lista) y se descarta con «Entendido». */
  const [showEmbroideryHint, setShowEmbroideryHint] = useState(() => {
    try {
      return !localStorage.getItem('embroideryHintDismissed');
    } catch {
      return true;
    }
  });
  const dismissEmbroideryHint = () => {
    setShowEmbroideryHint(false);
    try {
      localStorage.setItem('embroideryHintDismissed', '1');
    } catch {
      /* Sin localStorage la burbuja vuelve en la próxima visita. */
    }
  };
  const hasEmbroideryThumb = images.some((image) =>
    isEmbroideryReference(image, embroideryImages)
  );

  /* El aviso del bordado se ancla a la miniatura dorada: se mide su centro y
     se coloca la burbuja justo encima, con la flecha apuntándole. */
  const stripWrapRef = useRef<HTMLDivElement>(null);
  const [hintRight, setHintRight] = useState<number | null>(null);
  const embroideryIndex = images.findIndex((image) =>
    isEmbroideryReference(image, embroideryImages)
  );

  useEffect(() => {
    if (embroideryIndex < 0) return;
    const measure = () => {
      const wrap = stripWrapRef.current;
      const thumb = thumbnailRefs.current[embroideryIndex];
      if (!wrap || !thumb) return;
      const wrapRect = wrap.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      const thumbCenterFromRight = wrapRect.right - (thumbRect.left + thumbRect.width / 2);
      /* La flecha (10px) está a 20px del borde derecho de la burbuja: su centro
         queda a 25px. Se coloca la burbuja para que la flecha caiga en el centro
         de la miniatura, sin salirse del contenedor. */
      const bubbleWidth = 230;
      const maxRight = Math.max(wrapRect.width - bubbleWidth, 0);
      const next = Math.min(Math.max(thumbCenterFromRight - 25, 0), maxRight);
      setHintRight(next);
    };
    measure();
    const wrap = stripWrapRef.current;
    const strip = wrap?.querySelector('[aria-label="Miniaturas del producto"]');
    strip?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      strip?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [embroideryIndex, images.length, showEmbroideryHint]);

   useEffect(() => {
if (previousIndexRef.current === currentIndex) return;
previousIndexRef.current = currentIndex;

const activeThumb = thumbnailRefs.current[currentIndex];
if (!activeThumb) return;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
activeThumb.scrollIntoView({
behavior: reduceMotion ? 'auto' : 'smooth',
block: 'nearest',
inline: 'center',
});
  }, [currentIndex]);

  /* En escritorio la imagen ocupa todo el alto disponible menos la tira de
miniaturas, para que la foto nunca quede recortada por el pie. */
  const stageClassName = isModal
? 'mm-modal-stage relative aspect-[3/4] max-h-[54dvh] w-full shrink-0 touch-pan-y overflow-hidden bg-surface-subtle md:aspect-auto md:h-full md:max-h-none md:min-h-0 md:flex-1 md:flex-basis-[calc(100%-112px)]'
: 'relative aspect-[3/4] w-full touch-pan-y overflow-hidden bg-surface-media md:aspect-auto md:min-h-0 md:flex-basis-[calc(100%-112px)] md:grow md:shrink-0';

  const thumbnails = hasMultiple ? (
<div className="relative shrink-0 border-t border-line/70 bg-surface px-3 pb-2.5 pt-4 dark:border-zinc-800 dark:bg-zinc-900 md:px-4 md:pb-3 md:pt-5">
{hasEmbroideryThumb && showEmbroideryHint && (
  <div className="mb-2">
    <div
      id="embroidery-hint"
      role="status"
      className="mm-in-pop relative ml-auto w-[230px] max-w-full rounded-2xl bg-[#2460DB] px-3 py-2.5 text-white shadow-lg dark:bg-zinc-800"
      style={{ marginRight: hintRight !== null ? `${hintRight}px` : undefined }}
    >
      <p className="text-[11px] leading-snug">
        Las fotos con <strong className="font-semibold">marco dorado</strong> muestran la prenda
        con un <strong className="font-semibold">bordado de ejemplo</strong>.
      </p>
      <button
        type="button"
        onClick={dismissEmbroideryHint}
        aria-label="Entendido, ocultar aviso"
        className="mt-1.5 text-[10px] font-semibold text-white/70 underline underline-offset-2 transition-colors hover:text-white"
      >
        Entendido
      </button>
      <span
        aria-hidden="true"
        className="absolute -bottom-1 right-5 size-2.5 rotate-45 bg-[#10244D] dark:bg-zinc-800"
      />
    </div>
  </div>
)}
<div
ref={stripWrapRef}
className="relative"
>
<div
className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 md:gap-2"
role="group"
aria-label="Miniaturas del producto"
>
{images.map((image, index) => {
  const active = index === currentIndex;
  const embroidery = isEmbroideryReference(image, embroideryImages);
  return (
    <div key={`thumb-${index}-${image}`} className="relative shrink-0">
      <button
        ref={(node) => {
          thumbnailRefs.current[index] = node;
        }}
        type="button"
        onClick={() => onSelectImage(index)}
        aria-label={
          embroidery
            ? `Ver imagen ${index + 1} de ${images.length}: se ve con bordado`
            : `Ver imagen ${index + 1} de ${images.length}`
        }
        aria-pressed={active}
        className={[
          'relative block aspect-[3/4] w-14 overflow-hidden rounded-lg border-2 bg-surface-media transition-[border-color,box-shadow] duration-200 md:w-16',
          embroidery
            ? active
              ? 'border-[#c9a227] ring-2 ring-[#c9a227]/35 ring-offset-1 ring-offset-surface dark:ring-offset-zinc-900'
              : 'border-[#c9a227] ring-1 ring-[#c9a227]/25'
            : active
              ? 'border-[#2460DB] dark:border-zinc-100'
              : 'border-transparent ring-1 ring-line hover:border-line-strong dark:ring-white/10 dark:hover:border-white/25',
        ].join(' ')}
      >
        <Image
          src={image}
          alt=""
          fill
          sizes="72px"
          quality={70}
          className="object-cover"
        />
      </button>

    </div>
  );
})}
</div>
</div>
</div>
  ) : null;

  const stage = (
<div
role="group"
aria-roledescription="carrusel"
aria-label={productName}
className={stageClassName}
 style={isModal && stageColor ? { backgroundColor: stageColor } : undefined}
{...swipeHandlers}
>
{images.length > 0 ? (
<>
  <button
    type="button"
    style={isModal ? imageMotionStyle : undefined}
    className="absolute inset-0 z-0 cursor-zoom-in overflow-hidden focus-visible:outline-offset-[-4px]"
    onClick={onZoom}
    aria-label={`Ampliar imagen de ${productName}`}
  >
    <Image
      key={`main-${currentIndex}-${images[currentIndex]}`}
      alt={isModal ? `${productName} - Imagen ${currentIndex + 1}` : productName}
      className="mm-fade-in pointer-events-none object-contain"
      src={images[currentIndex]}
      fill
      preload
      fetchPriority="high"
      quality={90}
 onLoad={
 isModal
 ? (event) => {
 const color = sampleEdgeColor(event.currentTarget);
 if (color) setStageTint({ src: images[currentIndex], color });
 }
 : undefined
 }
      sizes="(max-width: 768px) 100vw, 50vw"
    />

  </button>

  {hasMultiple && (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onPrev();
        }}
        aria-label="Imagen anterior"
        className="absolute left-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/50 bg-white/75 text-ink shadow-sm backdrop-blur-md transition-colors hover:bg-white active:scale-90 md:flex dark:border-white/10 dark:bg-zinc-900/75 dark:text-zinc-100 dark:hover:bg-zinc-800"
      >
        <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
          chevron_left
        </span>
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onNext();
        }}
        aria-label="Imagen siguiente"
        className="absolute right-3 top-1/2 z-20 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/50 bg-white/75 text-ink shadow-sm backdrop-blur-md transition-colors hover:bg-white active:scale-90 md:flex dark:border-white/10 dark:bg-zinc-900/75 dark:text-zinc-100 dark:hover:bg-zinc-800"
      >
        <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
          chevron_right
        </span>
      </button>
    </>
  )}

  <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-1.5 rounded-full bg-surface/80 px-2.5 py-1 text-[10px] font-medium text-ink-secondary shadow-sm backdrop-blur-md dark:bg-zinc-900/80 dark:text-zinc-300">
    <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
      zoom_in
    </span>
    <span className="hidden md:inline">Ampliar</span>
  </div>

  {hasMultiple && (
    <div
      className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-surface/80 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-ink-secondary shadow-sm backdrop-blur-md dark:bg-zinc-900/80 dark:text-zinc-300"
      aria-live="polite"
    >
      {currentIndex + 1} / {images.length}
    </div>
  )}
</>
) : (
<span className={isModal ? 'text-sm text-ink-muted' : 'text-sm text-ink-muted'}>
  {status === 'Próximamente' ? 'Próximamente' : 'Sin imagen'}
</span>
)}

{children}
</div>
  );

  if (!isModal) {
return (
<div className="relative bg-surface md:fixed md:bottom-0 md:left-0 md:top-0 md:z-0 md:flex md:h-[100dvh] md:w-1/2 md:flex-col md:border-r md:border-line/70 dark:border-zinc-800 dark:bg-zinc-900">
{stage}
{thumbnails}
</div>
);
  }

  return (
<div className="relative z-0 flex w-full shrink-0 flex-col bg-surface md:h-full md:min-h-0 md:w-[45%] md:shrink-0 md:border-r md:border-line/70 md:grow-0 dark:bg-zinc-900">
{stage}
{thumbnails}
</div>
  );
}
