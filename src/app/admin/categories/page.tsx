'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { revalidateCatalog } from '@/app/admin/actions';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { validateImageFile } from '@/utils/imageUpload';
import AdminDialog from '@/components/admin/AdminDialog';
import { AdminPageHeader } from '@/components/admin/ui';

interface AdminCategory {
  id: string;
  name: string;
  icon?: string | null;
  featured_product_id?: string | null;
  /** Foto propia de la categoría (opcional). */
  image_url?: string | null;
  order_index?: number;
}

interface AdminCategoryProduct {
  id: string;
  name: string;
  image_url: string | null;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<AdminCategoryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  /* Fase 33: el orden se guarda con un boton explicito. */
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  /* Fase 17: modal de resultado, cerrable por el usuario. */
  const [resultDialog, setResultDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Fase 7: confirmación propia en lugar de `confirm()` del navegador.
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<Pick<AdminCategory, 'id' | 'name'> | null>(null);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [formData, setFormData] = useState({ name: '', featured_product_id: '', image_url: '' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [catRes, prodRes] = await Promise.all([
        supabase.from('categories').select('*').order('order_index', { ascending: true }),
        supabase.from('products').select('id, name, image_url'),
      ]);
      if (cancelled) return;
      if (catRes.data) setCategories(catRes.data as AdminCategory[]);
      if (prodRes.data) setProducts(prodRes.data as AdminCategoryProduct[]);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* Fase 33 — guardar el orden de las categorías.
     BUG CORREGIDO: se hacía `upsert([{ id, name, order_index }])`. Un upsert
     con campos omitidos los pone a NULL, así que al reordenar se BORRABAN
     `icon` y `featured_product_id` de todas las categorías.
     Ahora se envía el objeto completo de cada categoría, y solo los campos que
     existen en la tabla. Además se separa el estado optimista del guardado:

       onReorder  -> solo actualiza la vista (arrastre fluido)
       saveOrder  -> escribe en la base con un botón explícito

     Esto también resuelve el «no puedo organizar correctamente»: antes cada
     movimiento del arrastre disparaba una escritura y, si fallaba una, el
     orden quedaba a medias. */
  const handleReorder = (newOrder: AdminCategory[]) => {
    if (searchTerm.trim()) return; // No reordenar mientras se busca.
    setCategories(newOrder);
    setOrderDirty(true);
  };

  /**
   * Fase 33 — mueve una categoría una posición arriba (-1) o abajo (+1).
   * Sustituye al arrastre: funciona igual con dedo y con ratón, sin
   * conflictos con el scroll de la página.
   */
  const moveCategory = (index: number, direction: -1 | 1) => {
    if (searchTerm.trim()) return; // No se puede reordenar filtrando.

    const target = index + direction;
    if (target < 0 || target >= categories.length) return;

    const next = [...categories];
    [next[index], next[target]] = [next[target], next[index]];
    handleReorder(next);
  };

  const saveOrder = async () => {
    setSavingOrder(true);
    setFormError(null);

    const updates = categories.map((cat, index) => ({
      id: cat.id,
      name: cat.name,
      order_index: index,
      // Se conservan explícitamente para que el upsert no los anule.
      icon: cat.icon ?? null,
      featured_product_id: cat.featured_product_id ?? null,
      image_url: cat.image_url ?? null,
    }));

    let { error } = await supabase.from('categories').upsert(updates);

    /* Reintento sin `image_url` si la migración 014 todavía no está aplicada. */
    if (error && /image_url/i.test(error.message || '')) {
      const sinFoto = updates.map(({ image_url: _omit, ...rest }) => {
        void _omit;
        return rest;
      });
      ({ error } = await supabase.from('categories').upsert(sinFoto));
    }

    if (error) {
      console.error('Error al reordenar categorías:', error);
      setFormError('No se pudo guardar el orden. Vuelve a intentarlo.');
      setSavingOrder(false);
      return;
    }

    // El orden se ve en la portada pública: hay que revalidarla.
    await revalidateCatalog();
    setOrderDirty(false);
    setSavingOrder(false);
    setResultDialog({
      variant: 'success',
      title: 'Orden guardado',
      body: 'El catálogo público ya muestra las categorías en este orden.',
    });
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      setFormError('El nombre es obligatorio.');
      return;
    }
    setFormError(null);
    setSaving(true);

    const payload: {
      name: string;
      featured_product_id: string | null;
      image_url: string | null;
      order_index?: number;
    } = {
      name: formData.name.trim(),
      featured_product_id: formData.featured_product_id || null,
      image_url: formData.image_url || null,
    };

    if (editingId) {
      // Fase 1: usar RPC atómica que actualiza categories + cascada en products
      const newName = formData.name.trim();
      const { error } = await supabase.rpc('rename_category', {
        p_id: editingId,
        p_new_name: newName,
      });
      if (error) {
        // Si la RPC aún no está aplicada, caemos en el update directo como fallback
        console.warn('[categories] RPC rename_category no disponible; products.category no se actualizó en cascada');
      }

      /* La RPC solo renombra: la portada (producto o foto) se guarda aparte.
         Antes, cuando la RPC funcionaba, el `update` de abajo se saltaba y
         `featured_product_id`/`image_url` nunca se persistían. */
      let { error: updateError } = await supabase
        .from('categories')
        .update(payload)
        .eq('id', editingId);

      /* Reintento sin `image_url` si la migración 014 todavía no está aplicada. */
      if (updateError && /image_url/i.test(updateError.message || '')) {
        const { image_url: _omit, ...sinFoto } = payload;
        void _omit;
        ({ error: updateError } = await supabase
          .from('categories')
          .update(sinFoto)
          .eq('id', editingId));
      }

      if (updateError) {
        console.error('Error al actualizar categoría:', updateError);
        setResultDialog({ variant: 'error', title: 'No se pudo actualizar', body: 'Revisa tu conexión e inténtalo de nuevo.' });
        setSaving(false);
        return;
      }

      setCategories(categories.map(c => c.id === editingId ? { ...c, ...payload } : c));
      setEditingId(null);
    } else {
      payload.order_index = categories.length;
      let { data, error } = await supabase.from('categories').insert([payload]).select();

      /* Si la migración 014 aún no se aplicó, la columna `image_url` no existe:
         se reintenta sin ella para que crear una categoría no se rompa. */
      if (error && /image_url/i.test(error.message || '')) {
        const { image_url: _omit, ...sinFoto } = payload;
        void _omit;
        ({ data, error } = await supabase.from('categories').insert([sinFoto]).select());
      }

      if (error || !data?.[0]) {
        console.error('Error al crear categoría:', error);
        setResultDialog({ variant: 'error', title: 'No se pudo crear', body: 'Revisa tu conexión e inténtalo de nuevo.' });
        setSaving(false);
        return;
      }
      setCategories([...categories, data[0]]);
    }

    // Fase 7 (1.5): reflejar el cambio en el catálogo público al instante.
    await revalidateCatalog();

    /* Fase 17: se informa con un modal cerrable en lugar de un mensaje efímero. */
    setResultDialog({
      variant: 'success',
      title: editingId ? 'Categoría actualizada' : 'Categoría creada',
      body: 'Los cambios ya se ven en el catálogo público.',
    });

    setFormData({ name: '', featured_product_id: '', image_url: '' });
    setProductSearch('');
    setSaving(false);
  };

  const startEdit = (cat: AdminCategory) => {
    setEditingId(cat.id);
    setFormData({
      name: cat.name,
      featured_product_id: cat.featured_product_id || '',
      image_url: cat.image_url || '',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFormData({ name: '', featured_product_id: '', image_url: '' });
    setProductSearch('');
  };

  /** Sube la foto propia de la categoría (la que se verá en el directorio). */
  const uploadCategoryImage = async (file: File) => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setUploadingImage(true);
    setFormError(null);
    try {
      const url = await uploadToImageKit(file);
      setFormData((prev) => ({ ...prev, image_url: url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploadingImage(false);
    }
  };

  const deleteCategory = async (id: string) => {
    // Fase 7: se usa el modal de confirmación propio en lugar de `confirm()`.
    const target = categories.find((c) => c.id === id);
    setCategoryToDelete(target ?? { id, name: 'esta categoría' });
    setDeleteModalOpen(true);
  };

  const executeDeleteCategory = async () => {
    if (!categoryToDelete) return;
    const id = categoryToDelete.id;
    const previous = categories;
    setCategories(categories.filter(c => c.id !== id));
    setDeleteModalOpen(false);
    setCategoryToDelete(null);

    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) {
      console.error('Error al eliminar categoría:', error);
      // Revertir: no se puede mostrar éxito si la operación falló.
      setCategories(previous);
      setResultDialog({
        variant: 'error',
        title: 'No se pudo eliminar',
        body: 'Puede que la categoría tenga productos asociados o que no tengas permisos.',
      });
      return;
    }

    await revalidateCatalog();

    setResultDialog({
      variant: 'success',
      title: 'Categoría eliminada',
      body: 'Los productos de esa categoría siguen existiendo, pero ya no la tienen asignada.',
    });
  };

  // Determine which product is currently selected in the form
  const selectedProduct = products.find(p => p.id === formData.featured_product_id);

  return (
    <main className="mm-admin-main mm-admin-main--narrow">

      {/* Header — mismo sistema de diseño que el resto del panel */}
      <AdminPageHeader
        title="Categorías"
        subtitle="Organiza cómo se agrupan tus productos en el catálogo."
      />

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-3">

        {/* Editor del formulario (Fase 33).
            ANTES: `sticky top-[80px]`. El header del panel mide 56px en móvil y
            64px en escritorio, así que ese `top-[80px]` no coincidía: la tarjeta
            se despegaba, dejaba una franja muerta y el contenedor con
            `overflow-hidden` de al lado la tapaba al hacer scroll.
            AHORA: en escritorio es sticky con el offset correcto (se pega justo
            bajo el header) y en móvil es estático, para que el scroll sea
            natural y nada se monte encima. */}
        <div className="mm-panel mm-panel-pad w-full md:col-span-1 md:sticky md:top-[72px] lg:top-[80px]">
          <h3 className="mb-5 text-lg font-semibold text-[#10244D]">
            {editingId ? 'Editar Categoría' : 'Nueva Categoría'}
          </h3>

          <div className="flex flex-col gap-4 w-full">
            <div className="w-full">
              <label className="mm-label">Nombre</label>
              <input
                type="text"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="mm-input"
                placeholder="Ej. Accesorios"
              />
            </div>

            <div className="w-full">
              <label className="mm-label">Foto de portada (opcional)</label>
              <div className="mb-2 flex items-center gap-3">
                <div className="relative flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E5EAF5] bg-[#E5EAF5]">
                  {formData.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={formData.image_url} alt="Foto de portada" className="size-full object-cover" />
                  ) : (
                    <span className="material-symbols-outlined text-[20px] text-[#AAB3C2]">image</span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <label className="cursor-pointer rounded-lg bg-[#F0F4FC] px-3 py-1.5 text-xs font-semibold text-[#465775] transition-colors hover:bg-[#E8ECF4]">
                    {uploadingImage ? 'Subiendo…' : formData.image_url ? 'Cambiar foto' : 'Subir foto'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadCategoryImage(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {formData.image_url && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, image_url: '' })}
                      className="rounded-lg px-2 py-1.5 text-xs font-semibold text-[#DC4B55] transition-colors hover:bg-[#FDF2F3]"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
              <p className="mb-4 text-[10px] leading-relaxed text-[#7B879B]">
                Se usa en la tarjeta de Categorías. Sube una foto <strong>cuadrada de 600×600 px</strong>
                {' '}(mínimo 400×400), con la prenda o la modelo centrada y margen alrededor: la
                tarjeta la recorta en círculo. Si no subes una, se muestra la imagen del producto
                portada y, si tampoco hay, la imagen por defecto.
              </p>
            </div>

            <div className="w-full">
              <label className="mm-label">Producto Portada</label>
              
              <div className="flex gap-3 items-center mb-2 w-full">
                <div className="relative flex h-16 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E5EAF5] bg-[#E5EAF5]">
                  {selectedProduct?.image_url ? (
                    <Image src={selectedProduct.image_url} alt="Vista previa" fill sizes="48px" className="object-cover" />
                  ) : (
                    <span className="material-symbols-outlined text-[20px] text-[#AAB3C2]">image</span>
                  )}
                </div>
                
                <div className="flex-1 min-w-0 relative">
                  <div 
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="mm-input flex cursor-pointer items-center justify-between truncate"
                  >
                    <span className="truncate">{selectedProduct ? selectedProduct.name : '-- Sin portada --'}</span>
                    <span className="material-symbols-outlined text-[18px] text-[#AAB3C2] shrink-0">expand_more</span>
                  </div>

                  {isDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsDropdownOpen(false)} />
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-[#E5EAF5] z-50 overflow-hidden flex flex-col">
                        <div className="p-2 border-b border-[#E5EAF5] relative">
                          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[16px] text-[#AAB3C2]">search</span>
                          <input
                            type="text"
                            value={productSearch}
                            onChange={e => setProductSearch(e.target.value)}
                            placeholder="Buscar..."
                            className="w-full bg-[#F0F4FC] border-none outline-none rounded-lg pl-9 pr-3 py-2 text-sm focus:bg-[#E8ECF4] transition-colors"
                            autoFocus
                          />
                        </div>
                        <div className="max-h-48 overflow-y-auto no-scrollbar">
                          <div 
                            onClick={() => {
                              setFormData({ ...formData, featured_product_id: '' });
                              setIsDropdownOpen(false);
                              setProductSearch('');
                            }}
                            className="px-4 py-2.5 text-sm text-[#465775] hover:bg-[#F5F7FC] cursor-pointer transition-colors"
                          >
                            -- Sin portada --
                          </div>
                          {products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).map(p => (
                            <div 
                              key={p.id}
                              onClick={() => {
                                setFormData({ ...formData, featured_product_id: p.id });
                                setIsDropdownOpen(false);
                                setProductSearch('');
                              }}
                              className="px-4 py-2.5 text-sm text-[#10244D] hover:bg-[#F5F7FC] cursor-pointer transition-colors truncate"
                            >
                              {p.name}
                            </div>
                          ))}
                          {products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).length === 0 && (
                            <div className="px-4 py-4 text-xs text-center text-[#AAB3C2]">No se encontraron resultados</div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <p className="text-[10px] text-[#7B879B] mt-1">
                La imagen principal de este producto será la portada de la categoría en la tienda.
              </p>
            </div>

            <div className="flex gap-2 mt-4">
              {editingId && (
                <button
                  onClick={cancelEdit}
                  className="mm-btn mm-btn-secondary flex-1"
                >
                  Cancelar
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={!formData.name.trim() || saving}
                className="mm-btn mm-btn-primary flex-1"
              >
                {saving ? 'Guardando…' : editingId ? 'Actualizar' : 'Crear'}
              </button>
            </div>

            {/* Fase 7 (1.10): el error se muestra, no se silencia. */}
            {formError && (
              <p role="alert" className="mm-alert mm-alert-danger mt-3 text-xs">
                <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
                <span>{formError}</span>
              </p>
            )}
          </div>
        </div>

        {/* Categories List (Fase 33).
            Se quita `overflow-hidden` del contenedor: era lo que ocultaba los
            desplegables y el contenido que sobresalía al hacer scroll, y hacía
            que el recuadro de «Nueva categoría» quedara tapado. Cada zona
            maneja su propio scroll donde de verdad hace falta. */}
        <div className="mm-panel w-full md:col-span-2">
          <div className="flex flex-col justify-between gap-3 border-b border-[#E5EAF5] bg-[#F5F7FC] p-4 md:flex-row md:items-center md:p-5">
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-[#7B879B]">
              {searchTerm.trim()
                ? 'Resultados de búsqueda'
                : `Tus categorías · ${categories.length}`}
            </span>

            <div className="flex items-center gap-2">
              {/* Guardar el orden: solo aparece si hay cambios pendientes. */}
              {orderDirty && !searchTerm.trim() && (
                <button
                  onClick={saveOrder}
                  disabled={savingOrder}
                  className="mm-btn mm-btn-primary min-h-9 shrink-0 px-3.5 py-2 text-[12px]"
                >
                  <span className="material-symbols-outlined text-[15px]">save</span>
                  {savingOrder ? 'Guardando…' : 'Guardar orden'}
                </button>
              )}

              <div className="relative w-full md:w-56 md:shrink-0">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#AAB3C2]">search</span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar categoría..."
                  className="mm-input mm-input--icon"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 p-4 border-b border-[#E5EAF5] last:border-none">
                  <div className="h-5 w-5 rounded skeleton-shimmer shrink-0" />
                  <div className="flex-1">
                    <div className="h-3.5 w-2/5 rounded skeleton-shimmer mb-2" />
                    <div className="h-2.5 w-1/4 rounded skeleton-shimmer" />
                  </div>
                  <div className="h-8 w-8 rounded-full skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : categories.length === 0 ? (
            <div className="p-10 text-center text-[#7B879B]">No hay categorías. Crea una.</div>
          ) : (
            /* Fase 33: se sustituye el arrastre por botones subir/bajar.
               El arrastre en listas largas y en móvil era poco fiable (el dedo
               desplazaba la página en vez de la fila) y el dueño no podía
               organizar las categorías.
               Los botones funcionan igual de bien con dedo y con ratón y el
               resultado se guarda con «Guardar orden». */
            <div className="flex flex-col">
              {(searchTerm.trim()
                ? categories.filter((c) => c.name.toLowerCase().includes(searchTerm.toLowerCase()))
                : categories
              ).map((cat, idx, arr) => {
                const prod = products.find((p) => p.id === cat.featured_product_id);
                const puedeSubir = idx > 0 && !searchTerm.trim();
                const puedeBajar = idx < arr.length - 1 && !searchTerm.trim();

                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 border-b border-[#E5EAF5] bg-white p-3 transition-colors last:border-none hover:bg-[#F5F7FC] md:p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {/* Orden + botones subir/bajar */}
                      {!searchTerm.trim() ? (
                        <div className="flex shrink-0 flex-col items-center gap-0.5">
                          <button
                            onClick={() => moveCategory(idx, -1)}
                            disabled={!puedeSubir}
                            aria-label={`Subir ${cat.name}`}
                            className="flex size-6 items-center justify-center rounded text-[#AAB3C2] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D] disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                          </button>
                          <span className="text-[10px] font-bold tabular-nums text-[#C3CCDC]">{idx + 1}</span>
                          <button
                            onClick={() => moveCategory(idx, 1)}
                            disabled={!puedeBajar}
                            aria-label={`Bajar ${cat.name}`}
                            className="flex size-6 items-center justify-center rounded text-[#AAB3C2] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D] disabled:opacity-25 disabled:hover:bg-transparent"
                          >
                            <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                          </button>
                        </div>
                      ) : (
                        <div className="w-6 shrink-0" />
                      )}

                      {/* Imagen destacada: foto propia o la del producto portada */}
                      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5EAF5] bg-[#E5EAF5] md:size-11">
                        {cat.image_url || prod?.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cat.image_url || prod?.image_url || ''}
                            alt={cat.name}
                            className="size-full object-cover"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[16px] text-[#AAB3C2]">image</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#10244D] md:text-sm">
                          {cat.name}
                        </p>
                        <p className="truncate text-[11px] text-[#7B879B]">
                          {cat.image_url
                            ? 'Foto propia'
                            : prod
                              ? prod.name
                              : 'Sin producto destacado'}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => startEdit(cat)}
                        aria-label={`Editar ${cat.name}`}
                        className="flex size-9 items-center justify-center rounded-full text-[#7B879B] transition-colors hover:bg-[#F0F4FC] hover:text-[#10244D]"
                      >
                        <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }}>
                          edit
                        </span>
                      </button>
                      <button
                        onClick={() => deleteCategory(cat.id)}
                        aria-label={`Eliminar ${cat.name}`}
                        className="flex size-9 items-center justify-center rounded-full text-[#DC4B55] transition-colors hover:bg-[#FDF2F3]"
                      >
                        <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }}>
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

          )}
        </div>

      </div>

      {/* Fase 17: modal de confirmación unificado (cerrable con ✕ y Escape). */}
      <AdminDialog
        open={deleteModalOpen && !!categoryToDelete}
        variant="confirm"
        title="¿Eliminar categoría?"
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={executeDeleteCategory}
        onCancel={() => {
          setDeleteModalOpen(false);
          setCategoryToDelete(null);
        }}
      >
        Se eliminará <strong>{categoryToDelete?.name}</strong>. Los productos no se
        borran, pero quedarán sin esa categoría.
      </AdminDialog>

      {/* Fase 17: modal de resultado de las operaciones. */}
      <AdminDialog
        open={!!resultDialog}
        variant={resultDialog?.variant ?? 'success'}
        title={resultDialog?.title ?? ''}
        confirmLabel="Entendido"
        onConfirm={() => setResultDialog(null)}
        onCancel={() => setResultDialog(null)}
      >
        {resultDialog?.body}
      </AdminDialog>

    </main>
  );
}
