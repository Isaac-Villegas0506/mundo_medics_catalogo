'use client';

import React, { useRef } from 'react';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useModalDialog } from '@/hooks/useModalDialog';

interface SizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Visor reutilizable de guía de tallas (Fase 5).
 * Unifica las copias antes duplicadas en ProductModal y ProductDetailClient
 * sobre `<dialog>` nativo con despeje de safe-area, foco y cierre con Escape.
 */
export default function SizeGuideModal({ isOpen, onClose }: SizeGuideModalProps) {
  const { shouldRender, isLeaving } = useDelayedUnmount(isOpen, 220);

  if (!shouldRender) return null;
  return <SizeGuideContent closing={isLeaving} onClose={onClose} />;
}

function SizeGuideContent({ closing, onClose }: { closing: boolean; onClose: () => void }) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  return (
    <dialog
      {...dialogProps}
      aria-label="Guía de tallas"
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-black/90 px-4 pb-safe-add pt-safe-overlay ${
          closing ? 'mm-out' : 'mm-in'
        }`}
        onClick={onClose}
      >
        <div
          className={`relative flex max-h-full max-w-full flex-col items-end ${
            closing ? 'mm-out-pop' : 'mm-in-pop'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Cerrar guía de tallas"
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition-colors hover:bg-white/20 focus-visible:outline-white active:scale-90"
            onClick={onClose}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">close</span>
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/medidas1.webp"
            srcSet="/medidas1.webp 1200w, /medidas1@2x.webp 1800w"
            sizes="(max-width: 768px) 100vw, 720px"
            alt="Guía de tallas completa de Mundo Medics"
            width={1200}
            height={737}
            loading="lazy"
            decoding="async"
            className="max-h-[calc(100dvh-140px)] max-w-full rounded-2xl bg-white object-contain p-2"
          />
        </div>
      </div>
    </dialog>
  );
}
