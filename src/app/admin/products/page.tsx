'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { revalidateCatalog } from '@/app/admin/actions';
import AdminDialog from '@/components/admin/AdminDialog';
import { logActivity } from '@/utils/activityLog';
import { AdminPageHeader } from '@/components/admin/ui';
import { buildSearchIndex, searchProducts } from '@/utils/search/engine';
import { normalizeText } from '@/utils/search/normalize';
import type { Product } from '@/types/product';

/**
 * Fase 33 — Administración de productos.
 *
 * Cambios principales:
 *  - SE ELIMINÓ EL ARRASTRE. Ya no hay `ReorderGroup`, ni iconos de arrastre, ni
 *    textos que inviten a arrastrar. El orden se decide en «Destacados».
 *  - En móvil: TARJETAS con foto grande, nombre, categoría, estado y acciones
 *    agrupadas y fáciles de pulsar (antes era una tabla comprimida).
 *  - En escritorio: tabla clara y cómoda.
 *  - Buscador y filtro por estado, porque con muchos productos era imposible
 *    encontrar nada.
 */

interface ProductRow {
  id: string;
  name: string;
  internal_code: string | null;
  category: string | null;
  status: string | null;
  image_url: string | null;
  tags: string[] | null;
  sizes: string[] | null;
  color_name: string | null;
  description: string | null;
  material: string | null;
  materials: string[] | null;
  audience: string | null;
  university_id: string | null;
  career_ids: string[] | null;
  color_variants: { hex: string; name: string; image?: string }[] | null;
  is_featured: boolean | null;
  order_index: number | null;
  created_at?: string | null;
}

const STATUS_META: Record<string, { bg: string; text: string; dot: string }> = {
  Disponible: { bg: 'bg-[#EAF7F1]', text: 'text-[#16A36A]', dot: 'bg-[#16A36A]' },
  Oculto: { bg: 'bg-[#F0F4FC]', text: 'text-[#7B879B]', dot: 'bg-[#AAB3C2]' },
  Agotado: { bg: 'bg-[#FDF2F3]', text: 'text-[#DC4B55]', dot: 'bg-[#DC4B55]' },
  Próximamente: { bg: 'bg-[#FFF8E6]', text: 'text-[#B07A1E]', dot: 'bg-[#D99A26]' },
};

/** Estados posibles del producto (el filtro cubre los cuatro). */
const STATUS_FILTERS = ['Todos', 'Disponible', 'Agotado', 'Próximamente', 'Oculto'] as const;

/** Ordenamientos disponibles en el panel. */
type SortKey = 'recientes' | 'nombre-az' | 'nombre-za' | 'estado' | 'categoria';
const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'recientes', label: 'Más recientes' },
  { key: 'nombre-az', label: 'Nombre (A–Z)' },
  { key: 'nombre-za', label: 'Nombre (Z–A)' },
  { key: 'estado', label: 'Estado' },
  { key: 'categoria', label: 'Categoría' },
];

