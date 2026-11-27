import React from 'react';
import Image from 'next/image';
import { sanitizeMapEmbedUrl } from '@/utils/mapUrl';
import { useDelayedUnmount } from '@/hooks/useDelayedUnmount';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: Record<string, string>;
}

export default function LocationModal({ isOpen, onClose, settings }: LocationModalProps) {
  const iframeUrl = sanitizeMapEmbedUrl(settings.map_iframe_url || '');
  const { shouldRender, isLeaving } = useDelayedUnmount(isOpen, 240);

  if (!shouldRender) return null;

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm ${isLeaving ? 'mm-out' : 'mm-in'}`}
      />
      <div className="pointer-events-none fixed inset-0 z-[101] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-modal-title"
          className={`pointer-events-auto flex max-h-[90dvh] w-[90vw] max-w-[420px] flex-col overflow-hidden rounded-[24px] bg-surface shadow-xl ${isLeaving ? 'mm-out-pop' : 'mm-in-pop'}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-black/5 p-4">
            <h3 id="location-modal-title" className="text-lg font-semibold text-ink">
              Visítanos en Tienda
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ubicación"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-muted text-ink-secondary transition-colors hover:bg-surface-hover"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
            </button>
          </div>

          <div className="no-scrollbar flex flex-col gap-5 overflow-y-auto p-5">
            <div className="relative h-48 w-full overflow-hidden rounded-2xl bg-surface-muted">
              <Image
                src={settings.map_photo_url || "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?q=80&w=800&auto=format&fit=crop"}
                alt="Mundo Medic's Local"
                fill
                sizes="(max-width: 768px) 100vw, 480px"
                className="object-cover"
              />
              <div className="absolute bottom-3 left-3 rounded-lg bg-surface/90 px-3 py-1 text-xs font-semibold text-ink shadow-sm backdrop-blur-md">
                Mundo Medic&apos;s
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <p className="flex items-start gap-2 text-sm font-medium text-ink">
                <span className="material-symbols-outlined text-[18px] text-ink-secondary" aria-hidden="true">location_on</span>
                <span>Chiclayo, Perú</span>
              </p>
              <p className="pl-6 text-xs text-ink-muted">
                Encuentra nuestro local principal con los mejores productos médicos.
              </p>
            </div>

            <div className="h-64 w-full overflow-hidden rounded-2xl border border-black/5 bg-surface-muted">
              <iframe
                title="Mapa de ubicación de Mundo Medics"
                src={
                  iframeUrl ||
                  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3961.9961485695762!2d-79.84318188922221!3d-6.770321293198234!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x904cef0053e4ce5b%3A0xaf17958120503f79!2sMundo%20Medic&#39;s!5e0!3m2!1ses-419!2spe!4v1781481821993!5m2!1ses-419!2spe"
                }
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>

          <div className="border-t border-black/5 bg-canvas p-4">
            <a
              href={settings.map_directions_url || "https://maps.app.goo.gl/ay9nCUgq9SYtcxGA7"}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3.5 font-semibold text-white shadow-md transition-colors hover:bg-ink-secondary"
            >
              Ver ruta en Google Maps
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
