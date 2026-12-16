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

      <main className="mx-auto max-w-[1200px] px-4 pb-10 pt-8 md:px-6 md:pt-10">
        <header className="mb-8 md:mb-10">
          <h1 className="text-balance text-3xl font-semibold leading-tight text-ink md:text-4xl">
            Categorías
          </h1>
          <p className="mt-3 max-w-[54ch] text-pretty text-sm leading-relaxed text-ink-secondary md:text-base">
            Elige el tipo de prenda que buscas. Cada categoría tiene su propio catálogo y filtros.
          </p>
        </header>

        {directory.length === 0 ? (
          <div className="py-20 text-center text-ink-muted">
            No hay categorías disponibles.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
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
