import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import ProductDetailClient from './ProductDetailClient';
import {
  getCachedProductById,
  getCachedIncludedProducts,
  getCachedSettings,
} from '@/utils/catalogData';

/**
 * Ficha completa de producto (/product?id=...).
 *
 * Fase 2: `getCachedProductById` usa React `cache()` + `unstable_cache` (tag `'catalog'`),
 * deduplicando la consulta entre `generateMetadata` y la página en el mismo render.
 * Además, los sets precargan sus productos incluidos en el servidor en paralelo.
 */

// ✅ Dynamic Open Graph meta tags — WhatsApp will scrape these and show a rich preview
export async function generateMetadata(
  { searchParams }: { searchParams: Promise<{ id?: string }> }
): Promise<Metadata> {
  const { id } = await searchParams;
  const product = id ? await getCachedProductById(id) : null;

  if (!product) {
    return {
      title: 'Producto no encontrado | Mundo Medics',
      description: 'El producto que buscas ya no está disponible.',
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://mundo-medics-catalogo.vercel.app').replace(/\/+$/, '');
  const productUrl = `${siteUrl}/product?id=${product.id}`;
  const ogImageUrl = `${siteUrl}/api/og?id=${product.id}`;

  const description =
    product.description ||
    `${product.name} — indumentaria médica de Mundo Medics. Consulta disponibilidad por WhatsApp.`;

  return {
    title: `${product.name} | Mundo Medics`,
    description,
    alternates: { canonical: productUrl },
    openGraph: {
      title: `${product.name} | Mundo Medics`,
      description,
      url: productUrl,
      siteName: 'Mundo Medics',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: product.name,
        },
      ],
      locale: 'es_PE',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} | Mundo Medics`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ProductDetailPage(
  { searchParams }: { searchParams: Promise<{ id?: string }> }
) {
  const { id } = await searchParams;
  const product = id ? await getCachedProductById(id) : null;

  if (!product) {
    notFound();
  }

  // Precarga en paralelo de ajustes (WhatsApp) y productos incluidos si es set,
  // evitando cascadas en cliente y ahorrando el SDK de Supabase en el bundle de /product.
  const [settings, includedProducts] = await Promise.all([
    getCachedSettings().catch(() => ({})),
    product.is_set && product.included_products?.length
      ? getCachedIncludedProducts(product.included_products)
      : Promise.resolve(undefined),
  ]);

  return (
    <ProductDetailClient
      product={product}
      initialSettings={settings}
      initialIncludedProducts={includedProducts}
    />
  );
}
