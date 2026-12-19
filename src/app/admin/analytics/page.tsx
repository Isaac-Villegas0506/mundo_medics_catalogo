'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { AdminPageHeader, AdminEmptyState } from '@/components/admin/ui';

/**
 * Fase 43 — ANALÍTICAS DE PRODUCTOS.
 *
 * Todo lo que se ve aquí sale de `product_events` (vía las vistas
 * `product_analytics`, `product_analytics_totals` y `product_events_daily`).
 * No hay ni un número inventado: si no hay eventos, se dice.
 *
 * Las vistas tienen `security_invoker = true`, así que las RLS de
 * `product_events` (solo admin) se aplican también a la lectura: un visitante
 * normal no puede ver estos datos aunque conociera la URL.
 */

type SortKey = 'popularidad' | 'views' | 'modal_opens' | 'total_inquiries';

interface AnalyticsRow {
  product_id: string;
  product_name: string;
  image_url: string | null;
  category: string | null;
  status: string | null;
  views: number;
  modal_opens: number;
  inquiries: number;
  inquiry_list: number;
  total_inquiries: number;
  last_event_at: string | null;
}

interface Totals {
  views: number;
  modal_opens: number;
  inquiries: number;
  inquiry_list: number;
  inquiry_lists: number;
  sessions: number;
}

interface DailyRow {
  product_id: string;
  day: string;
  event_type: string;
  total: number;
}

const EMPTY_TOTALS: Totals = {
  views: 0,
  modal_opens: 0,
  inquiries: 0,
  inquiry_list: 0,
  inquiry_lists: 0,
  sessions: 0,
};

const SORT_LABEL: Record<SortKey, string> = {
  popularidad: 'Popularidad',
  views: 'Más vistos',
  modal_opens: 'Modales abiertos',
  total_inquiries: 'Más consultados',
};

