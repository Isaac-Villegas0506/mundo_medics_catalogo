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
  /** Fase 51: lista de calidades de tela del producto (Antifluido, Drill, Tafeta…). */
  materials?: string[] | null;
  category: string;
  sizes: string[];
  tags?: string[];
  is_featured?: boolean;
  customization_options?: string[];
  is_set?: boolean;
  included_products?: string[];
  /** Público objetivo. Clasificación real, no etiqueta decorativa. */
  audience?: 'Hombre' | 'Mujer' | 'Unisex' | null;
  /** ¿El producto admite bordado personalizado? */
  embroidery_enabled?: boolean;
  /** Imágenes de referencia del bordado. Nunca sustituyen a la galería. */
  embroidery_reference_images?: string[];
  /** Universidad asociada (opcional: los productos generales no tienen). */
  university_id?: string | null;
  /** Carreras asociadas (puede ser ninguna, una o varias). */
  career_ids?: string[];
  /** Posición manual en el catálogo (menor primero). */
  order_index?: number;
  /** Fecha de creación: se usa para ordenar por «Más recientes». */
  created_at?: string;
  /** Código interno del producto (solo visible en el panel de administración). */
  internal_code?: string | null;
  /**
   * Fase 43 — Índice de popularidad calculado en Supabase (vista
   * `product_popularity`): interacciones recientes con decaimiento temporal
   * más un impulso de exploración para productos nuevos. Solo es un número de
   * orden: no expone conteos ni datos de sesiones.
   */
  popularity?: number;
  /**
   * Fase 52 — Métricas del ranking inteligente (vista `product_ranking`):
   * puntuación, popularidad relativa de categoría, tasas suavizadas,
   * confianza, rotación diaria y prioridad de exploración. Solo índices 0..1.
   */
  ranking?: {
    score: number;
    categoryScore: number;
    openRate: number;
    addRate: number;
    novelty: number;
    sizeScore: number;
    confidence: number;
    rotationKey: number;
    explorationPriority: number;
  };
}

/** Resumen mínimo de un producto incluido dentro de un set. */
export interface IncludedProductSummary {
  id: string;
  name: string;
  color_name: string | null;
  image_url: string | null;
}
