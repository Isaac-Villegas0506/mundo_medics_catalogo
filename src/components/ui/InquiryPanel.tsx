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

const HINT_KEY = 'inquiryHintDismissed';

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
  const [hintDismissed, setHintDismissed] = useState(() => {
    try {
      return typeof window === 'undefined'
        ? false
        : window.localStorage.getItem(HINT_KEY) === '1';
    } catch {
      return true;
    }
  });
  /* Mientras el modal de producto está abierto no se apilan herramientas
     flotantes: el propio modal ya ofrece añadir a la lista. */
  const [hasOpenDialog, setHasOpenDialog] = useState(false);
  const closePanel = useCallback(() => setIsOpen(false), []);
  const sheet = useDelayedUnmount(isOpen && items.length > 0, 230);

  // Aviso contextual: se muestra una vez por navegador y se puede cerrar a mano.
  const hintVisible = items.length > 0 && !hintDismissed;

  /**
   * Tutorial flotante: aparece al AÑADIR un producto (transición n -> n+1),
   * no al montar el panel. Así un visitante que vuelve con la lista ya llena
   * no ve la burbuja sin haber hecho nada.
   *
   * Se ajusta el estado durante el render (patrón recomendado por React para
   * derivar estado de un cambio de props), no dentro de un efecto: así no hay
   * un render extra ni un parpadeo entre "descartado" y "visible".
   */
  const [hintCount, setHintCount] = useState(items.length);
  if (items.length !== hintCount) {
    const added = items.length > hintCount;
    setHintCount(items.length);
    if (added && !hintDismissed) {
      let seen = false;
      try {
        seen = window.localStorage.getItem(HINT_KEY) === '1';
      } catch {
        /* sin almacenamiento se respeta el estado en memoria */
      }
      if (!seen) setHintDismissed(false);
    }
  }

  // Espacio inferior dinámico para .pb-nav y .pb-detail-content mientras la barra flotante sea visible.
  useEffect(() => {
    const root = document.documentElement;
    if (items.length > 0 && !hasOpenDialog) {
      root.dataset.hasInquiry = 'true';
    } else {
      delete root.dataset.hasInquiry;
    }
    return () => {
      delete root.dataset.hasInquiry;
    };
  }, [items.length, hasOpenDialog]);

  /**
   * Onboarding contextual: explica una sola vez que la lista sirve para
   * enviar varias prendas en un único mensaje de WhatsApp. Se cierra solo y
   * no vuelve a aparecer si el visitante lo descarta.
   *
   * El temporizador solo corre cuando la burbuja es realmente visible: el
   * producto se añade desde el modal, y mientras ese modal está abierto el
   * FAB (y su burbuja) no se pintan. Si el reloj arrancara al añadir, se
   * consumiría a espaldas del usuario y al cerrar el modal ya no vería nada.
   */
  useEffect(() => {
    if (items.length === 0 || hintDismissed || hasOpenDialog) return;

    const timer = window.setTimeout(() => {
      setHintDismissed(true);
      try {
        window.localStorage.setItem(HINT_KEY, '1');
      } catch {
        /* almacenamiento no disponible: el aviso simplemente no reaparece en esta vista */
      }
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [items.length, hintDismissed, hasOpenDialog]);

  const dismissHint = useCallback(() => {
    setHintDismissed(true);
    try {
      window.localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* almacenamiento no disponible: el aviso simplemente no reaparece en esta vista */
    }
  }, []);

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const sync = () => {
      const open = Array.from(document.querySelectorAll('dialog[open]')).some(
        (dialog) => !dialog.hasAttribute('data-inquiry-sheet')
      );
      setHasOpenDialog(open);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    return () => observer.disconnect();
  }, []);

  if (items.length === 0) return null;

  const whatsappUrl = buildWhatsappUrl(whatsappNumber, buildInquiryMessage(items));

  const handleSend = () => {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  // En /product el botón vivo (CTA de WhatsApp) ocupa la base: el acceso a la
  // lista se coloca por encima para no taparlo.
  const bottomOffset =
    placement === 'above-cta'
      ? 'calc(84px + env(safe-area-inset-bottom))'
      : 'calc(88px + env(safe-area-inset-bottom))';

  if (hasOpenDialog) return null;



  return (
    <>
      {/* Lista en escritorio: misma píldora de siempre, ahora sólo en pantallas amplias */}
      <div className="fixed bottom-5 left-1/2 z-30 hidden w-[calc(100%-1.5rem)] max-w-[420px] -translate-x-1/2 md:block">
        <div className="mm-in flex items-center gap-2 rounded-full border border-white/10 bg-[#2460DB] py-1.5 pl-1.5 pr-2 shadow-[0_6px_24px_rgba(0,0,0,0.28)]">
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
            Enviar
          </button>
        </div>
      </div>

      {/* Botón flotante en móvil: una sola acción discreta que no choca con la barra inferior */}
      <div
        className="fixed right-4 z-30 md:hidden"
        style={{ bottom: bottomOffset }}
      >
        {hintVisible && (
          <div
            role="status"
            className="mm-in-up pointer-events-none absolute bottom-[calc(100%+10px)] right-0 z-10 w-[240px]"
          >
            <div className="relative rounded-2xl bg-[#2460DB] px-3 py-2.5 text-white shadow-lg dark:bg-zinc-800">
              <p className="text-[11px] leading-snug">
                <strong className="font-semibold">Añade a tu lista</strong> y consulta varios
                productos en <strong className="font-semibold">un solo mensaje</strong>.
              </p>
              <button
                type="button"
                onClick={dismissHint}
                aria-label="Entendido, ocultar aviso"
                className="pointer-events-auto mt-1.5 text-[10px] font-semibold text-white/70 underline underline-offset-2 transition-colors hover:text-white"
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

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={`Ver mi lista: ${items.length} producto${items.length === 1 ? '' : 's'}`}
          className="mm-in relative flex size-14 items-center justify-center rounded-full border border-white/10 bg-[#2460DB] text-white shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition-transform active:scale-95"
        >
          <span className="material-symbols-outlined text-[22px]" style={{ fontVariationSettings: "'FILL' 1, 'wght' 300" }} aria-hidden="true">checklist</span>
          <span className="absolute -right-0.5 -top-0.5 flex size-[22px] items-center justify-center rounded-full bg-whatsapp text-[11px] font-bold tabular-nums text-white ring-2 ring-canvas">
            {items.length > 9 ? '9+' : items.length}
          </span>
        </button>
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
      data-inquiry-sheet=""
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
          className={`mm-draggable flex max-h-[88dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-2xl md:max-h-[70dvh] md:max-w-[560px] md:rounded-[24px] ${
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
                className="mb-2 flex items-center gap-3 rounded-xl bg-canvas p-2.5 last:mb-0"
              >
                <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-media ring-1 ring-line dark:ring-white/10">
                  {item.image_url ? (
                    <Image
                      src={item.image_url}
                      alt=""
                      width={64}
                      height={64}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[20px] text-ink-subtle" aria-hidden="true">image</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium leading-snug text-ink">
                    {item.name}
                  </p>
                  <p className="truncate text-[12px] leading-snug text-ink-muted">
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
