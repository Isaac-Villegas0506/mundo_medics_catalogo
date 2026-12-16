import type { Metadata } from 'next';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import CategoryCard from '@/components/ui/CategoryCard';
import InquiryPanel from '@/components/ui/InquiryPanel';
import SettingsHydrator from '@/components/SettingsHydrator';
import { getCachedCategoriesWithImages, getCachedSettings } from '@/utils/catalogData';
import { buildCategoryDirectory } from '@/utils/categoryDirectory';

export const metadata: Metadata = {
  title: 'Categorías | Mundo Medics',
  description:
    'Directorio de categorías de indumentaria médica de Mundo Medics: scrubs, casacas, pantalones, gorros y más. Entra a cada categoría y consulta por WhatsApp.',
  alternates: { canonical: '/categories' },
  openGraph: {
    title: 'Categorías | Mundo Medics',
    description:
      'Directorio de categorías de indumentaria médica de Mundo Medics: scrubs, casacas, pantalones, gorros y más. Entra a cada categoría y consulta por WhatsApp.',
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
    title: 'Categorías | Mundo Medics',
    description:
      'Directorio de categorías de indumentaria médica de Mundo Medics: scrubs, casacas, pantalones, gorros y más.',
    images: ['/og-image.jpg'],
  },
};

export const revalidate = 60;

export default async function CategoriesPage() {
  const [categoriesRes, settingsRes] = await Promise.allSettled([
    getCachedCategoriesWithImages(),
    getCachedSettings(),
  ]);

  const dbCategories = categoriesRes.status === 'fulfilled' ? categoriesRes.value : [];
  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};
  const directory = buildCategoryDirectory(dbCategories);

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav dark:bg-zinc-950 dark:text-zinc-100">
      <SettingsHydrator settings={settings} />
      <TopAppBar />

      <main className="mx-auto max-w-[720px] px-4 pb-10 pt-6 md:px-6 md:pt-8">
        <header className="mb-5 md:mb-7">
          <div className="flex items-center gap-3">
            <span
              className="material-symbols-outlined shrink-0 text-[30px] leading-none text-[#2460DB] md:text-[34px]"
              style={{ fontVariationSettings: "'wght' 500" }}
              aria-hidden="true"
            >
              grid_view
            </span>
            <h1 className="text-balance text-[28px] font-bold leading-tight text-ink md:text-[34px]">
              Categorías
            </h1>
          </div>
          <p className="mt-1 pl-[42px] text-[15px] leading-snug text-ink-secondary md:pl-[46px] md:text-base">
            Encuentra tu uniforme ideal
          </p>
        </header>

        {directory.length === 0 ? (
          <div className="py-20 text-center text-ink-muted">
            No hay categorías disponibles.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            {directory.map((entry, index) => (
              <CategoryCard
                key={entry.slug}
                index={index}
                href={`/categories/${entry.slug}`}
                category={{
                  id: entry.slug,
                  name: entry.name,
                  image_url: entry.imageUrl,
                }}
              />
            ))}
          </div>
        )}
      </main>

      <BottomNav />
      <InquiryPanel />
    </div>
  );
}
