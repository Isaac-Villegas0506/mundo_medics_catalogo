import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Iniciar sesión | Mundo Medics',
  robots: { index: false, follow: false, nocache: true },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