export default function AdminProductsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [universityFilter, setUniversityFilter] = useState<string>('Todas');
  const [sortBy, setSortBy] = useState<SortKey>('recientes');
  const [universities, setUniversities] = useState<{ id: string; short_name: string | null; name: string }[]>([]);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<ProductRow | null>(null);
  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);

  const queryProducts = async () => {
    return supabase
      .from('products')
      .select(
        'id, name, internal_code, category, status, image_url, tags, sizes, color_name, description, material, materials, audience, university_id, career_ids, color_variants, is_featured, order_index, created_at'
      )
      .order('created_at', { ascending: false });
  };

  /* Universidades para el filtro y para mostrar el nombre corto (UTP, USS…)
     junto a cada producto. */
  const loadUniversities = async () => {
    const { data } = await supabase
      .from('universities')
      .select('id, short_name, name')
      .order('order_index', { ascending: true });
    if (data) setUniversities(data as { id: string; short_name: string | null; name: string }[]);
  };

  const fetchProducts = async () => {
    setLoading(true);
    const { data, error } = await queryProducts();
    if (error) {
      console.error('Error cargando productos:', error);
      setLoadError(true);
    } else if (data) {
      setProducts(data as ProductRow[]);
      setLoadError(false);
    }
    setLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await queryProducts();
      if (cancelled) return;
      if (error) {
        console.error('Error cargando productos:', error);
        setLoadError(true);
      } else if (data) {
        setProducts(data as ProductRow[]);
        setLoadError(false);
      }
      setLoading(false);
    })();
    void loadUniversities();
    return () => {
      cancelled = true;
    };
  }, []);

  /* Índice de búsqueda sobre TODOS los productos del panel (incluidos los
     ocultos, que aquí sí se administran). Se construye una vez y se rehace
     solo si cambia la lista. */
  const searchIndex = useMemo(
    () => buildSearchIndex(products as unknown as Product[]),
    [products]
  );

  /* Filtro aplicado: búsqueda inteligente (nombre, código, categoría,
     descripción, etiquetas, color, tallas, material…) + estado. Tolera
     errores de tipeo, tildes y sinónimos, igual que el buscador del catálogo. */
  const visible = useMemo(() => {
    const q = search.trim();

    /* 1. Filtros: estado, categoría y universidad. */
    const byFilters = products.filter((p) => {
      if (statusFilter !== 'Todos' && (p.status || 'Disponible') !== statusFilter) return false;
      if (categoryFilter !== 'Todas' && (p.category || '') !== categoryFilter) return false;
      if (universityFilter !== 'Todas') {
        if (universityFilter === 'Sin universidad') {
          if (p.university_id) return false;
        } else if (p.university_id !== universityFilter) {
          return false;
        }
      }
      return true;
    });

    /* 2. Búsqueda inteligente sobre los productos que pasaron los filtros. */
    let list = byFilters;
    if (q) {
      const allowed = new Set(byFilters.map((p) => p.id));
      list = searchProducts(searchIndex, q)
        .hits.filter((hit) => allowed.has(hit.product.id))
        .map((hit) => products.find((p) => p.id === hit.product.id))
        .filter((p): p is ProductRow => Boolean(p));
    }

    /* 3. Orden. En búsqueda se respeta la relevancia salvo que el usuario
       elija un orden explícito distinto de «Más recientes». */
    if (q && sortBy === 'recientes') return list;

    const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    const sorted = [...list];
    switch (sortBy) {
      case 'nombre-az':
        sorted.sort((a, b) => collator.compare(a.name, b.name));
        break;
      case 'nombre-za':
        sorted.sort((a, b) => collator.compare(b.name, a.name));
        break;
      case 'estado':
        sorted.sort((a, b) => (a.status || 'Disponible').localeCompare(b.status || 'Disponible'));
        break;
      case 'categoria':
        sorted.sort((a, b) => collator.compare(a.category || '', b.category || ''));
        break;
      default:
        sorted.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
    }
    return sorted;
  }, [products, search, statusFilter, categoryFilter, universityFilter, sortBy, searchIndex]);

  /* Categorías presentes en los productos, para el filtro. */
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) if (p.category) set.add(p.category);
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [products]);

  /* Nombre corto de la universidad por id (UTP, USS…). */
  const universityName = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of universities) map.set(u.id, u.short_name || u.name);
    return map;
  }, [universities]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'Todos' ||
    categoryFilter !== 'Todas' ||
    universityFilter !== 'Todas';

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('Todos');
    setCategoryFilter('Todas');
    setUniversityFilter('Todas');
  };

  /* Aviso de corrección: solo cuando la palabra no es exacta pero se parece
     mucho a un concepto conocido ("enfeermeria" → "enfermería"). */
  const searchCorrection = useMemo(() => {
    if (!search.trim()) return null;
    const corrected = searchProducts(searchIndex, search).corrected;
    if (!corrected) return null;
    return normalizeText(corrected) === normalizeText(search) ? null : corrected;
  }, [searchIndex, search]);

  const counts = useMemo(() => {
    const activos = products.filter((p) => (p.status || 'Disponible') === 'Disponible').length;
    return { total: products.length, activos, inactivos: products.length - activos };
  }, [products]);

  const toggleStatus = async (p: ProductRow) => {
    const current = p.status || 'Disponible';
    const next = current === 'Disponible' ? 'Oculto' : 'Disponible';

    // Optimista + reversión si falla.
    const previous = products;
    setProducts(products.map((x) => (x.id === p.id ? { ...x, status: next } : x)));

    const { error } = await supabase.from('products').update({ status: next }).eq('id', p.id);

    if (error) {
      console.error('Error al cambiar el estado:', error);
      setProducts(previous);
      setDialog({
        variant: 'error',
        title: 'No se pudo cambiar el estado',
        body: 'Revisa tu conexión e inténtalo de nuevo.',
      });
      return;
    }

    logActivity({
      action: 'status',
      entity: 'product',
      entityName: p.name,
      detail: next,
    });

    await revalidateCatalog();
  };

  const executeDelete = async () => {
    if (!productToDelete) return;

    const target = productToDelete;
    const previous = products;
    setProducts(products.filter((p) => p.id !== target.id));
    setDeleteModalOpen(false);
    setProductToDelete(null);

    const { error } = await supabase.from('products').delete().eq('id', target.id);

    if (error) {
      console.error('Error al eliminar el producto:', error);
      setProducts(previous);
      setDialog({
        variant: 'error',
        title: 'No se pudo eliminar',
        body: 'El producto sigue en el catálogo. Revisa tu conexión e inténtalo de nuevo.',
      });
      return;
    }

    logActivity({ action: 'delete', entity: 'product', entityName: target.name });
    await revalidateCatalog();

    setDialog({
      variant: 'success',
      title: 'Producto eliminado',
      body: `«${target.name}» ya no aparece en el catálogo.`,
    });
  };

  return (
    <main className="mm-admin-main">
      {/* Cabecera — mismo sistema de diseño que el resto del panel */}
      <AdminPageHeader
        title="Productos"
        subtitle={`${counts.total} en total · ${counts.activos} activos${counts.inactivos > 0 ? ` · ${counts.inactivos} ocultos` : ''}`}
        actions={
          <Link
            href="/admin/products/new"
            className="mm-btn mm-btn-primary"
          >
            <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }}>
              add
            </span>
            Nuevo producto
          </Link>
        }
      />

      {/* Buscador y filtros */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <span
            className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#AAB3C2]"
            aria-hidden="true"
          >
            search
          </span>
          <label htmlFor="admin-products-search" className="sr-only">
            Buscar productos
          </label>
          <input
            id="admin-products-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearch('');
            }}
            placeholder="Buscar por nombre, descripción, código, categoría, color…"
            autoComplete="off"
            className="mm-input mm-input--icon mm-input--clear [&::-webkit-search-cancel-button]:appearance-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-[#7B879B] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {STATUS_FILTERS.map((s) => {
            const active = statusFilter === s;
            return (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                aria-pressed={active}
                className={`shrink-0 rounded-full px-3.5 py-2 text-[12px] font-semibold transition-colors ${
                  active ? 'bg-[#2460DB] text-white' : 'bg-white text-[#465775] hover:bg-[#F0F4FC]'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtros avanzados: categoría, universidad y orden */}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Categoría</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
          >
            <option value="Todas">Todas</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Universidad / instituto</span>
          <select
            value={universityFilter}
            onChange={(e) => setUniversityFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
          >
            <option value="Todas">Todas</option>
            {universities.map((u) => (
              <option key={u.id} value={u.id}>{u.short_name || u.name}</option>
            ))}
            <option value="Sin universidad">Sin universidad ni instituto</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7B879B]">Ordenar</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="min-h-10 rounded-xl border border-[#E5EAF5] bg-white px-3 text-[13px] text-[#10244D] focus:border-[#2460DB] focus:outline-none"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.key} value={o.key}>{o.label}</option>
            ))}
          </select>
        </label>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="mm-btn mm-btn-secondary min-h-10 py-2 text-[12px]"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Resultado de la búsqueda */}
      {search.trim() && !loading && !loadError && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#7B879B]">
          <span role="status" aria-live="polite">
            {visible.length === 0
              ? `Sin resultados para "${search.trim()}"`
              : `${visible.length} resultado${visible.length !== 1 ? 's' : ''} para "${search.trim()}"`}
          </span>
          {searchCorrection && (
            <span>
              ¿Quisiste decir{' '}
              <button
                type="button"
                onClick={() => setSearch(searchCorrection)}
                className="font-semibold text-[#2460DB] underline underline-offset-2 hover:text-[#1D4ED8]"
              >
                {searchCorrection}
              </button>
              ?
            </span>
          )}
        </div>
      )}

      {/* Estado de carga */}
      {loading ? (
        <div aria-hidden="true" className="flex flex-col gap-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl bg-white p-3">
              <div className="size-14 shrink-0 rounded-xl skeleton-shimmer" />
              <div className="flex-1">
                <div className="mb-2 h-3.5 w-2/3 rounded skeleton-shimmer" />
                <div className="h-2.5 w-1/3 rounded skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center rounded-2xl border border-[#E5EAF5] bg-white py-14 text-center">
          <span className="material-symbols-outlined mb-2 text-[32px] text-[#DCE3F0]">wifi_off</span>
          <p className="mb-3 text-sm font-medium text-[#465775]">No pudimos cargar los productos.</p>
          <button
            onClick={() => { setLoadError(false); fetchProducts(); }}
            className="mm-btn mm-btn-primary"
          >
            Reintentar
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-[#E5EAF5] bg-white py-14 text-center">
          <span className="material-symbols-outlined mb-2 text-[32px] text-[#DCE3F0]">inventory_2</span>
          <p className="mb-1 text-sm font-medium text-[#465775]">
            {products.length === 0 ? 'Aún no hay productos' : 'Ningún producto coincide'}
          </p>
          <p className="mb-4 max-w-[260px] text-[12px] leading-relaxed text-[#AAB3C2]">
            {products.length === 0
              ? 'Crea el primero para que aparezca en el catálogo.'
              : search.trim()
                ? 'Prueba con otra palabra o revisa la ortografía.'
                : 'Prueba con otra búsqueda o cambia el filtro de estado.'}
          </p>
          {products.length > 0 && (search.trim() || statusFilter !== 'Todos') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('Todos');
              }}
              className="mm-btn mm-btn-secondary"
            >
              Limpiar filtros
            </button>
          )}
          {products.length === 0 && (
            <Link
              href="/admin/products/new"
              className="mm-btn mm-btn-primary"
            >
              Crear producto
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* ── MÓVIL: tarjetas ─────────────────────────────────────────── */}
          <div className="flex flex-col gap-2.5 md:hidden">
            {visible.map((p) => {
              const meta = STATUS_META[p.status || 'Disponible'] || STATUS_META.Disponible;
              const activo = (p.status || 'Disponible') === 'Disponible';

              return (
                <article
                  key={p.id}
                  className="mm-panel overflow-hidden"
                >
                  <div className="flex gap-3 p-3">
                    {/* Foto */}
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-[#F0F4FC]"
                    >
                      {p.image_url ? (
                        <Image
                          src={p.image_url}
                          alt={p.name}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : (
                        <span className="flex size-full items-center justify-center">
                          <span className="material-symbols-outlined text-[20px] text-[#C3CCDC]">image</span>
                        </span>
                      )}
                    </Link>

                    {/* Datos */}
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/products/${p.id}`} className="block">
                        <h3 className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#10244D]">
                          {p.name}
                        </h3>
                      </Link>

                      <p className="mt-0.5 truncate text-[11px] text-[#7B879B]">
                        {[
                          p.category || 'Sin categoría',
                          p.audience || null,
                          p.university_id ? universityName.get(p.university_id) ?? null : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.text}`}
                        >
                          <span className={`size-1.5 rounded-full ${meta.dot}`} />
                          {p.status || 'Disponible'}
                        </span>
                        {p.sizes && p.sizes.length > 0 && (
                          <span className="rounded-full bg-[#F0F4FC] px-2 py-0.5 text-[10px] font-medium text-[#7B879B]">
                            {p.sizes.length} tallas
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Acciones: botones grandes, uno por fila si hace falta */}
                  <div className="flex items-stretch gap-1.5 border-t border-[#E5EAF5] bg-[#F5F7FC] p-2">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="mm-btn mm-btn-secondary flex-1 min-h-10 py-2.5 text-[12px]"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                      Editar
                    </Link>

                    <Link
                      href={`/product?id=${p.id}`}
                      target="_blank"
                      aria-label={`Ver ${p.name} en la tienda`}
                      className="mm-icon-btn"
                    >
                      <span className="material-symbols-outlined text-[16px]">visibility</span>
                    </Link>

                    <button
                      onClick={() => toggleStatus(p)}
                      aria-label={activo ? `Ocultar ${p.name}` : `Publicar ${p.name}`}
                      aria-pressed={!activo}
                      className={`mm-icon-btn ${
                        activo
                          ? 'text-[#B07A1E]'
                          : 'text-[#16A36A]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {activo ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>

                    <button
                      onClick={() => { setProductToDelete(p); setDeleteModalOpen(true); }}
                      aria-label={`Eliminar ${p.name}`}
                      className="mm-icon-btn mm-icon-btn--danger"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* ── ESCRITORIO: tabla ───────────────────────────────────────── */}
          <div className="mm-table hidden md:block">
            {/* Cabecera */}
            <div className="mm-table-head grid grid-cols-[3fr_1.4fr_1fr_1fr_auto] items-center gap-4 px-5 py-3">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#AAB3C2]">Producto</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#AAB3C2]">Categoría</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#AAB3C2]">Estado</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#AAB3C2]">Tallas</span>
              <span className="w-[150px] text-right text-[10px] font-bold uppercase tracking-widest text-[#AAB3C2]">
                Acciones
              </span>
            </div>

            {visible.map((p) => {
              const meta = STATUS_META[p.status || 'Disponible'] || STATUS_META.Disponible;
              const activo = (p.status || 'Disponible') === 'Disponible';

              return (
                <div
                  key={p.id}
                  className="mm-table-row grid grid-cols-[3fr_1.4fr_1fr_1fr_auto] items-center gap-4 px-5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-[#F0F4FC]">
                      {p.image_url ? (
                        <Image src={p.image_url} alt={p.name} fill sizes="44px" className="object-cover" />
                      ) : (
                        <span className="flex size-full items-center justify-center">
                          <span className="material-symbols-outlined text-[16px] text-[#C3CCDC]">image</span>
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#10244D]">{p.name}</p>
                      <p className="truncate text-[11px] text-[#AAB3C2]">
                        {[
                          p.audience || null,
                          p.university_id ? universityName.get(p.university_id) ?? null : null,
                          p.internal_code || null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Sin código'}
                      </p>
                    </div>
                  </div>

                  <span className="truncate text-[12px] text-[#465775]">{p.category || '—'}</span>

                  <span
                    className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.text}`}
                  >
                    <span className={`size-1.5 rounded-full ${meta.dot}`} />
                    {p.status || 'Disponible'}
                  </span>

                  <span className="text-[12px] text-[#465775]">
                    {p.sizes?.length ? p.sizes.join(' · ') : '—'}
                  </span>

                  <div className="flex w-[150px] items-center justify-end gap-1">
                    <Link
                      href={`/product?id=${p.id}`}
                      target="_blank"
                      aria-label={`Ver ${p.name} en la tienda`}
                      title="Ver en la tienda"
                      className="mm-icon-btn"
                    >
                      <span className="material-symbols-outlined text-[17px]">visibility</span>
                    </Link>
                    <button
                      onClick={() => toggleStatus(p)}
                      aria-label={activo ? `Ocultar ${p.name}` : `Publicar ${p.name}`}
                      title={activo ? 'Ocultar' : 'Publicar'}
                      className="mm-icon-btn"
                    >
                      <span className="material-symbols-outlined text-[17px]">
                        {activo ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                    <Link
                      href={`/admin/products/${p.id}`}
                      aria-label={`Editar ${p.name}`}
                      title="Editar"
                      className="mm-icon-btn"
                    >
                      <span className="material-symbols-outlined text-[17px]">edit</span>
                    </Link>
                    <button
                      onClick={() => { setProductToDelete(p); setDeleteModalOpen(true); }}
                      aria-label={`Eliminar ${p.name}`}
                      title="Eliminar"
                      className="mm-icon-btn mm-icon-btn--danger"
                    >
                      <span className="material-symbols-outlined text-[17px]">delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Confirmación de borrado */}
      <AdminDialog
        open={deleteModalOpen && !!productToDelete}
        variant="confirm"
        title="Confirmar eliminación"
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={executeDelete}
        onCancel={() => { setDeleteModalOpen(false); setProductToDelete(null); }}
      >
        ¿Seguro que quieres eliminar <strong>{productToDelete?.name}</strong>? Esta acción no se
        puede deshacer.
      </AdminDialog>

      {/* Resultado */}
      <AdminDialog
        open={!!dialog}
        variant={dialog?.variant ?? 'success'}
        title={dialog?.title ?? ''}
        confirmLabel="Entendido"
        onConfirm={() => setDialog(null)}
        onCancel={() => setDialog(null)}
      >
        {dialog?.body}
      </AdminDialog>
    </main>
  );
}
