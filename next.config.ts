import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  // Evita que Turbopack escanee lockfiles fuera de este proyecto.
  turbopack: {
    root: process.cwd(),
  },
  images: {
    /* El orden importa: Next sirve el primer formato que el navegador acepte.
       AVIF comprime mejor pero suaviza el detalle fino (el hilo del bordado),
       así que WebP va primero. AVIF queda como respaldo para navegadores que
       no acepten WebP. */
    formats: ["image/webp", "image/avif"],
    // Calidad alta para el logo (lineas finas) y la foto principal del producto.
    qualities: [75, 90],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "whsonrlkbmnudwmxpfii.supabase.co",
      },
      {
        // Fase 11: las imágenes nuevas se sirven desde ImageKit.
        protocol: "https",
        hostname: "ik.imagekit.io",
      },
      {
        // Se mantiene para las imágenes antiguas que aún viven en Cloudinary.
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        // Fase 6: foto por defecto del modal de ubicación (Ajustes → mapa).
        // Si el dueño configura su propia URL, también debe ser https pública.
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Subconjunto local de iconos con caché inmutable a largo plazo.
        source: "/fonts/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
