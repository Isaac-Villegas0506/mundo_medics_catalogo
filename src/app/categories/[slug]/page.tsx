import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import SettingsHydrator from '@/components/SettingsHydrator';
import CategoryCatalog from '@/components/catalog/CategoryCatalog';
import {
  getCachedCategoriesWithImages,
  getCachedCareers,
  getCachedCategoryProducts,
  getCachedSettings,
  getCachedUniversities,
} from '@/utils/catalogData';
import { findCategoryEntry } from '@/utils/categoryDirectory';
import type { Product } from '@/types/product';

export const revalidate = 60;

const getCategoryContext = cache(async (slug: string) => {
  const [categoriesRes, settingsRes, universitiesRes, careersRes] = await Promise.allSettled([
    getCachedCategoriesWithImages(),
    getCachedSettings(),
    getCachedUniversities(),
    getCachedCareers(),
  ]);

  const dbCategories = categoriesRes.status === 'fulfilled' ? categoriesRes.value : [];
  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
  const universities = universitiesRes.status === 'fulfilled' ? universitiesRes.value : [];
  const careers = careersRes.status === 'fulfilled' ? careersRes.value : [];
  const entry = findCategoryEntry(slug, dbCategories);

  return { entry, settings, universities, careers };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { entry } = await getCategoryContext(slug);

  if (!entry) {
    return { title: 'Categoría no encontrada | Mundo Medics' };
  }

  const description = `${entry.title} en Chiclayo: catálogo de Mundo Medic's con tallas, colores y fotos reales. Consulta disponibilidad y precio por WhatsApp.`;

  return {
    title: `${entry.title} en Chiclayo | Mundo Medic's`,
    description,
    alternates: { canonical: `/categories/${entry.slug}` },
    openGraph: {
      title: `${entry.title} en Chiclayo | Mundo Medic's`,
      description,
      siteName: "Mundo Medic's",
      locale: 'es_PE',
      type: 'website',
      images: [
        {
          url: '/og-catalogo.jpg',
          width: 1200,
          height: 630,
          alt: `${entry.title} — Mundo Medic's, uniformes médicos en Chiclayo`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${entry.title} en Chiclayo | Mundo Medic's`,
      description,
      images: ['/og-catalogo.jpg'],
    },
  };
}

export default async function CategoryCatalogPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { entry, settings, universities, careers } = await getCategoryContext(slug);

  if (!entry) notFound();

  let products: Product[] = [];
  let loadError = false;

  try {
    products = await getCachedCategoryProducts(entry.aliases);
  } catch {
    loadError = true;
  }

  return (
    <>
      <SettingsHydrator settings={settings} />
      <CategoryCatalog
        key={entry.slug}
        category={{ slug: entry.slug, name: entry.name, title: entry.title }}
        products={products}
        universities={universities}
        careers={careers}
        loadError={loadError}
      />
    </>
  );
}