/** Popularidad relativa para la etiqueta Alta / Media / Baja. */
function popularityTier(row: AnalyticsRow, maxScore: number): { label: string; tone: 'high' | 'mid' | 'low' } {
  const score =
    row.views * 1 + row.modal_opens * 3 + row.inquiries * 5 + row.inquiry_list * 4;
  if (maxScore <= 0 || score <= 0) return { label: 'Sin datos', tone: 'low' };
  const ratio = score / maxScore;
  if (ratio >= 0.6) return { label: 'Alta', tone: 'high' };
  if (ratio >= 0.25) return { label: 'Media', tone: 'mid' };
  return { label: 'Baja', tone: 'low' };
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function AnalyticsPage() {
  const [rows, setRows] = useState<AnalyticsRow[]>([]);
  const [totals, setTotals] = useState<Totals>(EMPTY_TOTALS);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<SortKey>('popularidad');
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [rowsRes, totalsRes] = await Promise.all([
      supabase
        .from('product_analytics')
        .select(
          'product_id, product_name, image_url, category, status, views, modal_opens, inquiries, inquiry_list, total_inquiries, last_event_at'
        )
        .limit(500),
      supabase.from('product_analytics_totals').select('*').maybeSingle(),
    ]);

    if (rowsRes.error || totalsRes.error) {
      // La migración 015 aún no está aplicada: se avisa sin romper el panel.
      setUnavailable(true);
      setRows([]);
      setTotals(EMPTY_TOTALS);
      setLoading(false);
      return;
    }

    setUnavailable(false);
    setRows((rowsRes.data || []) as AnalyticsRow[]);
    setTotals({ ...EMPTY_TOTALS, ...((totalsRes.data || {}) as Partial<Totals>) });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /* Detalle de un producto: serie diaria de sus interacciones. */
  useEffect(() => {
    if (!selectedId) {
      setDaily([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDetail(true);
      const { data, error: dailyError } = await supabase
        .from('product_events_daily')
        .select('product_id, day, event_type, total')
        .eq('product_id', selectedId)
        .order('day', { ascending: true })
        .limit(2000);

      if (cancelled) return;
      if (dailyError) setDaily([]);
      else setDaily((data || []) as DailyRow[]);
      setLoadingDetail(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  /* Filtro por nombre y por rango de fechas (sobre `last_event_at`). */
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !row.product_name.toLowerCase().includes(q)) return false;
      if (fromDate || toDate) {
        const last = row.last_event_at ? row.last_event_at.slice(0, 10) : null;
        if (!last) return false;
        if (fromDate && last < fromDate) return false;
        if (toDate && last > toDate) return false;
      }
      return true;
    });
  }, [rows, query, fromDate, toDate]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      if (sortBy === 'popularidad') {
        const sa = a.views + a.modal_opens * 3 + a.inquiries * 5 + a.inquiry_list * 4;
        const sb = b.views + b.modal_opens * 3 + b.inquiries * 5 + b.inquiry_list * 4;
        if (sb !== sa) return sb - sa;
      } else {
        const diff = (b[sortBy] ?? 0) - (a[sortBy] ?? 0);
        if (diff !== 0) return diff;
      }
      return a.product_name.localeCompare(b.product_name, 'es');
    });
    return list;
  }, [filtered, sortBy]);

  const maxScore = useMemo(() => {
    let max = 0;
    for (const row of rows) {
      const score = row.views + row.modal_opens * 3 + row.inquiries * 5 + row.inquiry_list * 4;
      if (score > max) max = score;
    }
    return max;
  }, [rows]);

  const selected = useMemo(
    () => rows.find((r) => r.product_id === selectedId) ?? null,
    [rows, selectedId]
  );

  const totalInquiriesAll = totals.inquiries + totals.inquiry_list;
  const selectedShare =
    selected && totalInquiriesAll > 0
      ? Math.round((selected.total_inquiries / totalInquiriesAll) * 1000) / 10
      : 0;

  /* Serie del gráfico: últimos 14 días agrupados por día. */
  const chart = useMemo(() => {
    if (!selectedId || daily.length === 0) return [];
    const byDay = new Map<string, number>();
    for (const row of daily) {
      if (row.product_id !== selectedId) continue;
      const key = String(row.day).slice(0, 10);
      byDay.set(key, (byDay.get(key) || 0) + row.total);
    }
    const days = [...byDay.keys()].sort();
    return days.slice(-14).map((key) => ({
      key,
      label: new Date(`${key}T12:00:00-05:00`).toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'short',
      }),
      total: byDay.get(key) || 0,
    }));
  }, [daily, selectedId]);

  const maxChart = Math.max(...chart.map((c) => c.total), 1);

  const topInquiries = useMemo(
    () => [...rows].sort((a, b) => b.total_inquiries - a.total_inquiries).slice(0, 5),
    [rows]
  );
  const topViews = useMemo(
    () => [...rows].sort((a, b) => b.views - a.views).slice(0, 5),
    [rows]
  );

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

  return (
    <main className="mm-admin-main">
      <AdminPageHeader
        title="Analíticas de productos"
        subtitle="Interacciones reales registradas en la tienda: visualizaciones, aperturas de características y consultas."
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="mm-btn mm-btn-secondary"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              style={{ fontVariationSettings: "'wght' 300" }}
              aria-hidden="true"
            >
              refresh
            </span>
            Actualizar
          </button>
        }
      />

      {unavailable ? (
        <AdminEmptyState
          icon="insights"
          title="Analíticas no disponibles todavía"
          description="Falta aplicar la migración 015_product_analytics.sql en Supabase. En cuanto se aplique, los datos reales aparecerán aquí."
        />
      ) : (
        <>
          {/* ── Indicadores generales ─────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
            <MetricCard icon="visibility" label="Visualizaciones" value={totals.views} hint="Tarjetas vistas en pantalla" />
            <MetricCard icon="open_in_full" label="Modales abiertos" value={totals.modal_opens} hint="Aperturas de características" accent="blue" />
            <MetricCard icon="chat" label="Consultas" value={totalInquiriesAll} hint={`${totals.inquiries} individuales · ${totals.inquiry_list} en listas`} accent="green" />
            <MetricCard icon="checklist" label="Listas enviadas" value={totals.inquiry_lists} hint={`${totals.sessions} sesiones anónimas`} accent="amber" />
          </div>

          {/* ── Top consultados / Top vistos ──────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
            <TopList
              title="Productos más consultados"
              icon="chat"
              items={topInquiries.map((r) => ({
                id: r.product_id,
                name: r.product_name,
                image: r.image_url,
                value: r.total_inquiries,
                suffix: 'consultas',
              }))}
              onSelect={setSelectedId}
            />
            <TopList
              title="Productos más vistos"
              icon="visibility"
              items={topViews.map((r) => ({
                id: r.product_id,
                name: r.product_name,
                image: r.image_url,
                value: r.views,
                suffix: 'vistas',
              }))}
              onSelect={setSelectedId}
            />
          </div>

          {/* ── Ranking ───────────────────────────────────────────────── */}
          <section className="mm-panel mm-panel-pad">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#10244D]">Ranking de productos</h2>
                <p className="mt-0.5 text-[11px] text-[#7B879B]">
                  {sorted.length} producto{sorted.length === 1 ? '' : 's'} con actividad registrada
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Buscar</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Nombre del producto…"
                    className="min-h-10 w-[190px] rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] placeholder:text-[#8994A8] focus:border-[#2460DB] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Desde</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Hasta</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Ordenar</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortKey)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  >
                    {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
                      <option key={key} value={key}>
                        {SORT_LABEL[key]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {sorted.length === 0 ? (
              <AdminEmptyState
                icon="insights"
                title="Sin interacciones todavía"
                description="En cuanto los visitantes abran productos y consulten, el ranking se llenará con datos reales."
              />
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5EAF5] text-[11px] uppercase tracking-wide text-[#7B879B]">
                      <th className="py-2 pr-3 font-semibold">Producto</th>
                      <th className="py-2 px-3 text-right font-semibold">Visualizaciones</th>
                      <th className="py-2 px-3 text-right font-semibold">Modales abiertos</th>
                      <th className="py-2 px-3 text-right font-semibold">Consultas</th>
                      <th className="py-2 pl-3 text-right font-semibold">Popularidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((row) => {
                      const tier = popularityTier(row, maxScore);
                      const active = row.product_id === selectedId;
                      return (
                        <tr
                          key={row.product_id}
                          onClick={() => setSelectedId(row.product_id)}
                          className={`cursor-pointer border-b border-[#F0F4FC] text-[13px] transition-colors ${
                            active ? 'bg-[#EAF0FF]' : 'hover:bg-[#F7F9FE]'
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F0F4FC]">
                                {row.image_url ? (
                                  <Image
                                    src={row.image_url}
                                    alt={row.product_name}
                                    width={36}
                                    height={36}
                                    className="size-full object-cover"
                                  />
                                ) : (
                                  <span className="material-symbols-outlined text-[16px] text-[#AAB3C2]">image</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[#10244D]">{row.product_name}</p>
                                <p className="truncate text-[11px] text-[#7B879B]">{row.category || 'General'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">{row.views}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">{row.modal_opens}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">
                            {row.total_inquiries}
                            {row.inquiry_list > 0 && (
                              <span className="ml-1 text-[11px] text-[#7B879B]">({row.inquiry_list} en lista)</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                tier.tone === 'high'
                                  ? 'bg-[#EAF7F1] text-[#16A36A]'
                                  : tier.tone === 'mid'
                                    ? 'bg-[#FFF8E6] text-[#B07A1E]'
                                    : 'bg-[#F0F4FC] text-[#7B879B]'
                              }`}
                            >
                              {tier.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ── Detalle del producto seleccionado ─────────────────────── */}
          {selected && (
            <section className="mm-panel mm-panel-pad">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold text-[#10244D]">
                    {selected.product_name}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#7B879B]">
                    Última interacción: {formatDate(selected.last_event_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Cerrar detalle"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-[#7B879B] transition-colors hover:bg-[#F0F4FC]"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <DetailStat label="Visualizaciones" value={selected.views} />
                <DetailStat label="Modales abiertos" value={selected.modal_opens} />
                <DetailStat label="Consultas individuales" value={selected.inquiries} />
                <DetailStat label="Consultas desde listas" value={selected.inquiry_list} />
                <DetailStat label="% de las consultas" value={`${selectedShare}%`} />
              </div>

              <div className="mt-5">
                <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                  Evolución de interacciones
                </h3>
                {loadingDetail ? (
                  <div className="h-[150px] rounded-xl skeleton-shimmer" />
                ) : chart.length === 0 ? (
                  <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                    Sin interacciones registradas para este producto.
                  </p>
                ) : (
                  <>
                    <div className="flex h-[150px] items-end gap-1.5">
                      {chart.map((c) => (
                        <div key={c.key} className="group flex h-full flex-1 flex-col items-center justify-end">
                          <span className="mb-1 text-[9px] font-semibold text-[#7B879B]">
                            {c.total > 0 ? c.total : ''}
                          </span>
                          <div
                            className="w-full rounded-t-md bg-[#2460DB] transition-colors group-hover:bg-[#1D4ED8]"
                            style={{ height: `${Math.max((c.total / maxChart) * 100, c.total > 0 ? 4 : 1)}%` }}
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
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

/* ── Piezas ────────────────────────────────────────────────────────────── */

function MetricCard({
  icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: string;
  label: string;
  value: number;
  hint?: string;
  accent?: 'blue' | 'green' | 'amber';
}) {
  const accentBg =
    accent === 'blue'
      ? 'bg-[#EAF0FF] text-[#245ED6]'
      : accent === 'green'
        ? 'bg-[#EAF7F1] text-[#16A36A]'
        : accent === 'amber'
          ? 'bg-[#FFF8E6] text-[#B07A1E]'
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
        {value}
      </p>
      <p className="mt-1.5 text-[11px] md:text-[12px] font-medium text-[#10244D]">{label}</p>
      {hint && <p className="mt-0.5 text-[10px] md:text-[11px] text-[#7B879B]">{hint}</p>}
    </div>
  );
}

function DetailStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl bg-[#F7F9FE] px-3 py-2.5">
      <p className="text-[18px] font-semibold leading-none tabular-nums text-[#10244D]">{value}</p>
      <p className="mt-1 text-[10px] font-medium leading-tight text-[#7B879B]">{label}</p>
    </div>
  );
}

function TopList({
  title,
  icon,
  items,
  onSelect,
}: {
  title: string;
  icon: string;
  items: { id: string; name: string; image: string | null; value: number; suffix: string }[];
  onSelect: (id: string) => void;
}) {
  const visible = items.filter((item) => item.value > 0);
  return (
    <section className="mm-panel mm-panel-pad">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-[15px] font-semibold text-[#10244D]">{title}</h3>
        <span className="material-symbols-outlined text-[18px] text-[#AAB3C2]">{icon}</span>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
          Aún no hay datos.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {visible.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-[#F5F7FC]"
              >
                <span className="w-4 shrink-0 text-center text-[12px] font-bold tabular-nums text-[#AAB3C2]">
                  {i + 1}
                </span>
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F0F4FC]">
                  {item.image ? (
                    <Image src={item.image} alt={item.name} width={40} height={40} className="size-full object-cover" />
                  ) : (
                    <span className="material-symbols-outlined text-[16px] text-[#AAB3C2]">image</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[#10244D]">{item.name}</p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F0F4FC] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#465775]">
                  {item.value} {item.suffix}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
