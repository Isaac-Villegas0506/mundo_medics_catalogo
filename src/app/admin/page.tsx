'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { supabase } from '@/utils/supabase/client';
import { getLimaToday, getLimaLastDays } from '@/utils/limaDate';
import { ACTION_LABEL, ENTITY_LABEL } from '@/utils/activityLog';
import { AdminPageHeader } from '@/components/admin/ui';

/**
 * Fase 33 — Dashboard del administrador.
 *
 * Sustituye los indicadores anteriores (que solo derivaban de `products`) por
 * estadísticas reales:
 *   - Visitas de la web (tabla `page_views`, últimos 30 días)
 *   - Productos activos / inactivos / total
 *   - Categorías
 *   - Productos más vistos (`product_views`)
 *   - Actividad reciente (`admin_activity`)
 *
 * IMPORTANTE: si una métrica no tiene datos, se dice explícitamente
 * («Aún no hay datos»). No se inventa ningún número.
 */

interface Stats {
  visitsTotal: number;
  visitsToday: number;
  visitsDaily: { day: string; visits: number }[];
  totalProducts: number;
  activeProducts: number;
  inactiveProducts: number;
  totalCategories: number;
  featuredCount: number;
  topProducts: { id: string; name: string; image_url: string | null; category: string | null; views: number }[];
  activity: { id: number; action: string; entity: string; entity_name: string | null; detail: string | null; created_at: string }[];
  /** true si la tabla de métricas no existe o falló. */
  metricsUnavailable: boolean;
}

const EMPTY: Stats = {
  visitsTotal: 0,
  visitsToday: 0,
  visitsDaily: [],
  totalProducts: 0,
  activeProducts: 0,
  inactiveProducts: 0,
  totalCategories: 0,
  featuredCount: 0,
  topProducts: [],
  activity: [],
  metricsUnavailable: false,
};

/** Fecha relativa corta: «hace 3 min», «hace 2 h», «ayer». */
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ayer';
  if (d < 30) return `hace ${d} días`;
  return new Date(iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
}

