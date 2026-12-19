import type { Metadata } from 'next';
import CatalogClient from './CatalogClient';
import {
  getCachedSettings,
  getCachedCatalogPageZero,
  getCachedUniversities,
  getCachedCareers,
  getCachedSearchCorpus,
} from '@/utils/catalogData';
import { sanitizeGenderFilter } from '@/utils/catalogConstants';
import { localBusinessJsonLd, resolveSeo } from '@/utils/businessInfo';
import type { Product } from '@/types/product';

const HOME_TITLE = "Uniformes médicos en Chiclayo | Mundo Medic's";
const HOME_DESCRIPTION =
  "Tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología, batas y ropa profesional para estudiantes de universidades e institutos y profesionales del sector salud. Consulta por WhatsApp.";

/* La vista previa al compartir (WhatsApp, Facebook, X) es distinta del SEO:
   invita a entrar y explorar el catálogo, no a leer una página informativa.
   El título y la descripción SEO siguen saliendo de `settings` si el admin
   los cambió. */
const OG_TITLE = "Mundo Medic's | Catálogo de Uniformes Médicos en Chiclayo";
const OG_DESCRIPTION =
  "Explora nuestro catálogo virtual de uniformes médicos en Chiclayo. Descubre scrubs, uniformes de medicina, enfermería, psicología y ropa profesional para estudiantes de universidades e institutos y para el área de salud. ¡Encuentra tu modelo ideal!";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getCachedSettings().catch(() => ({} as Record<string, string>));
  const seo = resolveSeo(settings);
  const title = seo.homeTitle || HOME_TITLE;
  const description = seo.homeDescription || HOME_DESCRIPTION;
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://mundo-medics-catalogo.vercel.app').replace(/\/+$/, '');

  return {
    title,
    description,
    keywords: [
      'uniformes médicos Chiclayo',
      'tienda de uniformes médicos Chiclayo',
      'uniformes de medicina Chiclayo',
      'scrubs médicos Chiclayo',
      'uniformes de enfermería Chiclayo',
      'uniformes de psicología Chiclayo',
      'uniformes clínicos',
      'batas médicas',
      'uniformes universitarios para carreras de salud',
      'uniformes para institutos de salud',
      'uniformes de enfermería y psicología Chiclayo',
      'ropa profesional para el sector salud',
    ],
    alternates: { canonical: '/' },
    openGraph: {
      title: OG_TITLE,
      description: OG_DESCRIPTION,
      url: `${base}/`,
      siteName: "Mundo Medic's",
      locale: 'es_PE',
      type: 'website',
      images: [
        {
          url: `${base}/og-catalogo.jpg`,
          width: 1200,
          height: 630,
          alt: "Mundo Medic's — Catálogo virtual de uniformes médicos en Chiclayo",
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: OG_TITLE,
      description: OG_DESCRIPTION,
      images: [`${base}/og-catalogo.jpg`],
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
  const [settingsRes, prodRes, uniRes, careerRes, corpusRes] = await Promise.allSettled([
    getCachedSettings(),
    getCachedCatalogPageZero(
      'Todos',
      targetGender,
      [],
      false,
      targetUniversity || null
    ),
    getCachedUniversities(),
    getCachedCareers(),
    getCachedSearchCorpus(),
  ]);

  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
  const universities = uniRes.status === 'fulfilled' ? uniRes.value : [];
  const careers = careerRes.status === 'fulfilled' ? careerRes.value : [];
  const prodOk = prodRes.status === 'fulfilled';

  return {
    settings,
    universities,
    careers,
    // Si el corpus falla, el buscador cae a la primera página ya cargada.
    searchProducts:
      corpusRes.status === 'fulfilled'
        ? corpusRes.value
        : ((prodOk ? prodRes.value.products : []) as Product[]),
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
