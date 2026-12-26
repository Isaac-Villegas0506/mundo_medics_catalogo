import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import PageViewTracker from "@/components/PageViewTracker";
import PushNotificationsRoot from "@/components/PushNotificationsRoot";

const inter = Inter({ subsets: ["latin"], display: "swap" });

/* Fase 21 — SEO: `metadataBase` es obligatorio para que las URLs relativas de
   `alternates.canonical` se resuelvan a absolutas.
   PageSpeed reportaba: «El documento no tiene un atributo rel=canonical válido
   — No es una URL absoluta (/)». Con esto, `canonical: '/'` pasa a ser
   `https://mundo-medics-catalogo.vercel.app/`.

   Se toma de NEXT_PUBLIC_SITE_URL y se cae a la URL de producción si falta,
   para que el canonical nunca quede vacío. */
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://mundo-medics-catalogo.vercel.app";

const SUPABASE_ORIGIN = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
      : "https://whsonrlkbmnudwmxpfii.supabase.co";
  } catch {
    return "https://whsonrlkbmnudwmxpfii.supabase.co";
  }
})();

/* Imagen de vista previa al compartir el enlace (WhatsApp, Facebook, X…).
   1200×630, JPEG de ~34 KB: muy por debajo del límite de 600 KB que piden
   las redes y que WhatsApp no recorta. Se sirve desde /public, así que no
   depende de ninguna función en el servidor. */
const OG_IMAGE = {
  url: "/og-catalogo.jpg",
  width: 1200,
  height: 630,
  alt: "Mundo Medic's — Catálogo virtual de uniformes médicos en Chiclayo",
};

const DEFAULT_TITLE = "Uniformes médicos en Chiclayo | Mundo Medic's";
const DEFAULT_DESCRIPTION =
  "Tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología, batas y ropa profesional para estudiantes y profesionales del sector salud.";

/* Vista previa al compartir: invita a explorar el catálogo virtual. */
const OG_TITLE = "Mundo Medic's | Catálogo de Uniformes Médicos en Chiclayo";
const OG_DESCRIPTION =
  "Explora nuestro catálogo virtual de uniformes médicos en Chiclayo. Descubre scrubs, uniformes de medicina, enfermería, psicología y ropa profesional para el área de salud. ¡Encuentra tu modelo ideal!";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s",
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: "Mundo Medic's",
  openGraph: {
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    siteName: "Mundo Medic's",
    locale: "es_PE",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: OG_TITLE,
    description: OG_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

// R13: viewport-fit=cover para que las barras respeten el notch/barra de gestos.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Fase 6: la fuente de iconos se descubre tarde porque está referenciada
            desde el CSS. Precargarla evita el retraso en el primer pintado de
            iconos (Lighthouse: "Font display, est savings 340 ms").
            `font-display: block` se mantiene a propósito: con `swap` se vería el
            texto de la ligadura ("menu", "search") mientras carga. */}
        <link
          rel="preload"
          href="/fonts/material-symbols-subset.woff2?v=7"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />

        {/* Fase 21 — PageSpeed: «No hay orígenes con los que se haya
            establecido conexión previamente».

            Las imágenes de producto viven en Supabase Storage y ImageKit. Abrir
            la conexión (DNS + TLS) antes de que el navegador descubra la primera
            <img> ahorra parte de la latencia del LCP.

            `dns-prefetch` se deja como respaldo para navegadores sin preconnect. */}
        <link rel="preconnect" href={SUPABASE_ORIGIN} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={SUPABASE_ORIGIN} />
        <link rel="preconnect" href="https://ik.imagekit.io" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://ik.imagekit.io" />
      </head>
      <body className={`${inter.className} min-h-screen bg-background`} suppressHydrationWarning>
        {/* Fase 10: se retiró <MotionProvider> del layout raíz.
            Era lo que obligaba a cargar framer-motion (~227 KB) en la primera
            visita de cualquier página pública. Ahora el sitio público usa
            animaciones CSS (globals.css) y `prefers-reduced-motion` se respeta
            con la regla @media correspondiente, sin JavaScript.
            El panel de administración sí lo conserva, pero cargado bajo demanda. */}
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          {/* Fase 33 / Fase 2: registra las visitas de la tienda pública de forma
              diferida y sin arrastrar el SDK completo de Supabase al bundle inicial. */}
          <PageViewTracker />
          <PushNotificationsRoot />
          {children}
        </ThemeProvider>
        {/* Fase 9 (4.5): Vercel Web Analytics.
            Sólo recoge rutas visitadas y métricas agregadas; no usa cookies de
            seguimiento ni datos personales.

            Se monta ÚNICAMENTE en Vercel. El script vive en /_vercel/insights/,
            que no existe en local: montarlo siempre provocaba un 404 y un error
            de MIME type en la consola. Vercel define VERCEL=1 automáticamente. */}
        {process.env.VERCEL === '1' && <Analytics />}
        {/* Vercel Speed Insights (Core Web Vitals: LCP, INP, CLS).
            Igual que Analytics, sólo en Vercel: el script vive en
            /_vercel/speed-insights/ y en local daría 404. */}
        {process.env.VERCEL === '1' && <SpeedInsights />}
      </body>
    </html>
  );
}
