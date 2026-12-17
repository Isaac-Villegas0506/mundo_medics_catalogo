/**
 * Gestor de bloqueo de scroll con conteo de referencias para modales anidados (Fase 5).
 *
 * Evita que al cerrar un visor hijo (por ej. ImageLightbox o Guía de tallas sobre
 * ProductModal) se restaure el scroll del documento mientras el modal padre sigue abierto.
 */
export interface ScrollLockTarget {
  getOverflow: () => string;
  setOverflow: (value: string) => void;
}

export function createScrollLockManager(target: ScrollLockTarget) {
  let lockCount = 0;
  let previousOverflow = '';

  const acquire = () => {
    if (lockCount === 0) {
      previousOverflow = target.getOverflow();
      target.setOverflow('hidden');
    }
    lockCount += 1;

    let released = false;
    return () => {
      if (released) return;
      released = true;
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        target.setOverflow(previousOverflow);
      }
    };
  };

  return {
    acquire,
    getCount: () => lockCount,
  };
}

/* El scrollbar vive en <html>, no en <body>: bloquear solo body deja la barra
   visible al abrir un diálogo a pantalla completa (visor de imagen). Se
   bloquean ambos y se restauran juntos. */
const domManager = createScrollLockManager({
  getOverflow: () =>
    typeof document !== 'undefined'
      ? `${document.documentElement.style.overflow}|${document.body.style.overflow}`
      : '',
  setOverflow: (value) => {
    if (typeof document === 'undefined') return;
    const [htmlOverflow = '', bodyOverflow = ''] = value.split('|');
    document.documentElement.style.overflow = htmlOverflow;
    document.body.style.overflow = bodyOverflow;
  },
});

/** Bloquea el scroll del documento y devuelve una función idempotente para liberarlo. */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};
  return domManager.acquire();
}
