'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { AdminPageHeader, AdminEmptyState } from '@/components/admin/ui';

/**
 * Fase 48 — ANALÍTICAS DE PRODUCTOS (avanzado).
 *
 * Todo lo que se ve aquí sale de `product_events` vía las funciones RPC de la
 * migración 016 (`analytics_overview`, `analytics_products`, `analytics_searches`,
 * `analytics_timeseries`, `analytics_hours`, `analytics_product_events`).
 *
 * Las funciones comprueban `public.is_admin()` en el servidor: un visitante
 * anónimo no puede leer estos datos aunque conociera la URL.
 *
 * No hay ni un número inventado: si no hay eventos, se dice.
 */

type PeriodKey = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'custom';

interface Overview {
  views: number;
  unique_products: number;
  modal_opens: number;
  inquiries: number;
  inquiry_list: number;
  inquiry_lists: number;
  inquiry_products: number;
  searches: number;
  searches_empty: number;
  sessions: number;
  visitors: number;
  add_to_list: number;
  card_clicks: number;
  filters: number;
  modal_avg_ms: number | null;
}

interface ProductRow {
  product_id: string;
  product_name: string;
  image_url: string | null;
  category: string | null;
  status: string | null;
  university_id: string | null;
  university_name: string | null;
  views: number;
  unique_visitors: number;
  modal_opens: number;
  modal_avg_ms: number | null;
  inquiries: number;
  inquiry_list: number;
  total_inquiries: number;
  searches: number;
  add_to_list: number;
  card_clicks: number;
  last_event_at: string | null;
}

interface SearchRow {
  query: string;
  total: number;
  empty: number;
  unique_visitors: number;
  last_searched: string | null;
}

interface TimeRow {
  day: string;
  event_type: string;
  total: number;
}

interface HourRow {
  hour: number;
  weekday: number;
  total: number;
}

interface EventRow {
  id: number;
  event_type: string;
  source: string | null;
  session_id: string | null;
  visitor_id: string | null;
  duration_ms: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

/** Fase 52 — Fila del ranking inteligente (RPC `analytics_ranking`, solo admin). */
interface RankingRow {
  product_id: string;
  product_name: string;
  image_url: string | null;
  category: string | null;
  status: string | null;
  created_at: string | null;
  views: number;
  modal_opens: number;
  add_to_list: number;
  inquiries: number;
  open_rate: number | null;
  add_rate: number | null;
  novelty: number | null;
  size_score: number | null;
  score: number | null;
  category_score: number | null;
  confidence: number | null;
  exploration_priority: number | null;
  computed_at: string | null;
}

const EMPTY_OVERVIEW: Overview = {
  views: 0,
  unique_products: 0,
  modal_opens: 0,
  inquiries: 0,
  inquiry_list: 0,
  inquiry_lists: 0,
  inquiry_products: 0,
  searches: 0,
  searches_empty: 0,
  sessions: 0,
  visitors: 0,
  add_to_list: 0,
  card_clicks: 0,
  filters: 0,
  modal_avg_ms: null,
};

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Hoy' },
  { key: 'yesterday', label: 'Ayer' },
  { key: '7d', label: '7 días' },
  { key: '30d', label: '30 días' },
  { key: '90d', label: '90 días' },
  { key: 'custom', label: 'Personalizado' },
];

const EVENT_LABEL: Record<string, string> = {
  view: 'Visualización',
  modal_open: 'Modal abierto',
  inquiry: 'Consulta individual',
  inquiry_list: 'Consulta en lista',
  inquiry_list_batch: 'Lista enviada',
  search: 'Búsqueda',
  search_no_results: 'Búsqueda sin resultados',
  card_click: 'Clic en tarjeta',
  add_to_list: 'Añadido a lista',
  remove_from_list: 'Retirado de lista',
  filter_apply: 'Filtro aplicado',
  share: 'Compartido',
};

/** Rango de fechas (UTC) para el período elegido. */
function periodRange(key: PeriodKey, fromInput: string, toInput: string): { from: Date; to: Date } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

  if (key === 'today') return { from: startOfDay(now), to: endOfDay(now) };
  if (key === 'yesterday') {
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return { from: startOfDay(y), to: endOfDay(y) };
  }
  if (key === 'custom') {
    const from = fromInput ? new Date(`${fromInput}T00:00:00`) : startOfDay(now);
    const to = toInput ? new Date(`${toInput}T23:59:59`) : endOfDay(now);
    return { from, to };
  }
  const days = key === '7d' ? 7 : key === '30d' ? 30 : 90;
  return { from: new Date(now.getTime() - days * 86400000), to: now };
}

