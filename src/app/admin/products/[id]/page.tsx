'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/utils/supabase/client';
import { useParams, useRouter } from 'next/navigation';
import { validateImageFile } from '@/utils/imageUpload';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { revalidateCatalog } from '@/app/admin/actions';
import AdminDialog from '@/components/admin/AdminDialog';
import { logActivity } from '@/utils/activityLog';
import ProductEditorHeader from '@/components/admin/product-editor/ProductEditorHeader';
import ProductSetSection from '@/components/admin/product-editor/ProductSetSection';
import ProductBasicInfoSection from '@/components/admin/product-editor/ProductBasicInfoSection';
import ProductMediaSection from '@/components/admin/product-editor/ProductMediaSection';
import ProductVariantsSection from '@/components/admin/product-editor/ProductVariantsSection';
import ProductSidebarSection from '@/components/admin/product-editor/ProductSidebarSection';
import type {
  AdminCategoryOption,
  AdminProductSummary,
  ColorVariant,
  ProductFormData,
  UploadingFile,
} from '@/components/admin/product-editor/types';

const INITIAL_FORM_DATA: ProductFormData = {
  name: '',
  internal_code: '',
  description: '',
  category: '',
  status: 'Disponible',
  action_text: 'Consultar',
  sizes: ['S', 'M', 'L', 'XL'],
  color_name: '',
  color_hex_codes: [],
  color_images: {},
  color_variants: [],
  tags: [],
  gallery: [],
  image_url: '',
  customization_options: [],
  is_set: false,
  included_products: [],
};

