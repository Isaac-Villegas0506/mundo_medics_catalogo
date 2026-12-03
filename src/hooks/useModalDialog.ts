'use client';

import { useEffect, useRef } from 'react';
import type React from 'react';
import { acquireBodyScrollLock } from '@/utils/scrollLock';

interface UseModalDialogOptions {
  /** Debe ser true mientras el nodo `<dialog>` está montado (incluye transición de salida). */
  isMounted: boolean;
  /** Dispara el cierre al pulsar Escape o cancelar. */
  onClose: () => void;
  /** Foco inicial opcional al abrir el diálogo. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Permite cerrar con Escape (default: true). */
  closeOnEscape?: boolean;
}

/**
 * Estrategia reutilizable sobre `<dialog>` nativo (`showModal()`) (Fase 5).
 *
 * Aporta de serie:
 *  - Promoción al Top Layer del navegador (anidamiento LIFO sin peleas de z-index).
 *  - Aislamiento de `Escape`: solo cierra el diálogo superior aunque haya otros detrás.
 *  - Bloqueo de scroll con conteo de referencias (`acquireBodyScrollLock`).
 *  - Retorno automático del foco al disparador al cerrarse.
 */
export function useModalDialog({
  isMounted,
  onClose,
  initialFocusRef,
  closeOnEscape = true,
}: UseModalDialogOptions) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isMounted) return;
    const dialog = dialogRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const releaseScroll = acquireBodyScrollLock();

    if (dialog && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Entornos sin soporte completo de showModal degradan manteniendo el DOM visible.
      }
    }

    const focusTimer = window.setTimeout(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
      } else if (dialog && !dialog.contains(document.activeElement)) {
        const autoTarget = dialog.querySelector<HTMLElement>(
          'button:not([disabled]):not([tabindex="-1"]), [href], input:not([disabled]), [tabindex="0"]'
        );
        autoTarget?.focus();
      }
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
      if (dialog?.open) {
        dialog.close();
      }
      releaseScroll();
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isMounted, initialFocusRef]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (closeOnEscape) {
      onCloseRef.current();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (closeOnEscape) {
        onCloseRef.current();
      }
    }
  };

  return {
    dialogRef,
    dialogProps: {
      ref: dialogRef,
      onCancel: handleCancel,
      onKeyDown: handleKeyDown,
    },
  };
}
