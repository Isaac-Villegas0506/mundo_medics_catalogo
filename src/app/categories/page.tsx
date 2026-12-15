import type { Metadata } from 'next';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import CategoryCard from '@/components/ui/CategoryCard';
import InquiryPanel from '@/components/ui/InquiryPanel';
import { getCachedCategoriesWithImages, getCachedSettings } from '@/utils/catalogData';
import SettingsHydrator from '@/components/SettingsHydrator';

export const metadata: Metadata = {
  title: 'Colecciones | Mundo Medics',
  description:
    'Explora las colecciones de indumentaria médica de Mundo Medics. Consulta cada categoría y pide por WhatsApp.',
  alternates: { canonical: '/categories' },
};

export const revalidate = 60;

export default async function CategoriesPage() {
  const [categoriesRes, settingsRes] = await Promise.allSettled([
    getCachedCategoriesWithImages(),
    getCachedSettings(),
  ]);

  const categories = categoriesRes.status === 'fulfilled' ? categoriesRes.value : [];
  const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased pb-nav">
      <SettingsHydrator settings={settings} />
      <TopAppBar />

      <main className="mx-auto max-w-[1200px] px-4 pb-10 pt-8 md:px-6 md:pt-10">
        <header className="mb-8 md:mb-10">
          <h1 className="text-balance text-3xl font-semibold leading-tight text-ink md:text-4xl">
            Colecciones
          </h1>
          <p className="mt-3 max-w-[54ch] text-pretty text-sm leading-relaxed text-ink-secondary md:text-base">
            Indumentaria médica organizada por tipo de prenda. Entra en una
            colección y guarda tus favoritas para consultarlas juntas.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
          {categories.length === 0 ? (
            <div className="col-span-2 py-20 text-center text-ink-muted md:col-span-3 lg:col-span-4">
              No hay categorías disponibles.
            </div>
          ) : (
            categories.map((cat, i) => (
              <CategoryCard key={cat.id} category={cat} index={i} />
            ))
          )}
        </div>
      </main>

      <BottomNav />
      <InquiryPanel />
    </div>
  );
}