export default function ProductEditorPage() {
  const router = useRouter();
  const params = useParams<{ id: string | string[] }>();
  const productId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [isNew, setIsNew] = useState(productId === 'new');
  const [loading, setLoading] = useState(productId !== 'new');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState(false);
  const [categories, setCategories] = useState<AdminCategoryOption[]>([]);
  const [allProducts, setAllProducts] = useState<AdminProductSummary[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const [uploadingColorHex, setUploadingColorHex] = useState<string | null>(null);
  const [formData, setFormData] = useState<ProductFormData>(INITIAL_FORM_DATA);

  useEffect(() => {
    let cancelled = false;
    const creatingNew = productId === 'new';

    (async () => {
      const [catRes, prodListRes, productRes] = await Promise.all([
        supabase.from('categories').select('id, name').order('order_index'),
        supabase.from('products').select('id, name, image_url, color_name'),
        creatingNew
          ? Promise.resolve(null)
          : supabase.from('products').select('*').eq('id', productId).single(),
      ]);

      if (cancelled) return;
      if (catRes.data) setCategories(catRes.data as AdminCategoryOption[]);
      if (prodListRes.data) setAllProducts(prodListRes.data as AdminProductSummary[]);

      if (productRes) {
        if (productRes.error || !productRes.data) {
          console.error('[admin/products] No se pudo cargar el producto:', productRes.error?.message);
          setFormError('No se encontró el producto o no se pudo cargar. Verifica el ID.');
          setLoading(false);
          return;
        }
        const data = productRes.data;
        setFormData({
          name: data.name || '',
          internal_code: data.internal_code || '',
          description: data.description || '',
          category: data.category || '',
          status: data.status || 'Disponible',
          action_text: data.action_text || 'Consultar',
          sizes: data.sizes || [],
          color_name: data.color_name || '',
          color_hex_codes: data.color_hex_codes || [],
          color_images: (data.color_images as Record<string, string>) || {},
          color_variants: (data.color_variants as ColorVariant[]) || [],
          tags: data.tags || [],
          gallery: data.gallery || (data.image_url ? [data.image_url] : []),
          image_url: data.image_url || '',
          customization_options: data.customization_options || [],
          is_set: data.is_set || false,
          included_products: data.included_products || [],
        });
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [productId]);

  const handleChange = <K extends keyof ProductFormData>(field: K, value: ProductFormData[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const toggleArrayField = (
    field: 'sizes' | 'tags' | 'customization_options',
    item: string
  ) => {
    setFormData((prev) => {
      const current = prev[field];
      const next = current.includes(item)
        ? current.filter((x) => x !== item)
        : [...current, item];
      return { ...prev, [field]: next };
    });
  };

  const addColorVariant = (rawHex: string, rawName: string): boolean => {
    const hex = rawHex.trim().toLowerCase();
    const name = rawName.trim();

    if (!hex) {
      setFormError('Elige un tono para la variante.');
      return false;
    }
    if (!name) {
      setFormError('Escribe un nombre para el color (por ejemplo «Rojo vino»).');
      return false;
    }
    if (formData.color_variants.some((v) => v.hex.toLowerCase() === hex)) {
      setFormError('Ese tono ya está añadido. Elige otro o edita el existente.');
      return false;
    }

    handleChange('color_variants', [...formData.color_variants, { hex, name, image: '' }]);
    setFormError(null);
    return true;
  };

  const removeColorVariant = (hex: string) => {
    handleChange(
      'color_variants',
      formData.color_variants.filter((v) => v.hex !== hex)
    );
  };

  const renameColorVariant = (hex: string, name: string) => {
    handleChange(
      'color_variants',
      formData.color_variants.map((v) => (v.hex === hex ? { ...v, name } : v))
    );
  };

  const uploadColorImage = async (hex: string, file: File) => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setUploadingColorHex(hex);
    setFormError(null);

    try {
      const url = await uploadToImageKit(file);
      setFormData((prev) => ({
        ...prev,
        color_variants: prev.color_variants.map((v) =>
          v.hex === hex ? { ...v, image: url } : v
        ),
      }));
    } catch (err) {
      console.error('Error al subir la imagen del color:', err);
      setFormError(
        err instanceof Error
          ? 'No se pudo subir la imagen: ' + err.message
          : 'No se pudo subir la imagen del color.'
      );
    } finally {
      setUploadingColorHex(null);
    }
  };

  const removeColorImage = (hex: string) => {
    setFormData((prev) => ({
      ...prev,
      color_variants: prev.color_variants.map((v) =>
        v.hex === hex ? { ...v, image: '' } : v
      ),
    }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const selected = Array.from(files);
    for (const file of selected) {
      const validationError = validateImageFile(file);
      if (validationError) {
        setFormError(validationError);
        e.target.value = '';
        return;
      }
    }

    const newFiles: UploadingFile[] = selected.map((file) => ({
      id: Math.random().toString(36).substring(2, 15),
      file,
      progress: 0,
      url: URL.createObjectURL(file),
    }));

    setUploadingFiles((prev) => [...prev, ...newFiles]);
    setSaving(true);

    const uploadedUrls: string[] = [];
    for (const item of newFiles) {
      const interval = setInterval(() => {
        setUploadingFiles((prev) =>
          prev.map((f) =>
            f.id === item.id ? { ...f, progress: Math.min(f.progress + (Math.random() * 15 + 5), 90) } : f
          )
        );
      }, 300);

      try {
        const secureUrl = await uploadToImageKit(item.file);
        uploadedUrls.push(secureUrl);
      } catch (err) {
        console.error('Error uploading:', err);
        setFormError(
          `No se pudo subir "${item.file.name}". ${err instanceof Error ? err.message : 'Inténtalo de nuevo.'}`
        );
      }

      clearInterval(interval);
      setUploadingFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, progress: 100 } : f)));
      await new Promise((r) => setTimeout(r, 300));
      setUploadingFiles((prev) => prev.filter((f) => f.id !== item.id));
      URL.revokeObjectURL(item.url);
    }

    setSaving(false);
    if (uploadedUrls.length > 0) {
      setFormData((prev) => ({ ...prev, gallery: [...prev.gallery, ...uploadedUrls] }));
    }
    e.target.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setFormError(null);

    if (!formData.name || !formData.name.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      setSaving(false);
      return;
    }

    const variantesLimpias = formData.color_variants
      .filter((v) => v.hex && v.name.trim())
      .map((v) => ({ hex: v.hex, name: v.name.trim(), image: v.image || '' }));

    const nombreColor =
      variantesLimpias.length > 0
        ? variantesLimpias.map((v) => v.name).join(', ')
        : formData.color_name?.trim() || '';

    if (!nombreColor) {
      setFormError('Indica el color (o añade al menos una variante de color).');
      setSaving(false);
      return;
    }

    const hexCodes =
      variantesLimpias.length > 0
        ? variantesLimpias.map((v) => v.hex)
        : formData.color_hex_codes;

    const colorImages: Record<string, string> = {};
    for (const v of variantesLimpias) {
      if (v.image) colorImages[v.hex] = v.image;
    }

    const payload = {
      ...formData,
      color_name: nombreColor,
      color_variants: variantesLimpias,
      color_hex_codes: hexCodes,
      color_images: colorImages,
      image_url: formData.gallery.length > 0 ? formData.gallery[0] : null,
    };

    const { data: inserted, error } = isNew
      ? await supabase.from('products').insert([payload]).select('id').single()
      : await supabase.from('products').update(payload).eq('id', productId).select('id').single();

    if (error) {
      console.error('Error al guardar el producto:', error);
      setFormError(
        error.code === '42501'
          ? 'No tienes permiso para guardar. Tu cuenta no está como administrador.'
          : `No se pudo guardar: ${error.message}`
      );
      setSaving(false);
      return;
    }

    await revalidateCatalog();

    logActivity({
      action: isNew ? 'create' : 'update',
      entity: 'product',
      entityName: formData.name,
      detail: isNew ? 'Producto nuevo' : 'Cambios guardados',
    });

    setSaving(false);
    setSuccessDialog(true);

    if (isNew && inserted?.id) {
      setIsNew(false);
      router.replace(`/admin/products/${inserted.id}`, { scroll: false });
    }
  };

  if (loading) return <div className="p-10 text-center">Cargando producto...</div>;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 pb-[100px] md:p-8 md:pb-8">
      <ProductEditorHeader
        isNew={isNew}
        internalCode={formData.internal_code}
        saving={saving}
        onSave={handleSave}
      />

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-[#fdf3f3] px-4 py-3 text-sm text-[#a33]"
        >
          <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">
            error
          </span>
          <span className="flex-1">{formError}</span>
          <button
            type="button"
            onClick={() => setFormError(null)}
            aria-label="Cerrar aviso"
            className="shrink-0 text-[#a33]/70 hover:text-[#a33]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="flex flex-col gap-6 md:col-span-2">
          <ProductSetSection
            currentProductId={productId}
            isSet={formData.is_set}
            includedProducts={formData.included_products}
            allProducts={allProducts}
            onToggleSet={(next) => handleChange('is_set', next)}
            onUpdateIncluded={(next) => handleChange('included_products', next)}
          />

          <ProductBasicInfoSection
            name={formData.name}
            internalCode={formData.internal_code}
            category={formData.category}
            description={formData.description}
            categories={categories}
            onNameChange={(v) => handleChange('name', v)}
            onInternalCodeChange={(v) => handleChange('internal_code', v)}
            onCategoryChange={(v) => handleChange('category', v)}
            onDescriptionChange={(v) => handleChange('description', v)}
          />

          <ProductMediaSection
            gallery={formData.gallery}
            uploadingFiles={uploadingFiles}
            onUpload={handleImageUpload}
            onUpdateGallery={(next) => handleChange('gallery', next)}
          />

          <ProductVariantsSection
            sizes={formData.sizes}
            colorVariants={formData.color_variants}
            uploadingColorHex={uploadingColorHex}
            onToggleSize={(s) => toggleArrayField('sizes', s)}
            onAddColorVariant={addColorVariant}
            onRemoveColorVariant={removeColorVariant}
            onRenameColorVariant={renameColorVariant}
            onUploadColorImage={uploadColorImage}
            onRemoveColorImage={removeColorImage}
          />
        </div>

        <ProductSidebarSection
          status={formData.status}
          tags={formData.tags}
          customizationOptions={formData.customization_options}
          onStatusChange={(s) => handleChange('status', s)}
          onToggleTag={(t) => toggleArrayField('tags', t)}
          onToggleCustomization={(o) => toggleArrayField('customization_options', o)}
        />
      </div>

      <AdminDialog
        open={successDialog}
        variant="success"
        title={isNew ? 'Producto creado' : 'Cambios guardados'}
        confirmLabel="Seguir aquí"
        cancelLabel="Ir a la lista"
        onConfirm={() => setSuccessDialog(false)}
        onCancel={() => {
          setSuccessDialog(false);
          router.push('/admin/products');
        }}
      >
        {isNew
          ? 'El producto ya está disponible en el catálogo.'
          : 'Los datos del producto se actualizaron y el catálogo ya los muestra.'}
      </AdminDialog>
    </main>
  );
}
