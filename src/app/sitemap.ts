import type { MetadataRoute } from 'next';
import { createPublicClient } from '@/utils/supabase/publicServer';
import { getCachedCategoriesWithImages } from '@/utils/catalogData';
import { buildCategoryDirectory } from '@/utils/categoryDirectory';

/**
 * Fase 8 (12.2) / Fase 2: sitemap dinámico con revalidación horaria.
 *
 * Incluye las rutas públicas fijas y una entrada por producto publicado.
 * NO incluye /admin (es privada) ni /login.
 *
 * El catálogo no muestra precios, así que el sitemap no declara ninguno.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://mundo-medics-catalogo.vercel.app').replace(/\/+$/, '');

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${base}/categories`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ];

  try {
    const supabase = createPublicClient();
    const { data } = await supabase
      .from('products')
      .select('id, created_at')
      // Fase 1: excluir productos ocultos del sitemap
      .neq('status', 'Oculto')
      .order('created_at', { ascending: false })
      .limit(1000);

    const productRoutes: MetadataRoute.Sitemap = (data || []).map((p) => ({
      url: `${base}/product?id=${p.id}`,
      lastModified: p.created_at ? new Date(p.created_at) : new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }));

    // Cada categoría del directorio tiene su propio catálogo.
    let categoryRoutes: MetadataRoute.Sitemap = [];
    try {
      const dbCategories = await getCachedCategoriesWithImages();
      categoryRoutes = buildCategoryDirectory(dbCategories).map((entry) => ({
        url: `${base}/categories/${entry.slug}`,
        lastModified: new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }));
    } catch {
      categoryRoutes = [];
    }

    return [...staticRoutes, ...categoryRoutes, ...productRoutes];
  } catch {
    // Si Supabase falla, el sitemap sigue siendo válido con las rutas fijas.
    return staticRoutes;
  }
}
