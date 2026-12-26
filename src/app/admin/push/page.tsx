'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/utils/supabase/client';
import AdminDialog from '@/components/admin/AdminDialog';
import { AdminPageHeader, AdminCard, AdminButton, AdminField, AdminInput, AdminTextarea, AdminSelect, AdminEmptyState } from '@/components/admin/ui';

/**
 * Fase 54 — Notificaciones push (panel de administración).
 *
 * Resume suscriptores reales, permite redactar y enviar una notificación
 * (título, mensaje, imagen y enlace de destino) y muestra el historial de
 * campañas con enviados, fallidos y clics. Todas las lecturas pasan por RLS de
 * administrador; el envío real lo hace /api/push/send en el servidor con las
 * claves VAPID privadas.
 */

interface Overview {
  total: number;
  active: number;
  inactive: number;
  with_failures: number;
  new_30d: number;
  last_seen: string | null;
}

interface Campaign {
  id: string;
  title: string;
  body: string;
  url: string | null;
  image_url: string | null;
  kind: string;
  status: string;
  target_count: number;
  sent_count: number;
  failed_count: number;
  clicked_count: number;
  error_message: string | null;
  scheduled_for: string | null;
  sent_at: string | null;
  created_at: string;
}

const KIND_LABELS: Record<string, string> = {
  new_product: 'Nuevo producto',
  collection: 'Nueva colección',
  promotion: 'Promoción',
  discount: 'Descuento',
  featured: 'Destacado',
  custom: 'Personalizada',
};

