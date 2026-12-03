/**
 * Tipos compartidos del catálogo de Mundo Medics.
 *
 * Fase 1: se agrega `status` y se consolidan los campos de variantes.
 */

export interface Product {
  id: string;
  name: string;
  /** Estado de visibilidad del producto. */
  status?: 'Disponible' | 'Agotado' | 'Próximamente' | 'Oculto';
  color_name: string;
  color_hex_codes: string[];
  color_images?: Record<string, string>;
  color_variants?: { hex: string; name: string; image?: string }[];
  image_url: string | null;
  gallery?: string[];
  action_text: string;
  description: string;
  care_instructions: string | null;
  material: string | null;
  category: string;
  sizes: string[];
  tags?: string[];
  is_featured?: boolean;
  customization_options?: string[];
  is_set?: boolean;
  included_products?: string[];
}

/** Resumen mínimo de un producto incluido dentro de un set. */
export interface IncludedProductSummary {
  id: string;
  name: string;
  color_name: string | null;
  image_url: string | null;
}
