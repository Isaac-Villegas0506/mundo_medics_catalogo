'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import { buildWhatsappUrl } from '@/utils/whatsapp';
import {
  parseInquiryRaw,
  removeFromInquiry,
  clearInquiry,
  buildInquiryMessage,
  subscribeInquiry,
  getInquirySnapshot,
  getInquiryServerSnapshot,
} from '@/utils/inquiryList';

interface InquiryPanelProps {
  /** Posición móvil de la píldora: sobre BottomNav (default) o sobre la barra CTA de /product. */
  placement?: 'default' | 'above-cta';
}

/**
 * Lista de consulta flotante con espacio inferior dinámico, `<dialog>` nativo
 * y cierre real por arrastre (Fase 4 / Fase 5 / Fase 7).
 */
export default function InquiryPanel({ placement = 'default' }: InquiryPanelProps = {}) {
  const whatsappNumber = useWhatsappNumber();
  const rawItems = useSyncExternalStore(subscribeInquiry, getInquirySnapshot, getInquiryServerSnapshot);
  const items = useMemo(() => parseInquiryRaw(rawItems), [rawItems]);

  const [isOpen, setIsOpen] = useState(false);
  const closePanel = useCallback(() => setIsOpen(false), []);
  const sheet = useDelayedUnmount(isOpen && items.length > 0, 230);

  // Espacio inferior dinámico para .pb-nav y .pb-detail-content mientras la barra flotante sea visible.
  useEffect(() => {
    const root = document.documentElement;
    if (items.length > 0) {
      root.dataset.hasInquiry = 'true';
    } else {
      delete root.dataset.hasInquiry;
    }
    return () => {
      delete root.dataset.hasInquiry;
    };
  }, [items.length]);

  if (items.length === 0) return null;

  const whatsappUrl = buildWhatsappUrl(whatsappNumber, buildInquiryMessage(items));

  const handleSend = () => {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const bottomPositionClass =
    placement === 'above-cta'
      ? 'bottom-[calc(88px+env(safe-area-inset-bottom)+8px)] md:bottom-5'
      : 'bottom-[calc(64px+env(safe-area-inset-bottom)+8px)] md:bottom-5';

  return (
    <>
      {/* Píldora flotante sobre la barra de navegación móvil o el pie CTA */}
      <div
        className={`fixed ${bottomPositionClass} left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-[420px] -translate-x-1/2`}
      >
        <div className="mm-in flex items-center gap-2 rounded-full border border-white/10 bg-ink py-1.5 pl-1.5 pr-2 shadow-[0_6px_24px_rgba(0,0,0,0.28)]">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-full px-1 text-left focus-visible:outline-white"
            aria-label={`Ver mi lista: ${items.length} producto${items.length === 1 ? '' : 's'}`}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">checklist</span>
            </span>
            <span className="truncate text-[13px] font-semibold text-white">
              {items.length} en tu lista
            </span>
          </button>

          <button
            type="button"
            onClick={handleSend}
            disabled={!whatsappUrl}
            aria-label="Consultar todos por WhatsApp"
            className="flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-whatsapp px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:bg-whatsapp-hover focus-visible:outline-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </div>
      </div>

      {/* Hoja inferior / diálogo nativo de lista */}
      {sheet.shouldRender && (
        <InquirySheetContent
          items={items}
          whatsappUrl={whatsappUrl}
          closing={sheet.isLeaving}
          onClose={closePanel}
          onSend={handleSend}
        />
      )}
    </>
  );
}

function InquirySheetContent({
  items,
  whatsappUrl,
  closing,
  onClose,
  onSend,
}: {
  items: ReturnType<typeof parseInquiryRaw>;
  whatsappUrl: string;
  closing: boolean;
  onClose: () => void;
  onSend: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });
  const { dragY, settling, onDragStart } = useDragToClose({
    onClose,
    distanceThreshold: 64,
    velocityThreshold: 0.32,
  });

  return (
    <dialog
      {...dialogProps}
      aria-labelledby="inquiry-title"
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        className={`flex h-full w-full items-end justify-center bg-black/45 md:items-center md:p-4 ${
          closing ? 'mm-out' : 'mm-in'
        }`}
        onClick={onClose}
      >
        <div
          className={`mm-draggable flex max-h-[72dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-2xl md:max-h-[520px] md:max-w-[560px] md:rounded-[24px] ${
            closing ? 'mm-out-sheet' : 'mm-in-sheet'
          }`}
          style={{
            ['--mm-drag-y' as string]: `${dragY}px`,
            transition: settling ? 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Asa móvil funcional para arrastrar hacia abajo */}
          <div
            className="flex h-8 w-full shrink-0 cursor-grab select-none items-center justify-center active:cursor-grabbing md:hidden"
            onPointerDown={onDragStart}
            role="button"
            tabIndex={-1}
            aria-label="Desliza hacia abajo para cerrar la lista"
            style={{ touchAction: 'none' }}
          >
            <div className="h-1.5 w-10 rounded-full bg-line-strong" />
          </div>

          {/* Cabecera */}
          <div className="flex shrink-0 items-center justify-between px-4 pb-2.5 pt-1 md:pt-4">
            <div className="min-w-0">
              <h2 id="inquiry-title" className="text-[15px] font-semibold text-ink">
                Tu lista de consulta
              </h2>
              <p className="truncate text-xs text-ink-muted">
                Todos en un solo mensaje
              </p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar lista"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted active:scale-90"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>

          {/* Productos */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="mb-1.5 flex items-center gap-2.5 rounded-xl bg-canvas p-2 last:mb-0"
              >
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-media">
                  {item.image_url ? (
                    <Image
                      src={item.image_url}
                      alt={item.name}
                      width={40}
                      height={40}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[16px] text-ink-subtle" aria-hidden="true">image</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight text-ink">
                    {item.name}
                  </p>
                  <p className="truncate text-[11px] leading-tight text-ink-muted">
                    {[item.color_name, item.size].filter(Boolean).join(' · ') || 'Sin variante'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => removeFromInquiry(item.id)}
                  aria-label={`Quitar ${item.name} de la lista`}
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-hover hover:text-danger active:scale-90"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">close</span>
                </button>
              </div>
            ))}
          </div>

          {/* Acciones */}
          <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5">
            <button
              type="button"
              onClick={() => {
                clearInquiry();
                onClose();
              }}
              className="min-h-11 shrink-0 rounded-xl px-3 py-2 text-xs font-medium text-ink-muted underline underline-offset-2 hover:text-ink"
            >
              Vaciar
            </button>

            <button
              type="button"
              onClick={onSend}
              disabled={!whatsappUrl}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-whatsapp py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-whatsapp-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">send</span>
              Consultar {items.length}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
