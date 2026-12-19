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
import ProductEmbroiderySection from '@/components/admin/product-editor/ProductEmbroiderySection';
import ProductClassificationSection from '@/components/admin/product-editor/ProductClassificationSection';
import ProductSidebarSection from '@/components/admin/product-editor/ProductSidebarSection';
import { useEmbroideryPrice } from '@/hooks/useEmbroideryPrice';
import { parseMaterialOptions, serializeMaterialOptions } from '@/utils/materials';
import { SINGLE_COLOR_TAG } from '@/utils/productColor';
import { sortSizes } from '@/utils/catalogConstants';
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
  material: '',
  materials: [],
  care_instructions: '',
  category: '',
  status: 'Disponible',
  action_text: 'Consultar',
  sizes: [],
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
  audience: '',
  embroidery_enabled: false,
  embroidery_reference_images: [],
  university_id: '',
  career_ids: [],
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
  const [universities, setUniversities] = useState<{ id: string; name: string; short_name: string | null; logo_url?: string | null; kind?: 'universidad' | 'instituto' | null }[]>([]);
  const [careers, setCareers] = useState<{ id: string; name: string; university_id: string | null }[]>([]);
  const [allProducts, setAllProducts] = useState<AdminProductSummary[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<UploadingFile[]>([]);
  const [embroideryUploadingFiles, setEmbroideryUploadingFiles] = useState<UploadingFile[]>([]);
  const [uploadingColorHex, setUploadingColorHex] = useState<string | null>(null);
  const [formData, setFormData] = useState<ProductFormData>(INITIAL_FORM_DATA);
  /* Fase 51: lista configurable de materiales (Ajustes → material_options). */
  const [materialOptions, setMaterialOptions] = useState<string[]>([]);
  const embroideryPrice = useEmbroideryPrice();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('settings')
        .select('value')
        .eq('key', 'material_options')
        .maybeSingle();
      if (cancelled) return;
      if (data?.value) setMaterialOptions(parseMaterialOptions(data.value));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const creatingNew = productId === 'new';

    (async () => {
      const [catRes, prodListRes, productRes, uniRes, careerRes] = await Promise.all([
        supabase.from('categories').select('id, name').order('order_index'),
        supabase.from('products').select('id, name, image_url, color_name'),
        creatingNew
          ? Promise.resolve(null)
          : supabase.from('products').select('*').eq('id', productId).single(),
        supabase.from('universities').select('id, name, short_name, logo_url, kind').order('order_index'),
        supabase.from('careers').select('id, name, university_id').order('order_index'),
      ]);

      if (cancelled) return;
      if (catRes.data) setCategories(catRes.data as AdminCategoryOption[]);
      if (prodListRes.data) setAllProducts(prodListRes.data as AdminProductSummary[]);
      /* Universidades y carreras pueden no existir si la migraciÃ³n 011 aÃºn no
         se aplicÃ³. En ese caso el formulario sigue funcionando sin ellas. */
      if (uniRes.data) setUniversities(uniRes.data);
      if (careerRes.data) setCareers(careerRes.data);

      if (productRes) {
        if (productRes.error || !productRes.data) {
          console.error('[admin/products] No se pudo cargar el producto:', productRes.error?.message);
          setFormError('No se encontrÃ³ el producto o no se pudo cargar. Verifica el ID.');
          setLoading(false);
          return;
        }
        const data = productRes.data;
        setFormData({
          name: data.name || '',
          internal_code: data.internal_code || '',
          description: data.description || '',
          material: data.material || '',
          materials: Array.isArray(data.materials) ? data.materials : (data.material ? [data.material] : []),
          care_instructions: data.care_instructions || '',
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
          audience: (data.audience as ProductFormData['audience']) || '',
          embroidery_enabled: data.embroidery_enabled || false,
          embroidery_reference_images: data.embroidery_reference_images || [],
          university_id: data.university_id || '',
          career_ids: data.career_ids || [],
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

  /* Fase 51: el administrador puede crear una calidad de tela nueva desde el
     propio editor. Se añade al producto actual y a la lista global de Ajustes
     (`settings.material_options`) para que quede disponible en los demás. */
  const handleCreateMaterial = async (option: string) => {
    const clean = option.trim();
    if (!clean) return;
    setFormData((prev) => {
      const exists = prev.materials.some((m) => m.toLowerCase() === clean.toLowerCase());
      return exists ? prev : { ...prev, materials: [...prev.materials, clean] };
    });

    const current = materialOptions.length > 0 ? materialOptions : parseMaterialOptions(null);
    if (current.some((m) => m.toLowerCase() === clean.toLowerCase())) return;
    const next = [...current, clean];
    setMaterialOptions(next);

    const { error } = await supabase
      .from('settings')
      .upsert({ key: 'material_options', value: serializeMaterialOptions(next) }, { onConflict: 'key' });
    if (error) {
      console.error('[admin/products] No se pudo guardar la lista de materiales:', error.message);
      setFormError('El material se añadió al producto, pero no se pudo guardar en Ajustes.');
    }
  };

  const toggleArrayField = (
    field: 'sizes' | 'tags' | 'customization_options' | 'career_ids',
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
      setFormError('Escribe un nombre para el color (por ejemplo Â«Rojo vinoÂ»).');
      return false;
    }
    if (formData.color_variants.some((v) => v.hex.toLowerCase() === hex)) {
      setFormError('Ese tono ya estÃ¡ aÃ±adido. Elige otro o edita el existente.');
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
          `No se pudo subir "${item.file.name}". ${err instanceof Error ? err.message : 'IntÃ©ntalo de nuevo.'}`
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

  /**
   * Subida de imÃ¡genes de REFERENCIA de bordado.
   *
   * Va a un estado y a un campo distintos de la galerÃ­a: una referencia nunca
   * se convierte en portada ni reemplaza una foto del producto.
   */
  const handleEmbroideryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setEmbroideryUploadingFiles((prev) => [...prev, ...newFiles]);

    const uploadedUrls: string[] = [];
    for (const item of newFiles) {
      const interval = setInterval(() => {
        setEmbroideryUploadingFiles((prev) =>
          prev.map((f) =>
            f.id === item.id ? { ...f, progress: Math.min(f.progress + (Math.random() * 15 + 5), 90) } : f
          )
        );
      }, 300);

      try {
        const secureUrl = await uploadToImageKit(item.file);
        uploadedUrls.push(secureUrl);
      } catch (err) {
        console.error('Error uploading embroidery reference:', err);
        setFormError(
          `No se pudo subir "${item.file.name}". ${err instanceof Error ? err.message : 'IntÃ©ntalo de nuevo.'}`
        );
      }

      clearInterval(interval);
      setEmbroideryUploadingFiles((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, progress: 100 } : f))
      );
      await new Promise((r) => setTimeout(r, 300));
      setEmbroideryUploadingFiles((prev) => prev.filter((f) => f.id !== item.id));
      URL.revokeObjectURL(item.url);
    }

    if (uploadedUrls.length > 0) {
      setFormData((prev) => ({
        ...prev,
        embroidery_reference_images: [...prev.embroidery_reference_images, ...uploadedUrls],
      }));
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

    /* Tallas: no se preseleccionan; el administrador debe elegir al menos una. */
    if (!formData.sizes || formData.sizes.length === 0) {
      setFormError('Elige al menos una talla disponible antes de guardar el producto.');
      setSaving(false);
      return;
    }

    /* PÃºblico objetivo: clasificaciÃ³n obligatoria (ya no es una etiqueta). */
    if (!formData.audience) {
      setFormError('Indica para quiÃ©n es el producto: Hombre, Mujer o Unisex.');
      setSaving(false);
      return;
    }

    /* Color Ãºnico y varias variantes son excluyentes: si la casilla estÃ¡
       marcada solo se persiste la primera variante (si existe) para no dejar
       un producto Â«de color ÃºnicoÂ» con varios colores guardados. */
    const singleColor = formData.tags.includes(SINGLE_COLOR_TAG);

    const variantesLimpias = formData.color_variants
      .filter((v) => v.hex && v.name.trim())
      .map((v) => ({ hex: v.hex, name: v.name.trim(), image: v.image || '' }));
    const variantesFinales = singleColor ? variantesLimpias.slice(0, 1) : variantesLimpias;

    const nombreColor =
      variantesFinales.length > 0
        ? variantesFinales.map((v) => v.name).join(', ')
        : formData.color_name?.trim() || (singleColor ? 'Color Ãºnico' : '');

    if (!nombreColor) {
      setFormError('Indica el color (o aÃ±ade al menos una variante de color).');
      setSaving(false);
      return;
    }

    const hexCodes =
      variantesFinales.length > 0
        ? variantesFinales.map((v) => v.hex)
        : formData.color_hex_codes;

    const colorImages: Record<string, string> = {};
    for (const v of variantesFinales) {
      if (v.image) colorImages[v.hex] = v.image;
    }

    /* La galerÃ­a se deduplica ANTES de persistir: si la misma URL entra dos
       veces, `image_url` y `gallery` acaban describiendo la misma foto dos
       veces y la galerÃ­a pÃºblica la pinta duplicada. El orden se conserva,
       asÃ­ que la portada sigue siendo la primera foto. */
    const galeriaLimpia = Array.from(new Set(formData.gallery.filter(Boolean)));

    /* El pÃºblico objetivo ya no es una etiqueta: si un producto antiguo aÃºn
       trae Â«VarÃ³nÂ»/Â«MujerÂ»/Â«UnisexÂ» en `tags`, se limpia al guardar. */
    const ETIQUETAS_GENERO = ['VarÃ³n', 'Hombre', 'Mujer', 'Unisex'];
    const etiquetasLimpias = (formData.tags || []).filter(
      (t) => !ETIQUETAS_GENERO.includes(t)
    );

    /* `university_id` y `career_ids` son uuid en Postgres: un string vacÃ­o
       revienta con Â«invalid input syntax for type uuid: ""Â». Se normaliza a
       NULL (producto general) y se descartan carreras vacÃ­as. */
    const UUID_RE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const universityIdLimpio = UUID_RE.test(formData.university_id || '')
      ? formData.university_id
      : null;
    const careerIdsLimpios = (formData.career_ids || []).filter((id) => UUID_RE.test(id));
    const includedProductsLimpios = (formData.included_products || []).filter((id) =>
      UUID_RE.test(id)
    );

    /* Fase 51: los materiales se guardan como lista y, además, como texto
       unido en `material` para no romper el buscador ni consultas antiguas. */
    const materialesLimpios = (formData.materials || [])
      .map((m) => m.trim())
      .filter(Boolean);
    const materialLegacy = materialesLimpios.length > 0 ? materialesLimpios.join(', ') : null;

    const payload = {
      ...formData,
      /* Las tallas se guardan siempre en orden canÃ³nico (XS, S, M, L, XLâ€¦)
         para que no aparezcan desordenadas en la tarjeta ni en el modal. */
      sizes: sortSizes(formData.sizes),
      tags: etiquetasLimpias,
      gallery: galeriaLimpia,
      color_name: nombreColor,
      color_variants: variantesFinales,
      color_hex_codes: hexCodes,
      color_images: colorImages,
      image_url: galeriaLimpia.length > 0 ? galeriaLimpia[0] : null,
      university_id: universityIdLimpio,
      career_ids: careerIdsLimpios,
      included_products: includedProductsLimpios,
      materials: materialesLimpios,
      material: materialLegacy,
    };

    const { data: inserted, error } = isNew
      ? await supabase.from('products').insert([payload]).select('id').single()
      : await supabase.from('products').update(payload).eq('id', productId).select('id').single();

    if (error) {
      console.error('Error al guardar el producto:', error);
      setFormError(
        error.code === '42501'
          ? 'No tienes permiso para guardar. Tu cuenta no estÃ¡ como administrador.'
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
    <main className="mm-admin-main mm-admin-main--narrow">
      <ProductEditorHeader
        isNew={isNew}
        internalCode={formData.internal_code}
        saving={saving}
        onSave={handleSave}
      />

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-[#FDF2F3] px-4 py-3 text-sm text-[#DC4B55]"
        >
          <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">
            error
          </span>
          <span className="flex-1">{formError}</span>
          <button
            type="button"
            onClick={() => setFormError(null)}
            aria-label="Cerrar aviso"
            className="shrink-0 text-[#DC4B55]/70 hover:text-[#DC4B55]"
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
            materials={formData.materials}
            materialOptions={materialOptions}
            careInstructions={formData.care_instructions}
            onMaterialsChange={(next) => handleChange('materials', next)}
            onCreateMaterial={handleCreateMaterial}
            onCareInstructionsChange={(v) => handleChange('care_instructions', v)}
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
            singleColor={formData.tags.includes(SINGLE_COLOR_TAG)}
            onToggleSingleColor={(next) => {
              setFormData((prev) => ({
                ...prev,
                tags: next
                  ? Array.from(new Set([...prev.tags, SINGLE_COLOR_TAG]))
                  : prev.tags.filter((t) => t !== SINGLE_COLOR_TAG),
              }));
            }}
            onToggleSize={(s) => toggleArrayField('sizes', s)}
            onAddColorVariant={addColorVariant}
            onRemoveColorVariant={removeColorVariant}
            onRenameColorVariant={renameColorVariant}
            onUploadColorImage={uploadColorImage}
            onRemoveColorImage={removeColorImage}
          />

          <ProductEmbroiderySection
            enabled={formData.embroidery_enabled}
            onToggle={(next) => handleChange('embroidery_enabled', next)}
            referenceImages={formData.embroidery_reference_images}
            onUpdateImages={(next) => handleChange('embroidery_reference_images', next)}
            uploadingFiles={embroideryUploadingFiles}
            onUpload={handleEmbroideryUpload}
            unitPrice={embroideryPrice}
          />

          <ProductClassificationSection
            audience={formData.audience}
            onAudienceChange={(next) => handleChange('audience', next)}
            universityId={formData.university_id}
            onUniversityChange={(next) => handleChange('university_id', next)}
            careerIds={formData.career_ids}
            onToggleCareer={(id) => toggleArrayField('career_ids', id)}
            universities={universities}
            careers={careers}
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
        confirmLabel="Seguir aquÃ­"
        cancelLabel="Ir a la lista"
        onConfirm={() => setSuccessDialog(false)}
        onCancel={() => {
          setSuccessDialog(false);
          router.push('/admin/products');
        }}
      >
        {isNew
          ? 'El producto ya estÃ¡ disponible en el catÃ¡logo.'
          : 'Los datos del producto se actualizaron y el catÃ¡logo ya los muestra.'}
      </AdminDialog>
    </main>
  );
}
