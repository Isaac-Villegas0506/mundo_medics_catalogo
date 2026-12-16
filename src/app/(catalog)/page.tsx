import type { Metadata } from 'next';
import CatalogClient from './CatalogClient';
import {
  getCachedCategoriesWithImages,
  getCachedSettings,
  getCachedCatalogPageZero,
  getCachedUniversities,
} from '@/utils/catalogData';
import {
  sanitizeGenderFilter,
  sanitizeSizeFilters,
  sanitizeAvailabilityFilter,
} from '@/utils/catalogConstants';
import type { Product } from '@/types/product';

export const metadata: Metadata = {
  title: 'Mundo Medics | Catálogo Digital de Indumentaria Médica',
  description:
    'Explora el catálogo de indumentaria médica de Mundo Medics: casacas, chaquetas, buzos y más. Consulta disponibilidad por WhatsApp.',
  alternates: { canonical: '/' },
};

// Fase 5 (9.2): la portada se regenera cada 60 s. Las consultas internas además
// están respaldadas por unstable_cache con tag 'catalog' (revalidado al guardar).
export const revalidate = 60;

async function getInitialData(
  category?: string,
  gender?: string,
  sizes?: string,
  available?: string,
  university?: string
) {
  const safeCategory = typeof category === 'string' ? category.trim().slice(0, 80) : '';
  const targetCategory = safeCategory && safeCategory !== 'Todos' ? safeCategory : 'Todos';
  const targetGender = sanitizeGenderFilter(gender);
  const targetSizes = sanitizeSizeFilters(sizes);
  const availableOnly = sanitizeAvailabilityFilter(available);
  const targetUniversity = typeof university === 'string' ? university.trim().slice(0, 80) : '';

  // Las consultas van en paralelo y cacheadas por 60 s (con tag 'catalog').
  // Si falla la consulta de productos, NO se cachea el error y se activa Retry UI.
  const [catRes, settingsRes, prodRes, uniRes] = await Promise.allSettled([
    getCachedCategoriesWithImages(),
    getCachedSettings(),
    getCachedCatalogPageZero(
      targetCategory,
      targetGender,
      targetSizes,
      availableOnly,
      targetUniversity || null
    ),
    getCachedUniversities(),
  ]);

  const categories = catRes.status === 'fulfilled' ? catRes.value : [];
  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
  const universities = uniRes.status === 'fulfilled' ? uniRes.value : [];
  const prodOk = prodRes.status === 'fulfilled';

  return {
    categories,
    settings,
    universities,
    initialError: !prodOk,
    products: (prodOk ? prodRes.value.products : []) as Product[],
    totalCount: prodOk ? prodRes.value.totalCount : 0,
    activeCategory: targetCategory,
    activeGender: targetGender,
    activeSizes: targetSizes,
    availableOnly,
    activeUniversity: targetUniversity,
  };
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    gender?: string;
    sizes?: string;
    available?: string;
    university?: string;
  }>;
}) {
  const { category, gender, sizes, available, university } = await searchParams;
  const initial = await getInitialData(category, gender, sizes, available, university);

  return (
    <CatalogClient
      key={`${initial.activeCategory}:${initial.activeGender}:${initial.activeSizes.join(',')}:${initial.availableOnly}:${initial.activeUniversity}`}
      initial={initial}
    />
  );
}