const EMPTY_OVERVIEW: Overview = {
  total: 0,
  active: 0,
  inactive: 0,
  with_failures: 0,
  new_30d: 0,
  last_seen: null,
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function AdminPushPage() {
  const [overview, setOverview] = useState<Overview>(EMPTY_OVERVIEW);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [sending, setSending] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [kind, setKind] = useState('custom');

  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error' | 'warning';
    title: string;
    body: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);

    const [ovRes, campRes] = await Promise.all([
      supabase.rpc('push_admin_overview'),
      supabase
        .from('push_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (ovRes.error || campRes.error) {
      /* Migración 020 pendiente: se avisa sin romper el panel. */
      setUnavailable(true);
      setLoading(false);
      return;
    }

    setUnavailable(false);
    setOverview({ ...EMPTY_OVERVIEW, ...((ovRes.data || {}) as Partial<Overview>) });
    setCampaigns((campRes.data || []) as Campaign[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    /* Diferido: evita setState síncrono dentro del efecto (cascada de renders). */
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleSend = async () => {
    if (title.trim().length < 2 || body.trim().length < 2) {
      setDialog({
        variant: 'error',
        title: 'Faltan datos',
        body: 'Escribe un título y un mensaje para la notificación.',
      });
      return;
    }
    if (overview.active === 0) {
      setDialog({
        variant: 'warning',
        title: 'Sin suscriptores activos',
        body: 'Todavía no hay nadie suscrito a las notificaciones. La campaña se guardaría sin envíos.',
      });
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || '/',
          imageUrl: imageUrl.trim() || null,
          kind,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        failed?: number;
        target?: number;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setDialog({
          variant: 'error',
          title: 'No se pudo enviar',
          body: data.error || 'El servidor rechazó el envío.',
        });
      } else {
        setDialog({
          variant: 'success',
          title: 'Notificación enviada',
          body: `${data.sent ?? 0} enviadas correctamente de ${data.target ?? 0} suscriptores.${data.failed ? ` ${data.failed} fallaron.` : ''}`,
        });
        setTitle('');
        setBody('');
        setUrl('');
        setImageUrl('');
        setKind('custom');
        await load();
      }
    } catch {
      setDialog({
        variant: 'error',
        title: 'Error de red',
        body: 'No se pudo contactar con el servidor de envío.',
      });
    }
    setSending(false);
  };

  return (
    <main className="mm-admin-main">
      <AdminPageHeader
        title="Notificaciones Push"
        subtitle="Avisa de nuevos productos, promociones y descuentos a quienes aceptaron recibir notificaciones."
        actions={
          <AdminButton variant="secondary" onClick={() => void load()} disabled={loading}>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              refresh
            </span>
            Actualizar
          </AdminButton>
        }
      />

      {unavailable ? (
        <AdminEmptyState
          icon="notifications"
          title="Notificaciones push no disponibles todavía"
          description="Falta aplicar la migración 020_push_notifications.sql en Supabase y configurar las claves VAPID del servidor."
        />
      ) : loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
      ) : (
        <>
          {/* ── Resumen ─────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
            <StatCard label="Suscriptores" value={overview.total} icon="group" />
            <StatCard label="Activos" value={overview.active} icon="notifications_active" accent="green" />
            <StatCard label="Inactivos" value={overview.inactive} icon="notifications_off" accent="amber" />
            <StatCard label="Nuevos (30 días)" value={overview.new_30d} icon="fiber_new" accent="blue" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* ── Nueva notificación ────────────────────────────────── */}
            <AdminCard
              title="Nueva notificación"
              description="Se envía a todos los suscriptores activos. El permiso lo dio cada usuario en su navegador."
            >
              <div className="flex flex-col gap-4">
                <AdminField label="Título">
                  <AdminInput
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={80}
                    placeholder="Ej. Nuevo scrub en el catálogo"
                  />
                </AdminField>

                <AdminField label="Mensaje">
                  <AdminTextarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={3}
                    maxLength={200}
                    placeholder="Ej. Ya está disponible la nueva colección."
                  />
                </AdminField>

                <AdminField label="Enlace de destino" hint="Ruta dentro del catálogo, p. ej. /product?id=… o /categories/scrubs-medicos">
                  <AdminInput
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    maxLength={300}
                    placeholder="/"
                  />
                </AdminField>

                <AdminField label="Imagen (opcional)" hint="URL https de una imagen del catálogo.">
                  <AdminInput
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    maxLength={500}
                    placeholder="https://…"
                  />
                </AdminField>

                <AdminField label="Tipo">
                  <AdminSelect value={kind} onChange={(e) => setKind(e.target.value)}>
                    {Object.entries(KIND_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </AdminSelect>
                </AdminField>

                <AdminButton onClick={() => void handleSend()} disabled={sending}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    send
                  </span>
                  {sending ? 'Enviando…' : 'Enviar notificación'}
                </AdminButton>
              </div>
            </AdminCard>

            {/* ── Historial ─────────────────────────────────────────── */}
            <AdminCard title="Historial de campañas" description="Últimas 50 notificaciones enviadas.">
              {campaigns.length === 0 ? (
                <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                  Aún no se ha enviado ninguna notificación.
                </p>
              ) : (
                <ul className="flex max-h-[520px] flex-col gap-2 overflow-y-auto pr-1">
                  {campaigns.map((c) => (
                    <li key={c.id} className="rounded-xl border border-[#E5EAF5] bg-white p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[#10244D]">
                            {c.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#465775]">{c.body}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#F0F4FC] px-2 py-0.5 text-[10px] font-semibold text-[#465775]">
                          {KIND_LABELS[c.kind] || c.kind}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7B879B]">
                        <span>{formatDate(c.sent_at || c.created_at)}</span>
                        <span className="text-[#16A36A]">{c.sent_count} enviados</span>
                        {c.failed_count > 0 && (
                          <span className="text-[#DC4B55]">{c.failed_count} fallidos</span>
                        )}
                        <span>{c.clicked_count} clics</span>
                        <span className="rounded bg-[#F0F4FC] px-1.5 py-0.5">{c.status}</span>
                      </div>
                      {c.error_message && (
                        <p className="mt-1 text-[11px] text-[#DC4B55]">{c.error_message}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </AdminCard>
          </div>
        </>
      )}

      {dialog && (
        <AdminDialog
          open
          variant={dialog.variant}
          title={dialog.title}
          confirmLabel="Entendido"
          onConfirm={() => setDialog(null)}
        >
          <p>{dialog.body}</p>
        </AdminDialog>
      )}
    </main>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number;
  icon: string;
  accent?: 'green' | 'amber' | 'blue';
}) {
  const accentBg =
    accent === 'green'
      ? 'bg-[#EAF7F1] text-[#16A36A]'
      : accent === 'amber'
        ? 'bg-[#FFF8E6] text-[#B07A1E]'
        : accent === 'blue'
          ? 'bg-[#EAF0FF] text-[#245ED6]'
          : 'bg-[#F0F4FC] text-[#465775]';

  return (
    <div className="rounded-2xl border border-[#E5EAF5] bg-white p-3.5 md:p-5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className={`flex size-8 items-center justify-center rounded-lg ${accentBg}`}>
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            {icon}
          </span>
        </span>
      </div>
      <p className="text-[22px] font-semibold leading-none tabular-nums text-[#10244D] md:text-[28px]">
        {value}
      </p>
      <p className="mt-1.5 text-[11px] font-medium text-[#10244D] md:text-[12px]">{label}</p>
    </div>
  );
}
