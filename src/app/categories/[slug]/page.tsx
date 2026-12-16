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

  return {
    title: `${entry.title} | Mundo Medics`,
    description: `Explora ${entry.title} en el catálogo de indumentaria médica de Mundo Medics. Consulta disponibilidad y precio por WhatsApp.`,
    alternates: { canonical: `/categories/${entry.slug}` },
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
