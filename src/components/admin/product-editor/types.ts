export interface ColorVariant {
  hex: string;
  name: string;
  image: string;
}

export interface ProductFormData {
  name: string;
  internal_code: string;
  description: string;
  /** Calidad de tela (Antifluido, Drill, Tafeta…). Se guarda en `products.material`. */
  material: string;
  /** Fase 51: varias calidades de tela. Se guarda en `products.materials`. */
  materials: string[];
  /** Cuidados de la prenda. Se guarda en `products.care_instructions`. */
  care_instructions: string;
  category: string;
  status: string;
  action_text: string;
  sizes: string[];
  color_name: string;
  color_hex_codes: string[];
  color_images: Record<string, string>;
  color_variants: ColorVariant[];
  tags: string[];
  gallery: string[];
  image_url: string;
  customization_options: string[];
  is_set: boolean;
  included_products: string[];
  /** Público objetivo: clasificación real, no etiqueta. */
  audience: '' | 'Hombre' | 'Mujer' | 'Unisex';
  /** ¿Admite bordado personalizado? */
  embroidery_enabled: boolean;
  /** Imágenes de referencia del bordado (separadas de la galería). */
  embroidery_reference_images: string[];
  /** Universidad asociada (vacío = producto general). */
  university_id: string;
  /** Carreras asociadas. */
  career_ids: string[];
}

export interface AdminCategoryOption {
  id: string;
  name: string;
}

export interface AdminProductSummary {
  id: string;
  name: string;
  image_url: string | null;
  color_name: string | null;
}

export interface UploadingFile {
  id: string;
  file: File;
  progress: number;
  url: string;
}

/**
 * Etiquetas decorativas del producto. El público objetivo (Hombre/Mujer/Unisex)
 * NO es una etiqueta: es una clasificación real en `products.audience` y se
 * elige en la sección «Clasificación».
 */
export const AVAILABLE_TAGS = [
  'Nuevo',
  'Tendencia',
  'Oferta',
  'Destacado',
] as const;

export const AVAILABLE_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única'] as const;

export const AVAILABLE_CUSTOMIZATIONS = [
  'Bordado personalizado',
  'Estampado personalizado',
  'Grabado láser',
] as const;

export const STATUS_OPTIONS = ['Disponible', 'Agotado', 'Próximamente', 'Oculto'] as const;

/** Público objetivo. Se guarda en `products.audience`. */
export const AUDIENCE_OPTIONS = ['Hombre', 'Mujer', 'Unisex'] as const;
