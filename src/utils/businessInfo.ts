/**
 * Datos comerciales reales de Mundo Medic's.
 *
 * Fuente única para el nombre, la dirección, el teléfono, el horario y la
 * ubicación. Se usan en los datos estructurados (JSON-LD), en el footer y en
 * cualquier texto que hable del negocio, para que el NAP (nombre-dirección-
 * teléfono) sea idéntico en toda la web y coincida con el perfil de Google
 * Maps.
 *
 * Datos tomados del perfil público de Google Maps (Mundo Medic's, Vicente de
 * la Vega 667, Chiclayo 14001) el 2026-12-16. Si cambian en Maps, se cambian
 * aquí.
 */

export const BUSINESS = {
  name: "Mundo Medic's",
  /** Nombre completo con el que se presenta la tienda. */
  fullName: "Mundo Medic's – Uniformes Médicos",
  street: 'Vicente de la Vega 667',
  district: 'Chiclayo',
  region: 'Lambayeque',
  postalCode: '14001',
  country: 'PE',
  city: 'Chiclayo',
  /** Teléfono tal como aparece en Google Maps. */
  phoneDisplay: '972 991 420',
  /** Mismo número en formato internacional (E.164) para los datos estructurados. */
  phoneE164: '+51972991420',
  /** Coordenadas del perfil de Google Maps. */
  latitude: -6.7703213,
  longitude: -79.8406016,
  /** Enlace corto del perfil de Google Maps. */
  mapsUrl: 'https://maps.app.goo.gl/z9NJ8pm4KaYnhNyf7',
  /** Enlace para abrir la ruta en Google Maps. */
  directionsUrl: 'https://maps.app.goo.gl/JrarNbhXbzymAcZDA',
  /**
   * Horario de atención (Google Maps): lunes a sábado de 9:00 a 20:00,
   * domingo cerrado.
   */
  openingHours: [
    { days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '09:00', closes: '20:00' },
  ],
  /** Categoría principal del negocio en Google Maps. */
  category: 'Tienda de uniformes',
  /** Descripción comercial para Google Maps y el pie de página. */
  description:
    "Mundo Medic's es una tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología, batas y ropa profesional para estudiantes de universidades e institutos y profesionales del sector salud. Atención personalizada por WhatsApp.",
} as const;

/** Dirección en una línea, tal como se muestra en Google Maps. */
export const BUSINESS_ADDRESS_LINE = `${BUSINESS.street}, ${BUSINESS.district} ${BUSINESS.postalCode}`;

/** URL pública del sitio, sin barra final. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://mundo-medics-catalogo.vercel.app').replace(/\/+$/, '');
}

/**
 * Datos estructurados de negocio local (schema.org Store / LocalBusiness).
 * Se emiten en la portada para que Google relacione la web con el perfil de
 * Google Maps: mismo nombre, dirección, teléfono, horario y coordenadas.
 */
export function localBusinessJsonLd(overrides?: {
  description?: string;
  phone?: string;
  street?: string;
  hours?: string;
  mapsUrl?: string;
}) {
  const base = siteUrl();
  const description = overrides?.description?.trim() || BUSINESS.description;
  const phone = overrides?.phone?.trim() || BUSINESS.phoneE164;
  const street = overrides?.street?.trim() || BUSINESS.street;
  const mapsUrl = overrides?.mapsUrl?.trim() || BUSINESS.mapsUrl;

  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    '@id': `${base}/#store`,
    name: BUSINESS.name,
    alternateName: BUSINESS.fullName,
    description,
    url: base,
    image: `${base}/og-catalogo.jpg`,
    logo: `${base}/logo-mundo-medics.webp`,
    telephone: phone,
    priceRange: 'S/',
    currenciesAccepted: 'PEN',
    address: {
      '@type': 'PostalAddress',
      streetAddress: street,
      addressLocality: BUSINESS.district,
      addressRegion: BUSINESS.region,
      postalCode: BUSINESS.postalCode,
      addressCountry: BUSINESS.country,
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: BUSINESS.latitude,
      longitude: BUSINESS.longitude,
    },
    hasMap: mapsUrl,
    openingHoursSpecification: BUSINESS.openingHours.map((slot) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: slot.days,
      opens: slot.opens,
      closes: slot.closes,
    })),
    areaServed: {
      '@type': 'City',
      name: 'Chiclayo',
    },
    sameAs: [mapsUrl],
  };
}

/**
 * Lee los ajustes SEO/comerciales guardados en `settings` y los mezcla con los
 * valores por defecto. Así el admin puede cambiar título, descripción,
 * dirección y teléfono sin tocar código.
 */
export function resolveSeo(settings: Record<string, string> | null | undefined) {
  const s = settings || {};
  return {
    homeTitle: s.seo_home_title?.trim() || "Uniformes médicos en Chiclayo | Mundo Medic's",
    homeDescription:
      s.seo_home_description?.trim() ||
      "Tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología, batas y ropa profesional para estudiantes y profesionales del sector salud. Consulta por WhatsApp.",
    businessDescription: s.business_description?.trim() || BUSINESS.description,
    businessPhone: s.business_phone?.trim() || BUSINESS.phoneE164,
    businessStreet: s.business_street?.trim() || BUSINESS.street,
    businessHours: s.business_hours?.trim() || 'Lunes a sábado, 9:00 a.m. – 8:00 p.m. · Domingo cerrado',
    mapsUrl: s.map_directions_url?.trim() || BUSINESS.mapsUrl,
  };
}
