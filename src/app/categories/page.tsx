import type { Metadata } from 'next';
import TopAppBar from '@/components/navigation/TopAppBar';
import BottomNav from '@/components/navigation/BottomNav';
import CategoryCard from '@/components/ui/CategoryCard';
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
    <div className="bg-[#f8f8f6] text-[#1a1a1a] pb-nav min-h-screen font-sans antialiased">
      <SettingsHydrator settings={settings} />
      <TopAppBar />

      <main className="pt-6 px-5 max-w-[1200px] mx-auto pb-8">
        <h1 className="text-[26px] font-semibold tracking-tight mb-6 text-[#1a1a1a]">Colecciones</h1>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {categories.length === 0 ? (
            <div className="col-span-2 md:col-span-3 lg:col-span-4 text-center py-20 text-[#888]">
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
    </div>
  );
}
