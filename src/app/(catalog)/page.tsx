import type { Metadata } from 'next';
import CatalogClient from './CatalogClient';
import {
  getCachedSettings,
  getCachedCatalogPageZero,
  getCachedUniversities,
} from '@/utils/catalogData';
import { sanitizeGenderFilter } from '@/utils/catalogConstants';
import { localBusinessJsonLd, resolveSeo } from '@/utils/businessInfo';
import type { Product } from '@/types/product';

const HOME_TITLE = "Uniformes médicos en Chiclayo | Mundo Medic's";
const HOME_DESCRIPTION =
  "Tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología, batas y ropa profesional para estudiantes y profesionales del sector salud. Consulta por WhatsApp.";

/* El título y la descripción salen de `settings` si el admin los cambió; si
   no, se usan los valores por defecto. */
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getCachedSettings().catch(() => ({} as Record<string, string>));
  const seo = resolveSeo(settings);
  const title = seo.homeTitle || HOME_TITLE;
  const description = seo.homeDescription || HOME_DESCRIPTION;

  return {
    title,
    description,
    keywords: [
      'uniformes médicos Chiclayo',
      'tienda de uniformes médicos Chiclayo',
      'scrubs médicos Chiclayo',
      'uniformes de enfermería Chiclayo',
      'uniformes de psicología Chiclayo',
      'uniformes para estudiantes universitarios',
      'ropa médica Chiclayo',
    ],
    alternates: { canonical: '/' },
    openGraph: {
      title,
      description,
      siteName: "Mundo Medic's",
      locale: 'es_PE',
      type: 'website',
      images: [
        {
          url: '/og-image.jpg',
          width: 1200,
          height: 630,
          alt: "Mundo Medic's — Uniformes médicos en Chiclayo",
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.jpg'],
    },
  };
}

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
  const seo = resolveSeo(initial.settings);

  return (
    <>
      {/* Datos estructurados de negocio local: mismo NAP que el perfil de
          Google Maps (nombre, dirección, teléfono, horario y coordenadas). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            localBusinessJsonLd({
              description: seo.businessDescription,
              phone: seo.businessPhone,
              street: seo.businessStreet,
              mapsUrl: seo.mapsUrl,
            })
          ),
        }}
      />
      <CatalogClient
        key={`${initial.activeGender}:${initial.activeUniversity}`}
        initial={initial}
      />
    </>
  );
}