/** Rango anterior de igual duración, para la comparación. */
function previousRange(from: Date, to: Date): { from: Date; to: Date } {
  const span = to.getTime() - from.getTime();
  return { from: new Date(from.getTime() - span), to: new Date(from.getTime()) };
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 100);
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

function formatDateTime(iso: string | null): string {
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

function formatMs(ms: number | null): string {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');

  const [overview, setOverview] = useState<Overview>(EMPTY_OVERVIEW);
  const [prevOverview, setPrevOverview] = useState<Overview>(EMPTY_OVERVIEW);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [searches, setSearches] = useState<SearchRow[]>([]);
  const [timeseries, setTimeseries] = useState<TimeRow[]>([]);
  const [hours, setHours] = useState<HourRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [sortBy, setSortBy] = useState<string>('popularidad');
  const [query, setQuery] = useState('');
  const [uniFilter, setUniFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);

  /* Fase 52 — Ranking inteligente (puntuación, exploración, diversidad). */
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [rankingAvailable, setRankingAvailable] = useState(false);
  const [refreshingRanking, setRefreshingRanking] = useState(false);

  const range = useMemo(() => periodRange(period, fromInput, toInput), [period, fromInput, toInput]);
  const prev = useMemo(() => previousRange(range.from, range.to), [range]);

  const load = useCallback(async () => {
    setLoading(true);

    const [ovRes, prevRes, prodRes, searchRes, tsRes, hourRes, rankRes] = await Promise.all([
      supabase.rpc('analytics_overview', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
      }),
      supabase.rpc('analytics_overview', {
        p_from: prev.from.toISOString(),
        p_to: prev.to.toISOString(),
      }),
      supabase.rpc('analytics_products', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
      }),
      supabase.rpc('analytics_searches', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
      }),
      supabase.rpc('analytics_timeseries', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
      }),
      supabase.rpc('analytics_hours', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
      }),
      supabase.rpc('analytics_ranking'),
    ]);

    /* Fase 52 — El ranking puede no existir si la migración 019 está pendiente:
       se oculta su bloque sin afectar al resto del panel. */
    setRankingAvailable(!rankRes.error);
    setRanking((rankRes.data || []) as RankingRow[]);

    if (ovRes.error || prodRes.error) {
      // La migración 016 aún no está aplicada: se avisa sin romper el panel.
      setUnavailable(true);
      setOverview(EMPTY_OVERVIEW);
      setPrevOverview(EMPTY_OVERVIEW);
      setProducts([]);
      setSearches([]);
      setTimeseries([]);
      setHours([]);
      setLoading(false);
      return;
    }

    setUnavailable(false);
    setOverview({ ...EMPTY_OVERVIEW, ...((ovRes.data || {}) as Partial<Overview>) });
    setPrevOverview({ ...EMPTY_OVERVIEW, ...((prevRes.data || {}) as Partial<Overview>) });
    setProducts((prodRes.data || []) as ProductRow[]);
    setSearches((searchRes.data || []) as SearchRow[]);
    setTimeseries((tsRes.data || []) as TimeRow[]);
    setHours((hourRes.data || []) as HourRow[]);
    setLastUpdated(new Date());
    setLoading(false);
  }, [range, prev]);

  useEffect(() => {
    void load();
  }, [load]);

  /* Historial del producto seleccionado. */
  useEffect(() => {
    if (!selectedId) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingEvents(true);
      const { data, error } = await supabase.rpc('analytics_product_events', {
        p_product_id: selectedId,
        p_limit: 100,
      });
      if (cancelled) return;
      setEvents(error ? [] : ((data || []) as EventRow[]));
      setLoadingEvents(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const universities = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) if (p.university_name) set.add(p.university_name);
    return [...set].sort();
  }, [products]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) if (p.category) set.add(p.category);
    return [...set].sort();
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.product_name.toLowerCase().includes(q)) return false;
      if (uniFilter && p.university_name !== uniFilter) return false;
      if (catFilter && p.category !== catFilter) return false;
      return true;
    });
  }, [products, query, uniFilter, catFilter]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    const score = (p: ProductRow) =>
      p.views + p.modal_opens * 3 + p.total_inquiries * 5 + p.add_to_list * 2;

    list.sort((a, b) => {
      switch (sortBy) {
        case 'views':
          return b.views - a.views;
        case 'modal_opens':
          return b.modal_opens - a.modal_opens;
        case 'total_inquiries':
          return b.total_inquiries - a.total_inquiries;
        case 'searches':
          return b.searches - a.searches;
        case 'unique_visitors':
          return b.unique_visitors - a.unique_visitors;
        case 'conversion': {
          const ca = a.views > 0 ? a.total_inquiries / a.views : 0;
          const cb = b.views > 0 ? b.total_inquiries / b.views : 0;
          return cb - ca;
        }
        case 'low_conversion': {
          const ca = a.views > 0 ? a.total_inquiries / a.views : 0;
          const cb = b.views > 0 ? b.total_inquiries / b.views : 0;
          return ca - cb;
        }
        case 'low_activity':
          return score(a) - score(b);
        default:
          return score(b) - score(a);
      }
    });
    return list;
  }, [filtered, sortBy]);

  const selected = useMemo(
    () => products.find((p) => p.product_id === selectedId) ?? null,
    [products, selectedId]
  );

  /* Serie diaria del período: total de eventos por día. */
  const chart = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const row of timeseries) {
      const key = String(row.day).slice(0, 10);
      byDay.set(key, (byDay.get(key) || 0) + Number(row.total || 0));
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-30)
      .map(([key, total]) => ({
        key,
        label: new Date(`${key}T12:00:00-05:00`).toLocaleDateString('es-PE', {
          day: '2-digit',
          month: 'short',
        }),
        total,
      }));
  }, [timeseries]);

  const maxChart = Math.max(...chart.map((c) => c.total), 1);

  /* Mapa de calor por día de la semana y hora. */
  const heat = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    for (const row of hours) {
      if (row.weekday >= 0 && row.weekday < 7 && row.hour >= 0 && row.hour < 24) {
        grid[row.weekday][row.hour] += Number(row.total || 0);
      }
    }
    return grid;
  }, [hours]);
  const maxHeat = Math.max(...heat.flat(), 1);

  const topInquiries = useMemo(
    () => [...products].sort((a, b) => b.total_inquiries - a.total_inquiries).slice(0, 5),
    [products]
  );
  const topViews = useMemo(
    () => [...products].sort((a, b) => b.views - a.views).slice(0, 5),
    [products]
  );

  /* Fase 52 — Listas del ranking inteligente, solo con datos reales. */
  const rankingLists = useMemo(() => {
    const byScore = [...ranking].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const withViews = ranking.filter((r) => r.views > 0);
    return {
      byScore: byScore.slice(0, 8),
      byOpenRate: [...withViews]
        .sort((a, b) => (b.open_rate ?? 0) - (a.open_rate ?? 0))
        .slice(0, 5),
      byAddRate: [...withViews]
        .sort((a, b) => (b.add_rate ?? 0) - (a.add_rate ?? 0))
        .slice(0, 5),
      lowImpressions: [...ranking]
        .sort((a, b) => a.views - b.views)
        .slice(0, 6),
      newest: [...ranking]
        .filter((r) => r.created_at)
        .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
        .slice(0, 5),
      exploration: [...ranking]
        .sort((a, b) => (b.exploration_priority ?? 0) - (a.exploration_priority ?? 0))
        .slice(0, 6),
    };
  }, [ranking]);

  const refreshRanking = async () => {
    setRefreshingRanking(true);
    const { error } = await supabase.rpc('refresh_product_ranking');
    if (!error) {
      const { data } = await supabase.rpc('analytics_ranking');
      setRanking((data || []) as RankingRow[]);
    }
    setRefreshingRanking(false);
  };

  /* Recomendaciones automáticas basadas SOLO en los datos del período. */
  const recommendations = useMemo(() => {
    const out: { title: string; detail: string; tone: 'good' | 'warn' | 'info' }[] = [];
    const withViews = products.filter((p) => p.views >= 3);

    const highViewsLowInquiries = withViews
      .filter((p) => p.views >= 5 && p.total_inquiries === 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, 3);
    for (const p of highViewsLowInquiries) {
      out.push({
        title: `${p.product_name}: muchas vistas, sin consultas`,
        detail: `${p.views} visualizaciones y ${p.modal_opens} aperturas de modal, pero 0 consultas en el período.`,
        tone: 'warn',
      });
    }

    const modalsNoInquiry = products
      .filter((p) => p.modal_opens >= 3 && p.total_inquiries === 0)
      .sort((a, b) => b.modal_opens - a.modal_opens)
      .slice(0, 3);
    for (const p of modalsNoInquiry) {
      out.push({
        title: `${p.product_name}: interés sin conversión`,
        detail: `Se abrió su modal ${p.modal_opens} veces y no generó ninguna consulta.`,
        tone: 'warn',
      });
    }

    const bestConversion = products
      .filter((p) => p.views >= 3 && p.total_inquiries > 0)
      .map((p) => ({ p, rate: p.total_inquiries / p.views }))
      .sort((a, b) => b.rate - a.rate)
      .slice(0, 3);
    for (const { p, rate } of bestConversion) {
      out.push({
        title: `${p.product_name}: mejor conversión`,
        detail: `${p.total_inquiries} consultas sobre ${p.views} vistas (${Math.round(rate * 100)}%).`,
        tone: 'good',
      });
    }

    const emptySearches = searches.filter((s) => s.empty > 0).slice(0, 3);
    for (const s of emptySearches) {
      out.push({
        title: `Búsqueda sin resultados: "${s.query}"`,
        detail: `${s.empty} búsqueda${s.empty === 1 ? '' : 's'} sin resultados en el período.`,
        tone: 'info',
      });
    }

    const topUni = new Map<string, number>();
    for (const p of products) {
      if (!p.university_name) continue;
      topUni.set(p.university_name, (topUni.get(p.university_name) || 0) + p.total_inquiries);
    }
    const uniSorted = [...topUni.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    for (const [name, total] of uniSorted) {
      if (total > 0) {
        out.push({
          title: `${name}: mayor demanda`,
          detail: `${total} consultas en el período.`,
          tone: 'info',
        });
      }
    }

    return out.slice(0, 8);
  }, [products, searches]);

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
        subtitle="Interacciones reales registradas en la tienda: visualizaciones, búsquedas, aperturas de características y consultas."
        actions={
          <button type="button" onClick={() => void load()} className="mm-btn mm-btn-secondary">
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

      {/* ── Filtros de período ─────────────────────────────────────────── */}
      <div className="mb-5 flex flex-wrap items-end gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              className={`min-h-9 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                period === p.key
                  ? 'bg-[#2460DB] text-white'
                  : 'border border-[#E5EAF5] bg-white text-[#465775] hover:bg-[#F0F4FC]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Desde</span>
              <input
                type="date"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                className="min-h-9 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[12px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Hasta</span>
              <input
                type="date"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                className="min-h-9 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[12px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
              />
            </label>
          </div>
        )}

        {lastUpdated && (
          <span className="ml-auto text-[11px] text-[#7B879B]">
            Última actualización: {lastUpdated.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>

      {unavailable ? (
        <AdminEmptyState
          icon="insights"
          title="Analíticas no disponibles todavía"
          description="Falta aplicar la migración 016_analytics_advanced.sql en Supabase. En cuanto se aplique, los datos reales aparecerán aquí."
        />
      ) : (
        <>
          {/* ── Indicadores generales ─────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
            <MetricCard
              icon="visibility"
              label="Visualizaciones"
              value={overview.views}
              prev={prevOverview.views}
              hint={`${overview.unique_products} productos únicos`}
            />
            <MetricCard
              icon="open_in_full"
              label="Modales abiertos"
              value={overview.modal_opens}
              prev={prevOverview.modal_opens}
              hint={`Tiempo medio: ${formatMs(overview.modal_avg_ms)}`}
              accent="blue"
            />
            <MetricCard
              icon="chat"
              label="Consultas"
              value={overview.inquiry_products}
              prev={prevOverview.inquiry_products}
              hint={`${overview.inquiries} individuales · ${overview.inquiry_list} en listas`}
              accent="green"
            />
            <MetricCard
              icon="checklist"
              label="Listas enviadas"
              value={overview.inquiry_lists}
              prev={prevOverview.inquiry_lists}
              hint={`${overview.add_to_list} añadidos a lista`}
              accent="amber"
            />
            <MetricCard
              icon="search"
              label="Búsquedas"
              value={overview.searches + overview.searches_empty}
              prev={prevOverview.searches + prevOverview.searches_empty}
              hint={`${overview.searches_empty} sin resultados`}
            />
            <MetricCard
              icon="group"
              label="Visitantes únicos"
              value={overview.visitors}
              prev={prevOverview.visitors}
              hint={`${overview.sessions} sesiones`}
              accent="blue"
            />
            <MetricCard
              icon="touch_app"
              label="Clics en tarjetas"
              value={overview.card_clicks}
              prev={prevOverview.card_clicks}
              hint={`${overview.filters} filtros aplicados`}
            />
            <MetricCard
              icon="trending_up"
              label="Productos consultados"
              value={overview.inquiry_products}
              prev={prevOverview.inquiry_products}
              hint={`${overview.inquiry_lists} listas en el período`}
              accent="green"
            />
          </div>

          {/* ── Evolución temporal ────────────────────────────────────── */}
          <section className="mm-panel mm-panel-pad">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[#10244D]">Evolución de interacciones</h2>
                <p className="mt-0.5 text-[11px] text-[#7B879B]">
                  Total de eventos por día en el período seleccionado
                </p>
              </div>
            </div>

            {chart.length === 0 ? (
              <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                Sin interacciones registradas en este período.
              </p>
            ) : (
              <>
                <div className="flex h-[160px] items-end gap-1 md:gap-1.5">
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
          </section>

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

          {/* ── Ranking inteligente (Fase 52) ─────────────────────────── */}
          {rankingAvailable && (
            <section className="mm-panel mm-panel-pad">
              <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#10244D]">Ranking inteligente</h2>
                  <p className="mt-0.5 text-[11px] text-[#7B879B]">
                    Puntuación = 35% apertura · 35% lista de consulta · 15% novedad · 15% tallas.
                    Tasas suavizadas y ventana de 30 días.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshRanking()}
                  disabled={refreshingRanking}
                  className="mm-btn mm-btn-secondary min-h-9 px-3 py-1.5 text-[12px]"
                >
                  <span
                    className="material-symbols-outlined text-[16px]"
                    style={{ fontVariationSettings: "'wght' 300" }}
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                  {refreshingRanking ? 'Recalculando…' : 'Recalcular ranking'}
                </button>
              </div>

              {ranking.length === 0 ? (
                <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                  Aún no hay datos suficientes para calcular el ranking.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                      Puntuación de popularidad
                    </h3>
                    <ul className="flex flex-col gap-1.5">
                      {rankingLists.byScore.map((r) => (
                        <li
                          key={r.product_id}
                          className="flex items-center gap-2.5 rounded-xl bg-[#F7F9FE] px-3 py-2"
                        >
                          <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#EAF0FF]">
                            {r.image_url ? (
                              <Image
                                src={r.image_url}
                                alt={r.product_name}
                                width={32}
                                height={32}
                                className="size-full object-cover"
                              />
                            ) : (
                              <span className="material-symbols-outlined text-[14px] text-[#AAB3C2]">
                                image
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-medium text-[#10244D]">
                              {r.product_name}
                            </p>
                            <p className="text-[10px] text-[#7B879B]">
                              {r.category || 'General'} · {r.views} vistas ·{' '}
                              {Math.round((r.open_rate ?? 0) * 100)}% apertura
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#EAF0FF] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#245ED6]">
                            {(r.score ?? 0).toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-col gap-4">
                    <div>
                      <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                        Mayor tasa de apertura
                      </h3>
                      <ul className="flex flex-col gap-1">
                        {rankingLists.byOpenRate.map((r) => (
                          <li key={r.product_id} className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="min-w-0 truncate text-[#465775]">{r.product_name}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-[#245ED6]">
                              {Math.round((r.open_rate ?? 0) * 100)}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                        Más añadidos a la lista de consulta
                      </h3>
                      <ul className="flex flex-col gap-1">
                        {rankingLists.byAddRate.map((r) => (
                          <li key={r.product_id} className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="min-w-0 truncate text-[#465775]">{r.product_name}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-[#16A36A]">
                              {r.add_to_list} · {Math.round((r.add_rate ?? 0) * 100)}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                        Productos nuevos
                      </h3>
                      <ul className="flex flex-col gap-1">
                        {rankingLists.newest.map((r) => (
                          <li key={r.product_id} className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="min-w-0 truncate text-[#465775]">{r.product_name}</span>
                            <span className="shrink-0 text-[11px] text-[#7B879B]">
                              {formatDate(r.created_at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                      Con pocas impresiones
                    </h3>
                    <ul className="flex flex-col gap-1">
                      {rankingLists.lowImpressions.map((r) => (
                        <li key={r.product_id} className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="min-w-0 truncate text-[#465775]">{r.product_name}</span>
                          <span className="shrink-0 rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#B07A1E]">
                            {r.views} vistas
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">
                      Oportunidades de exposición (exploración)
                    </h3>
                    <p className="mb-2 text-[11px] text-[#7B879B]">
                      Productos con pocos datos que el catálogo reserva en posiciones iniciales.
                    </p>
                    <ul className="flex flex-col gap-1">
                      {rankingLists.exploration.map((r) => (
                        <li key={r.product_id} className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="min-w-0 truncate text-[#465775]">{r.product_name}</span>
                          <span className="shrink-0 rounded-full bg-[#F0F4FC] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#465775]">
                            {(r.exploration_priority ?? 0).toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ── Ranking inteligente ───────────────────────────────────── */}
          <section className="mm-panel mm-panel-pad">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#10244D]">Ranking de productos</h2>
                <p className="mt-0.5 text-[11px] text-[#7B879B]">
                  {sorted.length} producto{sorted.length === 1 ? '' : 's'} en el período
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
                    className="min-h-10 w-[170px] rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] placeholder:text-[#8994A8] focus:border-[#2460DB] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Universidad / instituto</span>
                  <select
                    value={uniFilter}
                    onChange={(e) => setUniFilter(e.target.value)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  >
                    <option value="">Todas</option>
                    {universities.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Categoría</span>
                  <select
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  >
                    <option value="">Todas</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Ordenar</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
                  >
                    <option value="popularidad">Popularidad</option>
                    <option value="views">Más vistos</option>
                    <option value="modal_opens">Más aperturas</option>
                    <option value="total_inquiries">Más consultados</option>
                    <option value="searches">Más buscados</option>
                    <option value="unique_visitors">Más visitantes únicos</option>
                    <option value="conversion">Mayor conversión</option>
                    <option value="low_conversion">Menor conversión</option>
                    <option value="low_activity">Menor actividad</option>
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
                <table className="w-full min-w-[900px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5EAF5] text-[11px] uppercase tracking-wide text-[#7B879B]">
                      <th className="py-2 pr-3 font-semibold">Producto</th>
                      <th className="py-2 px-3 text-right font-semibold">Vistas</th>
                      <th className="py-2 px-3 text-right font-semibold">Únicos</th>
                      <th className="py-2 px-3 text-right font-semibold">Modales</th>
                      <th className="py-2 px-3 text-right font-semibold">Tasa apertura</th>
                      <th className="py-2 px-3 text-right font-semibold">Consultas</th>
                      <th className="py-2 px-3 text-right font-semibold">Conversión</th>
                      <th className="py-2 pl-3 text-right font-semibold">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((row) => {
                      const openRate = row.views > 0 ? row.modal_opens / row.views : 0;
                      const convRate = row.views > 0 ? row.total_inquiries / row.views : 0;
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
                                <p className="truncate text-[11px] text-[#7B879B]">
                                  {[row.university_name, row.category].filter(Boolean).join(' · ') || 'General'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">{row.views}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">{row.unique_visitors}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">{row.modal_opens}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#7B879B]">
                            {row.views > 0 ? `${Math.round(openRate * 100)}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#10244D]">
                            {row.total_inquiries}
                            {row.inquiry_list > 0 && (
                              <span className="ml-1 text-[11px] text-[#7B879B]">({row.inquiry_list} en lista)</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#7B879B]">
                            {row.views > 0 ? `${Math.round(convRate * 100)}%` : '—'}
                          </td>
                          <td className="py-2.5 pl-3 text-right text-[11px] text-[#7B879B]">
                            {formatDate(row.last_event_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ── Búsquedas ─────────────────────────────────────────────── */}
          <section className="mm-panel mm-panel-pad">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#10244D]">Búsquedas del catálogo</h2>
                <p className="mt-0.5 text-[11px] text-[#7B879B]">
                  Qué escriben los visitantes en el buscador
                </p>
              </div>
              <span className="material-symbols-outlined text-[18px] text-[#AAB3C2]">search</span>
            </div>

            {searches.length === 0 ? (
              <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                Sin búsquedas registradas en este período.
              </p>
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <table className="w-full min-w-[520px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5EAF5] text-[11px] uppercase tracking-wide text-[#7B879B]">
                      <th className="py-2 pr-3 font-semibold">Búsqueda</th>
                      <th className="py-2 px-3 text-right font-semibold">Veces</th>
                      <th className="py-2 px-3 text-right font-semibold">Sin resultados</th>
                      <th className="py-2 pl-3 text-right font-semibold">Última</th>
                    </tr>
                  </thead>
                  <tbody>
                    {searches.slice(0, 20).map((s) => (
                      <tr key={s.query} className="border-b border-[#F0F4FC] text-[13px]">
                        <td className="py-2 pr-3 font-medium text-[#10244D]">{s.query}</td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#10244D]">{s.total}</td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#7B879B]">
                          {s.empty > 0 ? s.empty : '—'}
                        </td>
                        <td className="py-2 pl-3 text-right text-[11px] text-[#7B879B]">
                          {formatDate(s.last_searched)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* ── Mapa de calor: día / hora ─────────────────────────────── */}
          <section className="mm-panel mm-panel-pad">
            <div className="mb-4">
              <h2 className="text-[15px] font-semibold text-[#10244D]">Actividad por día y hora</h2>
              <p className="mt-0.5 text-[11px] text-[#7B879B]">
                Cuándo hay más interacciones (hora de Lima)
              </p>
            </div>

            {hours.length === 0 ? (
              <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                Sin datos de horarios en este período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <div className="mb-1 flex gap-[3px] pl-8">
                    {Array.from({ length: 24 }).map((_, h) => (
                      <span key={h} className="flex-1 text-center text-[8px] text-[#AAB3C2]">
                        {h % 3 === 0 ? h : ''}
                      </span>
                    ))}
                  </div>
                  {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((day, d) => (
                    <div key={day} className="mb-[3px] flex items-center gap-[3px]">
                      <span className="w-8 shrink-0 text-[10px] font-medium text-[#7B879B]">{day}</span>
                      {heat[d].map((value, h) => {
                        const intensity = value / maxHeat;
                        return (
                          <div
                            key={h}
                            title={`${day} ${h}:00 · ${value}`}
                            className="h-4 flex-1 rounded-[3px]"
                            style={{
                              backgroundColor:
                                value === 0
                                  ? '#F1F4FB'
                                  : `rgba(36, 96, 219, ${0.15 + intensity * 0.85})`,
                            }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* ── Recomendaciones ───────────────────────────────────────── */}
          {recommendations.length > 0 && (
            <section className="mm-panel mm-panel-pad">
              <div className="mb-4">
                <h2 className="text-[15px] font-semibold text-[#10244D]">Oportunidades comerciales</h2>
                <p className="mt-0.5 text-[11px] text-[#7B879B]">
                  Generadas a partir de los datos del período seleccionado
                </p>
              </div>
              <ul className="flex flex-col gap-2">
                {recommendations.map((r, i) => (
                  <li
                    key={i}
                    className={`rounded-xl border px-3.5 py-2.5 ${
                      r.tone === 'good'
                        ? 'border-[#C8EBD9] bg-[#F3FBF7]'
                        : r.tone === 'warn'
                          ? 'border-[#F5E3B8] bg-[#FFFBF0]'
                          : 'border-[#DCE6FA] bg-[#F5F8FE]'
                    }`}
                  >
                    <p className="text-[13px] font-semibold text-[#10244D]">{r.title}</p>
                    <p className="mt-0.5 text-[12px] text-[#465775]">{r.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Ficha del producto seleccionado ───────────────────────── */}
          {selected && (
            <section className="mm-panel mm-panel-pad">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold text-[#10244D]">
                    {selected.product_name}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#7B879B]">
                    {[selected.university_name, selected.category].filter(Boolean).join(' · ') || 'General'}
                    {' · '}Última actividad: {formatDate(selected.last_event_at)}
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
                <DetailStat label="Visitantes únicos" value={selected.unique_visitors} />
                <DetailStat label="Modales abiertos" value={selected.modal_opens} />
                <DetailStat label="Consultas individuales" value={selected.inquiries} />
                <DetailStat label="Consultas en listas" value={selected.inquiry_list} />
                <DetailStat label="Añadido a lista" value={selected.add_to_list} />
                <DetailStat label="Clics en tarjeta" value={selected.card_clicks} />
                <DetailStat
                  label="Tasa de apertura"
                  value={selected.views > 0 ? `${Math.round((selected.modal_opens / selected.views) * 100)}%` : '—'}
                />
                <DetailStat
                  label="Conversión a consulta"
                  value={selected.views > 0 ? `${Math.round((selected.total_inquiries / selected.views) * 100)}%` : '—'}
                />
                <DetailStat label="Tiempo medio modal" value={formatMs(selected.modal_avg_ms)} />
              </div>

              {/* Embudo de conversión del producto */}
              <div className="mt-5">
                <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">Embudo de conversión</h3>
                <div className="flex flex-col gap-2">
                  {[
                    { label: 'Visualizado', value: selected.views },
                    { label: 'Modal abierto', value: selected.modal_opens },
                    { label: 'Añadido a lista', value: selected.add_to_list },
                    { label: 'Consulta enviada', value: selected.total_inquiries },
                  ].map((step, i, arr) => {
                    const base = arr[0].value || 1;
                    const width = Math.max(4, Math.round((step.value / base) * 100));
                    const conv = i > 0 && arr[i - 1].value > 0
                      ? Math.round((step.value / arr[i - 1].value) * 100)
                      : null;
                    return (
                      <div key={step.label} className="flex items-center gap-3">
                        <span className="w-[130px] shrink-0 text-[12px] text-[#465775]">{step.label}</span>
                        <div className="h-6 min-w-0 flex-1 overflow-hidden rounded-md bg-[#F1F4FB]">
                          <div
                            className="flex h-full items-center rounded-md bg-[#2460DB] px-2 text-[11px] font-semibold text-white"
                            style={{ width: `${width}%` }}
                          >
                            {step.value > 0 ? step.value : ''}
                          </div>
                        </div>
                        <span className="w-[64px] shrink-0 text-right text-[11px] tabular-nums text-[#7B879B]">
                          {conv !== null ? `${conv}%` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Historial de eventos */}
              <div className="mt-5">
                <h3 className="mb-2 text-[13px] font-semibold text-[#10244D]">Historial de interacciones</h3>
                {loadingEvents ? (
                  <div className="h-[120px] rounded-xl skeleton-shimmer" />
                ) : events.length === 0 ? (
                  <p className="rounded-xl bg-[#F7F9FE] px-4 py-6 text-center text-[12px] text-[#7B879B]">
                    Sin eventos registrados para este producto.
                  </p>
                ) : (
                  <ul className="flex max-h-[260px] flex-col gap-1 overflow-y-auto pr-1">
                    {events.map((e) => (
                      <li
                        key={e.id}
                        className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-[12px] odd:bg-[#F9FBFF]"
                      >
                        <span className="min-w-0 truncate text-[#10244D]">
                          {EVENT_LABEL[e.event_type] || e.event_type}
                          {e.metadata?.query ? ` · “${String(e.metadata.query)}”` : ''}
                          {e.duration_ms ? ` · ${formatMs(e.duration_ms)}` : ''}
                        </span>
                        <span className="shrink-0 text-[11px] text-[#7B879B]">
                          {formatDateTime(e.created_at)}
                        </span>
                      </li>
                    ))}
                  </ul>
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
  prev,
  hint,
  accent,
}: {
  icon: string;
  label: string;
  value: number;
  prev?: number;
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

  const change = prev !== undefined ? pctChange(value, prev) : null;

  return (
    <div className="rounded-2xl border border-[#E5EAF5] bg-white p-3.5 md:p-5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className={`flex size-8 items-center justify-center rounded-lg ${accentBg}`}>
          <span className="material-symbols-outlined text-[17px]" style={{ fontVariationSettings: "'wght' 300" }}>
            {icon}
          </span>
        </span>
        {change !== null && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
              change > 0
                ? 'bg-[#EAF7F1] text-[#16A36A]'
                : change < 0
                  ? 'bg-[#FDF2F3] text-[#DC4B55]'
                  : 'bg-[#F0F4FC] text-[#7B879B]'
            }`}
          >
            {change > 0 ? '+' : ''}{change}%
          </span>
        )}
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
