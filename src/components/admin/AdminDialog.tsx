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
  success: { icon: 'check_circle', ring: 'bg-[#eef7ee]', iconColor: 'text-[#2e7d32]' },
  error: { icon: 'error', ring: 'bg-[#fdf3f3]', iconColor: 'text-[#c62828]' },
  warning: { icon: 'warning', ring: 'bg-[#fff8e1]', iconColor: 'text-[#f57f17]' },
  confirm: { icon: 'delete', ring: 'bg-[#fdf3f3]', iconColor: 'text-[#c62828]' },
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
              className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-full text-[#888] transition-colors hover:bg-[#f4f2f0] hover:text-[#1a1a1a] active:scale-90"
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

            <h3 id="admin-dialog-title" className="mb-2 text-lg font-semibold text-[#1a1a1a]">
              {title}
            </h3>

            {children && (
              <div className="mb-6 text-sm leading-relaxed text-[#777]">{children}</div>
            )}

            {!children && <div className="mb-6" />}

            <div className="flex w-full gap-3">
              {cancelLabel && (
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 rounded-2xl bg-[#f2f2f0] py-3 text-sm font-semibold text-[#1a1a1a] transition-colors hover:bg-[#e8e8e4] active:scale-[0.98]"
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
                  variant === 'success' ? 'bg-[#1a1a1a] hover:bg-[#333]' : 'bg-[#c62828] hover:bg-[#a01f1f]'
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
