import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Guardados | Mundo Medics',
  description: 'Los productos de Mundo Medics que has guardado en este dispositivo.',
  robots: { index: false, follow: true },
};

export default function FavoritesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
