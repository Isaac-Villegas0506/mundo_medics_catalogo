import type { Metadata } from 'next';
import CatalogClient from './CatalogClient';
import { createPublicClient } from '@/utils/supabase/publicServer';
import { CARD_FIELDS, PAGE_SIZE } from '@/utils/catalogConstants';
import type { Product } from '@/types/product';

export const metadata: Metadata = {
  title: 'Mundo Medics | Catálogo Digital de Indumentaria Médica',
  description:
    'Explora el catálogo de indumentaria médica de Mundo Medics: casacas, chaquetas, buzos y más. Consulta disponibilidad por WhatsApp.',
  alternates: { canonical: '/' },
};

// Fase 5 (9.2): la portada se regenera cada 60 s. Es contenido público y
// cambia poco, así que servimos HTML ya renderizado y revalidamos por tiempo.
export const revalidate = 60;

async function getInitialData(category?: string) {
  const supabase = createPublicClient();

  let productsQuery = supabase
    .from('products')
    .select(CARD_FIELDS, { count: 'exact' })
    /* Fase 18: los DESTACADOS van primero.
       `order_index` es el orden que el dueño define en el panel de destacados,
       así que los destacados salen en ese orden y por delante del resto.
       Después se ordena por fecha para que el resto mantenga el criterio
       anterior (lo más reciente primero). */
    .order('is_featured', { ascending: false })
    .order('order_index', { ascending: true })
    .order('created_at', { ascending: false })
    // Fase 1: defensa en profundidad — RLS ya filtra, pero lo explicitamos aquí
    .neq('status', 'Oculto');

  /* Fase 7 (11.2): el valor viene de `?category=`, que cualquiera puede
     manipular. `.eq()` escapa el valor, pero se acota la longitud y se recortan
     los espacios para evitar consultas absurdas. */
  const safeCategory = typeof category === 'string' ? category.trim().slice(0, 80) : '';

  if (safeCategory && safeCategory !== 'Todos') {
    productsQuery = productsQuery.eq('category', safeCategory);
  }

  // Las tres consultas van en paralelo (R1 de la Fase 3).
  const [catResult, settingsResult, prodResult] = await Promise.all([
    supabase.from('categories').select('id, name').order('order_index', { ascending: true }),
    supabase.from('settings').select('key, value'),
    productsQuery.range(0, PAGE_SIZE - 1),
  ]);

  const settings = (settingsResult.data || []).reduce<Record<string, string>>(
    (acc, curr: { key: string; value: string }) => ({ ...acc, [curr.key]: curr.value }),
    {}
  );

  return {
    categories: (catResult.data || []) as { id: string; name: string }[],
    settings,
    // Fase 1: si Supabase falla, initialError se pasa al cliente para mostrar Retry
    initialError: !!prodResult.error,
    products: (prodResult.data || []) as unknown as Product[],
    totalCount: prodResult.count ?? 0,
    activeCategory: safeCategory && safeCategory !== 'Todos' ? safeCategory : 'Todos',
  };
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  /* Fase 13: se eliminó el <Suspense> con el texto "Cargando catálogo…".
     Ese fallback tapaba al `loading.tsx` del segmento, así que al recargar el
     usuario veía una frase centrada en vez del esqueleto con la estructura.
     `loading.tsx` ya cubre la espera con el esqueleto completo de la grilla. */
  const { category } = await searchParams;
  const initial = await getInitialData(category);

  return <CatalogClient initial={initial} />;
}
