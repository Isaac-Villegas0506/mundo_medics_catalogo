import type { Metadata } from 'next';
import CatalogClient from './CatalogClient';
import {
  getCachedSettings,
  getCachedCatalogPageZero,
  getCachedUniversities,
} from '@/utils/catalogData';
import { sanitizeGenderFilter } from '@/utils/catalogConstants';
import type { Product } from '@/types/product';

export const metadata: Metadata = {
  title: 'Mundo Medics | Catálogo Digital de Indumentaria Médica',
  description:
    'Explora el catálogo de indumentaria médica de Mundo Medics: casacas, chaquetas, buzos y más. Consulta disponibilidad por WhatsApp.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Mundo Medics | Catálogo Digital de Indumentaria Médica',
    description:
      'Explora el catálogo de indumentaria médica de Mundo Medics: casacas, chaquetas, buzos y más. Consulta disponibilidad por WhatsApp.',
    siteName: 'Mundo Medics',
    locale: 'es_PE',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Mundo Medics — Catálogo Digital de Indumentaria Médica',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Mundo Medics | Catálogo Digital de Indumentaria Médica',
    description:
      'Explora el catálogo de indumentaria médica de Mundo Medics: casacas, chaquetas, buzos y más. Consulta disponibilidad por WhatsApp.',
    images: ['/og-image.jpg'],
  },
};

// La portada se regenera cada 60 s. Las consultas internas además están
// respaldadas por unstable_cache con tag 'catalog' (revalidado al guardar).
export const revalidate = 60;

async function getInitialData(gender?: string, university?: string) {
  const targetGender = sanitizeGenderFilter(gender);
  const targetUniversity = typeof university === 'string' ? university.trim().slice(0, 80) : '';

  // Las consultas van en paralelo y cacheadas por 60 s (con tag 'catalog').
  // Si falla la consulta de productos, NO se cachea el error y se activa Retry UI.
  const [settingsRes, prodRes, uniRes] = await Promise.allSettled([
    getCachedSettings(),
    getCachedCatalogPageZero(
      'Todos',
      targetGender,
      [],
      false,
      targetUniversity || null
    ),
    getCachedUniversities(),
  ]);

  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
  const universities = uniRes.status === 'fulfilled' ? uniRes.value : [];
  const prodOk = prodRes.status === 'fulfilled';

  return {
    settings,
    universities,
    initialError: !prodOk,
    products: (prodOk ? prodRes.value.products : []) as Product[],
    totalCount: prodOk ? prodRes.value.totalCount : 0,
    activeGender: targetGender,
    activeUniversity: targetUniversity,
  };
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    gender?: string;
    university?: string;
  }>;
}) {
  const { gender, university } = await searchParams;
  const initial = await getInitialData(gender, university);

  return (
    <CatalogClient
      key={`${initial.activeGender}:${initial.activeUniversity}`}
      initial={initial}
    />
  );
}
