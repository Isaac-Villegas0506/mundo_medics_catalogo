'use client';

import React, { useEffect, useRef } from 'react';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';
import { useModalDialog } from '@/hooks/useModalDialog';

type Variant = 'success' | 'error' | 'warning' | 'confirm';

interface AdminDialogProps {
  open: boolean;
  variant?: Variant;
  title: string;
  /** Texto o contenido del cuerpo. */
  children?: React.ReactNode;
  /** Texto del botón principal. */
  confirmLabel?: string;
  /** Texto del botón secundario. Si se omite, no se muestra. */
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  /** Deshabilita el botón principal (p. ej. cuenta atrás de borrado). */
  confirmDisabled?: boolean;
}

const VARIANT_STYLE: Record<Variant, { icon: string; ring: string; iconColor: string }> = {
  success: { icon: 'check_circle', ring: 'bg-[#EAF7F1]', iconColor: 'text-[#16A36A]' },
  error: { icon: 'error', ring: 'bg-[#FDF2F3]', iconColor: 'text-[#DC4B55]' },
  warning: { icon: 'warning', ring: 'bg-[#FFF8E6]', iconColor: 'text-[#D99A26]' },
  confirm: { icon: 'delete', ring: 'bg-[#FDF2F3]', iconColor: 'text-[#DC4B55]' },
};

/**
 * Fase 17 / Fase 5 — Modal de avisos del panel sobre `<dialog>` nativo.
 * Hereda cierre con Escape, bloqueo de scroll y retorno automático de foco.
 */
export default function AdminDialog(props: AdminDialogProps) {
  const { shouldRender, isLeaving } = useDelayedUnmount(props.open, 230);

  if (!shouldRender) return null;
  return <AdminDialogContent {...props} closing={isLeaving} />;
}

function AdminDialogContent({
  variant = 'success',
  title,
  children,
  confirmLabel = 'Entendido',
  cancelLabel,
  onConfirm,
  onCancel,
  confirmDisabled = false,
  closing,
}: AdminDialogProps & { closing: boolean }) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const style = VARIANT_STYLE[variant];
  const handleClose = () => (onCancel ?? onConfirm)();

  const { dialogProps } = useModalDialog({
    isMounted: true,
    onClose: handleClose,
    initialFocusRef: confirmRef,
  });

  // Protege Enter para confirmar solo cuando el foco está en confirmar o fuera de otro control.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !confirmDisabled) {
        const active = document.activeElement;
        const isOtherInteractive =
          active &&
          active !== confirmRef.current &&
          (active.tagName === 'BUTTON' ||
            active.tagName === 'A' ||
            active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.tagName === 'SELECT');
        if (!isOtherInteractive) onConfirm();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onConfirm, confirmDisabled]);

  return (
    <dialog
      {...dialogProps}
      aria-labelledby="admin-dialog-title"
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        className={`flex h-full w-full items-center justify-center bg-black/45 p-4 ${
          closing ? 'mm-out' : 'mm-in'
        }`}
        onClick={handleClose}
      >
        <div
          className={`w-full max-w-[400px] rounded-3xl bg-white p-6 shadow-2xl ${
            closing ? 'mm-out-pop' : 'mm-in-pop'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Botón de cierre propio */}
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Cerrar aviso"
              className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-full text-[#7B879B] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D] active:scale-90"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${style.ring}`}>
              <span className={`material-symbols-outlined text-[30px] ${style.iconColor}`} aria-hidden="true">
                {style.icon}
              </span>
            </div>

            <h3 id="admin-dialog-title" className="mb-2 text-lg font-semibold text-[#10244D]">
              {title}
            </h3>

            {children && (
              <div className="mb-6 text-sm leading-relaxed text-[#7B879B]">{children}</div>
            )}

            {!children && <div className="mb-6" />}

            <div className="flex w-full gap-3">
              {cancelLabel && (
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 rounded-2xl bg-[#F0F4FC] py-3 text-sm font-semibold text-[#10244D] transition-colors hover:bg-[#E5EAF5] active:scale-[0.98]"
                >
                  {cancelLabel}
                </button>
              )}
              <button
                ref={confirmRef}
                type="button"
                onClick={onConfirm}
                disabled={confirmDisabled}
                className={`flex-1 rounded-2xl py-3 text-sm font-semibold text-white transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                  variant === 'success' ? 'bg-[#2460DB] hover:bg-[#1D4ED8]' : 'bg-[#DC4B55] hover:bg-[#C03A45]'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