export default function AdminPage() {
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      // ── Productos (siempre disponibles) ────────────────────────────────
      const { data: products } = await supabase
        .from('products')
        .select('id, name, image_url, category, status, is_featured');

      const list = products || [];
      const active = list.filter((p) => p.status === 'Disponible').length;

      // ── Categorías ─────────────────────────────────────────────────────
      const { data: cats } = await supabase.from('categories').select('id');

      // ── Métricas (pueden no existir si la migración no se aplicó) ──────
      let metricsUnavailable = false;
      let visitsDaily: { day: string; visits: number }[] = [];
      let visitsTotal = 0;
      let visitsToday = 0;
      let topProducts: Stats['topProducts'] = [];
      let activity: Stats['activity'] = [];

      /* Las vistas `page_views_daily` y `product_views_ranking` cambiaron de
         columnas en la migración 008 (`total_views`, `product_name`,
         `view_count`). Se consultan con esos nombres y se normalizan aquí. */
      const [dailyRes, rankingRes, activityRes] = await Promise.all([
        supabase.from('page_views_daily').select('day, total_views'),
        supabase
          .from('product_views_ranking')
          .select('product_id, product_name, image_url, view_count')
          .limit(5),
        supabase
          .from('admin_activity')
          .select('id, action, entity, entity_name, detail, created_at')
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      if (dailyRes.error || rankingRes.error || activityRes.error) {
        metricsUnavailable = true;
      } else {
        visitsDaily = ((dailyRes.data || []) as { day: string; total_views: number }[]).map((d) => ({
          day: d.day,
          visits: Number(d.total_views) || 0,
        }));
        visitsTotal = visitsDaily.reduce((a, d) => a + (d.visits || 0), 0);

        // Fase 1: «Hoy» usando la zona horaria America/Lima, no UTC
        const today = getLimaToday();
        visitsToday = visitsDaily.find((d) => String(d.day).slice(0, 10) === today)?.visits || 0;

        const categoryById = new Map(list.map((p) => [p.id, p.category]));
        topProducts = ((rankingRes.data || []) as {
          product_id: string;
          product_name: string | null;
          image_url: string | null;
          view_count: number;
        }[])
          .map((r) => ({
            id: r.product_id,
            name: r.product_name || 'Producto',
            image_url: r.image_url,
            category: categoryById.get(r.product_id) ?? null,
            views: Number(r.view_count) || 0,
          }))
          .filter((p) => p.views > 0);

        activity = (activityRes.data || []) as Stats['activity'];
      }

      setStats({
        visitsTotal,
        visitsToday,
        visitsDaily,
        totalProducts: list.length,
        activeProducts: active,
        inactiveProducts: list.length - active,
        totalCategories: (cats || []).length,
        featuredCount: list.filter((p) => p.is_featured).length,
        topProducts,
        activity,
        metricsUnavailable,
      });
      setLoading(false);
    }

    load();
  }, []);

  /* Datos del gráfico: se rellenan los días sin visitas con 0 para que la
     gráfica no tenga huecos. Se muestran los últimos 14 días. */
  const chart = useMemo(() => {
    if (stats.visitsDaily.length === 0) return [];
    const byDay = new Map(stats.visitsDaily.map((d) => [String(d.day).slice(0, 10), d.visits]));
    const out: { label: string; visits: number }[] = [];
    // Fase 1: usar zona horaria Lima para las claves de los últimos 14 días
    const limaKeys = getLimaLastDays(14);
    for (const key of limaKeys) {
      const d = new Date(`${key}T12:00:00-05:00`);
      out.push({
        label: d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }),
        visits: byDay.get(key) || 0,
      });
    }
    return out;
  }, [stats.visitsDaily]);

  const maxVisits = Math.max(...chart.map((c) => c.visits), 1);

  if (loading) {
    return (
      <main className="mm-admin-main">
        <div className="h-8 w-64 rounded-lg skeleton-shimmer" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
        <div className="mm-panel h-64 skeleton-shimmer" />
      </main>
    );
  }

  const activoPct = stats.totalProducts > 0
    ? Math.round((stats.activeProducts / stats.totalProducts) * 100)
    : 0;

  return (
    <main className="mm-admin-main">
      {/* Cabecera — mismo sistema de diseño que el resto del panel */}
      <AdminPageHeader
        title="Resumen de la tienda"
        subtitle="Estadísticas reales del catálogo."
        actions={
          <>
            <Link
              href="/admin/products/new"
              className="mm-btn mm-btn-primary flex-1 sm:flex-none"
            >
              <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }}>add</span>
              Nuevo producto
            </Link>
            <Link
              href="/"
              target="_blank"
              className="mm-btn mm-btn-secondary flex-1 sm:flex-none"
            >
              <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }}>storefront</span>
              Ver tienda
            </Link>
          </>
        }
      />

      {/* Tarjetas de métricas — 2 columnas en móvil, 4 en escritorio */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        <StatCard
          icon="visibility"
          label="Visitas (30 días)"
          value={stats.visitsTotal}
          hint={stats.visitsToday > 0 ? `${stats.visitsToday} hoy` : 'Sin visitas hoy'}
          muted={stats.metricsUnavailable}
        />
        <StatCard
          icon="inventory_2"
          label="Productos activos"
          value={stats.activeProducts}
          hint={`${activoPct}% del total`}
          accent="green"
        />
        <StatCard
          icon="visibility_off"
          label="Productos inactivos"
          value={stats.inactiveProducts}
          hint={stats.inactiveProducts === 0 ? 'Todos publicados' : 'Ocultos en la tienda'}
          accent={stats.inactiveProducts > 0 ? 'amber' : undefined}
        />
        <StatCard
          icon="category"
          label="Categorías"
          value={stats.totalCategories}
          hint={`${stats.featuredCount} destacados`}
        />
      </div>

      {/* Gráfico de visitas + estado del catálogo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
        {/* Gráfico */}
        <section className="mm-panel mm-panel-pad lg:col-span-2">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#10244D]">Visitas · últimos 14 días</h3>
              <p className="text-[11px] text-[#7B879B] mt-0.5">
                {stats.metricsUnavailable
                  ? 'Sin datos de visitas por ahora'
                  : stats.visitsTotal === 0
                  ? 'Aún no hay datos: las visitas empezarán a contarse desde ahora'
                  : `${stats.visitsTotal} visitas en 30 días`}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[#F0F4FC] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7B879B]">
              Real
            </span>
          </div>

          {chart.length === 0 || stats.visitsTotal === 0 ? (
            <EmptyBlock
              icon="bar_chart"
              title="Sin visitas registradas"
              text="Cuando alguien entre a la tienda, las visitas aparecerán aquí."
            />
          ) : (
            <>
              <div className="flex h-[150px] md:h-[180px] items-end gap-1 md:gap-1.5">
                {chart.map((c, i) => (
                  <div key={i} className="group flex flex-1 flex-col items-center justify-end h-full">
                    <span className="mb-1 text-[9px] font-semibold text-[#7B879B] transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
                      {c.visits > 0 ? c.visits : ''}
                    </span>
                    <div
                      className="w-full rounded-t-md bg-[#2460DB] transition-colors group-hover:bg-[#1D4ED8]"
                      style={{ height: `${Math.max((c.visits / maxVisits) * 100, c.visits > 0 ? 4 : 1)}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[9px] text-[#AAB3C2]">
                <span>{chart[0]?.label}</span>
                <span>{chart[chart.length - 1]?.label}</span>
              </div>
            </>
          )}
        </section>

        {/* Estado del catálogo */}
        <section className="mm-panel mm-panel-pad">
          <h3 className="mb-4 text-[15px] font-semibold text-[#10244D]">Estado del catálogo</h3>

          <div className="flex flex-col gap-3">
            <ProgressRow label="Publicados" value={stats.activeProducts} total={stats.totalProducts} color="#16A36A" />
            <ProgressRow label="Ocultos" value={stats.inactiveProducts} total={stats.totalProducts} color="#D99A26" />
          </div>

          <div className="mt-5 border-t border-[#E5EAF5] pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] text-[#7B879B]">Total de productos</span>
              <span className="text-[20px] font-semibold tabular-nums text-[#10244D]">{stats.totalProducts}</span>
            </div>
          </div>

          <Link
            href="/admin/products"
            className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-[#F0F4FC] py-2.5 text-[12px] font-semibold text-[#10244D] transition-colors hover:bg-[#E8ECF4]"
          >
            Administrar productos
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </Link>
        </section>
      </div>

      {/* Productos más vistos + actividad reciente */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        <section className="mm-panel mm-panel-pad">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-[#10244D]">Productos más vistos</h3>
            <span className="material-symbols-outlined text-[18px] text-[#AAB3C2]">trending_up</span>
          </div>

          {stats.topProducts.length === 0 ? (
            <EmptyBlock
              icon="visibility"
              title="Sin vistas todavía"
              text={stats.metricsUnavailable
                ? 'Sin datos de visitas por ahora.'
                : 'Cuando los clientes abran una ficha, verás aquí el ranking.'}
              compact
            />
          ) : (
            <ol className="flex flex-col gap-2">
              {stats.topProducts.map((p, i) => (
                <li key={p.id}>
                  <Link
                    href={`/admin/products/${p.id}`}
                    className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[#F5F7FC]"
                  >
                    <span className="w-4 shrink-0 text-center text-[12px] font-bold tabular-nums text-[#AAB3C2]">
                      {i + 1}
                    </span>
                    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F0F4FC]">
                      {p.image_url ? (
                        <Image src={p.image_url} alt={p.name} width={40} height={40} className="size-full object-cover" />
                      ) : (
                        <span className="material-symbols-outlined text-[16px] text-[#AAB3C2]">image</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#10244D]">{p.name}</p>
                      <p className="truncate text-[11px] text-[#7B879B]">{p.category || 'General'}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#F0F4FC] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#465775]">
                      {p.views}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="mm-panel mm-panel-pad">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-[#10244D]">Actividad reciente</h3>
            <span className="material-symbols-outlined text-[18px] text-[#AAB3C2]">history</span>
          </div>

          {stats.activity.length === 0 ? (
            <EmptyBlock
              icon="history"
              title="Sin actividad"
              text="Las acciones que hagas en el panel aparecerán aquí."
              compact
            />
          ) : (
            <ul className="flex flex-col gap-1">
              {stats.activity.map((a) => (
                <li key={a.id} className="flex items-start gap-2.5 rounded-xl px-2 py-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#2460DB]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] leading-snug text-[#10244D]">
                      <span className="font-semibold">{ACTION_LABEL[a.action] || a.action}</span>{' '}
                      {ENTITY_LABEL[a.entity] || a.entity}
                      {a.entity_name ? <span className="text-[#7B879B]"> · {a.entity_name}</span> : null}
                    </p>
                    <p className="text-[10px] text-[#AAB3C2]">{timeAgo(a.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

/* ── Piezas ────────────────────────────────────────────────────────────── */

function StatCard({
  icon,
  label,
  value,
  hint,
  accent,
  muted,
}: {
  icon: string;
  label: string;
  value: number;
  hint?: string;
  accent?: 'green' | 'amber';
  muted?: boolean;
}) {
  const accentBg =
    accent === 'green' ? 'bg-[#EAF7F1] text-[#16A36A]'
    : accent === 'amber' ? 'bg-[#FFF8E6] text-[#B07A1E]'
    : 'bg-[#F0F4FC] text-[#465775]';

  return (
    <div className="rounded-2xl border border-[#E5EAF5] bg-white p-3.5 md:p-5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className={`flex size-8 items-center justify-center rounded-lg ${accentBg}`}>
          <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'wght' 300" }}>
            {icon}
          </span>
        </span>
      </div>
      <p className="text-[22px] md:text-[28px] font-semibold leading-none tabular-nums text-[#10244D]">
        {muted ? '—' : value}
      </p>
      <p className="mt-1.5 text-[11px] md:text-[12px] font-medium text-[#10244D]">{label}</p>
      {hint && <p className="mt-0.5 text-[10px] md:text-[11px] text-[#7B879B]">{hint}</p>}
    </div>
  );
}

function ProgressRow({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[12px] text-[#465775]">{label}</span>
        <span className="text-[12px] font-semibold tabular-nums text-[#10244D]">
          {value} <span className="font-normal text-[#AAB3C2]">({pct}%)</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF5]">
        <div
          className="h-full w-full origin-left rounded-full transition-transform duration-500"
          style={{ transform: `scaleX(${pct / 100})`, background: color }}
        />
      </div>
    </div>
  );
}

function EmptyBlock({
  icon,
  title,
  text,
  compact,
}: {
  icon: string;
  title: string;
  text: string;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-8' : 'py-12'}`}>
      <span className="material-symbols-outlined mb-2 text-[28px] text-[#DCE3F0]">{icon}</span>
      <p className="text-[12px] font-medium text-[#7B879B]">{title}</p>
      <p className="mt-0.5 max-w-[240px] text-[11px] leading-relaxed text-[#AAB3C2]">{text}</p>
    </div>
  );
}
