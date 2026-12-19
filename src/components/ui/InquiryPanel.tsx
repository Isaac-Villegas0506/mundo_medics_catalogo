'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { useWhatsappNumber } from '@/hooks/useWhatsappNumber';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useDragToClose } from '@/hooks/useDragToClose';
import { useModalDialog } from '@/hooks/useModalDialog';
import { buildWhatsappUrl } from '@/utils/whatsapp';
import { isLightHex } from '@/utils/productColor';
import WhatsappIcon from '@/components/product/WhatsappIcon';
import { ClothingIcon } from '@/components/ui/ClothingIcon';
import {
  parseInquiryRaw,
  removeFromInquiry,
  clearInquiry,
  buildInquiryMessage,
  subscribeInquiry,
  getInquirySnapshot,
  getInquiryServerSnapshot,
} from '@/utils/inquiryList';
import { logInquiryList, logProductEvent } from '@/utils/productEvents';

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
    /* Fase 43 — Envío de la lista: una fila de lote más una consulta
       `inquiry_list` por cada producto. El servidor ignora repetidos. */
    logInquiryList(items.map((item) => item.id), 'inquiry_panel');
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
      <div className="fixed bottom-5 right-5 z-30 hidden w-[360px] max-w-[calc(100%-2.5rem)] md:block">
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
          className={`mm-draggable flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[32px] bg-white shadow-2xl md:max-h-[80dvh] md:max-w-[560px] md:rounded-[32px] ${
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
            className="flex h-7 w-full shrink-0 cursor-grab select-none items-center justify-center active:cursor-grabbing md:h-8"
            onPointerDown={onDragStart}
            role="button"
            tabIndex={-1}
            aria-label="Desliza hacia abajo para cerrar la lista"
            style={{ touchAction: 'none' }}
          >
            <div className="h-[5px] w-14 rounded-full bg-[#D9DEE8]" />
          </div>

          {/* Cabecera */}
          <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-1 md:px-6">
            <span className="mt-0.5 shrink-0 text-[#1B4FD8]" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" className="size-9 md:size-10">
                <path
                  d="M9 4.5h6M8.5 4.5H7A1.5 1.5 0 0 0 5.5 6v13.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-1.5"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="8.5"
                  y="2.8"
                  width="7"
                  height="3.4"
                  rx="1.2"
                  stroke="currentColor"
                  strokeWidth="1.9"
                />
                <path
                  d="m9 13.2 2.2 2.2 4-4.4"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>

            <div className="min-w-0 flex-1">
              <h2
                id="inquiry-title"
                className="text-[21px] font-extrabold leading-tight tracking-[-0.01em] text-[#10244D] md:text-[23px]"
              >
                Tu lista de consulta
              </h2>
              <p className="mt-0.5 text-[14px] leading-snug text-[#5A6B8C]">
                Tienes {items.length} producto{items.length === 1 ? '' : 's'} seleccionado
                {items.length === 1 ? '' : 's'}
              </p>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar lista"
              className="-mr-1 flex size-10 shrink-0 items-center justify-center rounded-full text-[#5A6B8C] transition-colors hover:bg-[#F0F4FC] active:scale-90"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">close</span>
            </button>
          </div>

          {/* Productos */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 md:px-5">
            {items.map((item) => {
              const gender = item.audience || null;
              const genderClass =
                gender === 'Mujer'
                  ? 'bg-[#FCE7F3] text-[#BE185D]'
                  : gender === 'Hombre'
                    ? 'bg-[#E0F2FE] text-[#0369A1]'
                    : 'bg-[#F0F4FC] text-[#465775]';
              const hasDot = !item.single_color && !!item.color_hex;
              const lightDot = item.color_hex ? isLightHex(item.color_hex) : false;

              return (
                <div
                  key={item.id}
                  className="relative mb-3 flex gap-3 rounded-[22px] border border-[#E8EDF7] bg-white p-3 shadow-[0_2px_10px_rgba(16,36,77,0.04)] last:mb-0"
                >
                  {/* Fotografía */}
                  <div className="relative aspect-[4/5] w-[104px] shrink-0 overflow-hidden rounded-[16px] bg-[#F0F4FC] md:w-[118px]">
                    {item.image_url ? (
                      <Image
                        src={item.image_url}
                        alt={item.name}
                        fill
                        sizes="118px"
                        className="object-cover object-center"
                      />
                    ) : (
                      <span
                        className="material-symbols-outlined absolute inset-0 flex items-center justify-center text-[22px] text-ink-subtle"
                        aria-hidden="true"
                      >
                        image
                      </span>
                    )}

                  </div>

                  {/* Datos */}
                  <div className="min-w-0 flex-1 pr-10">
                    <p className="text-[16px] font-extrabold leading-snug tracking-[-0.01em] text-[#10244D] md:text-[17px]">
                      {item.name}
                    </p>

                    <div className="mt-2 flex flex-col items-start gap-1.5">
                      {gender && (
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1.5 text-[12px] font-semibold leading-none ${genderClass}`}
                        >
                          {gender}
                        </span>
                      )}

                      {item.single_color ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCE9FB] px-3 py-1.5 text-[12px] font-semibold leading-none text-[#10244D]">
                          <span
                            className="material-symbols-outlined text-[15px] text-[#2460DB]"
                            style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}
                            aria-hidden="true"
                          >
                            palette
                          </span>
                          Color único
                        </span>
                      ) : hasDot ? (
                        <span
                          className="inline-flex items-center rounded-full bg-[#DCE9FB] px-3 py-1.5"
                          role="img"
                          aria-label="Color seleccionado"
                        >
                          <span
                            className={`block size-[16px] rounded-full ${
                              lightDot ? 'ring-1 ring-black/[0.18]' : 'ring-1 ring-black/[0.06]'
                            }`}
                            style={{ backgroundColor: item.color_hex }}
                          />
                        </span>
                      ) : null}

                      {item.size && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCE9FB] px-3 py-1.5 text-[12px] font-semibold leading-none text-[#10244D]">
                          <ClothingIcon
                            name="Camisetas"
                            className="size-[15px] shrink-0 text-[#2460DB]"
                          />
                          Talla: {item.size}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Eliminar */}
                  <button
                    type="button"
                    onClick={() => {
                      logProductEvent(item.id, 'remove_from_list', 'inquiry_panel');
                      removeFromInquiry(item.id);
                    }}
                    aria-label={`Quitar ${item.name} de la lista`}
                    className="absolute right-2.5 top-2.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#10244D] shadow-[0_2px_8px_rgba(16,36,77,0.12)] ring-1 ring-[#EDF0F7] transition-transform active:scale-90"
                  >
                    <span
                      className="material-symbols-outlined text-[18px]"
                      aria-hidden="true"
                    >
                      delete
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Acciones */}
          <div className="flex shrink-0 items-center gap-3 border-t border-[#E8EDF7] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 md:px-5">
            <button
              type="button"
              onClick={() => {
                clearInquiry();
                onClose();
              }}
              className="flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 text-[13px] font-bold text-[#1B4FD8] transition-colors hover:bg-[#F0F4FC] active:scale-95 sm:gap-2 sm:px-2 sm:text-[14px]"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                delete
              </span>
              Vaciar lista
            </button>

            <span aria-hidden="true" className="h-9 w-px shrink-0 bg-[#DCE3F0]" />

            <button
              type="button"
              onClick={onSend}
              disabled={!whatsappUrl}
              className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#1FA855] px-2.5 py-3 text-[13px] font-bold text-white transition-colors hover:bg-[#188C46] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:text-[15px]"
            >
              <WhatsappIcon className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" />
              Consultar por WhatsApp
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
