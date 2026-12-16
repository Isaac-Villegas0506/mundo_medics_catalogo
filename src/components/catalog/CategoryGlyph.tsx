/**
 * Iconos lineales de las categorías de prenda (Fase 14).
 *
 * Los cuatro comparten el mismo lenguaje visual: trazo 1.8, extremos y uniones
 * redondeados, sin relleno, viewBox 24×24. Se usan en el panel «Categorías»
 * del catálogo. No dependen de fuentes ni de peticiones externas.
 */
import * as React from 'react';

export type CategoryGlyphName = 'casaca' | 'buzo' | 'chaqueta' | 'pantalon';

const GLYPHS: Record<CategoryGlyphName, React.ReactNode> = {
  // Casaca médica: manga corta, cuello en V y abertura central.
  casaca: (
    <>
      <path d="M8.5 3.5 5 5 2.5 9.5l3.5 2 1.5-1.5V20.5h9V10l1.5 1.5 3.5-2L19 5l-3.5-1.5" />
      <path d="M8.5 3.5 12 8l3.5-4.5" />
      <path d="M12 8v12.5" />
    </>
  ),
  // Buzo: sudadera con capucha y mangas largas.
  buzo: (
    <>
      <path d="M9 5C9 3.2 10.3 2.2 12 2.2s3 1 3 2.8" />
      <path d="M9 5 5.5 6.2 3 10.5l3 1.8V20.5h12V12.3l3-1.8-2.5-4.3L15 5" />
      <path d="M9 5c0 1.9 1.3 3 3 3s3-1.1 3-3" />
      <path d="M12 8v4" />
    </>
  ),
  // Chaqueta: cuello, mangas largas, cremallera y bolsillos.
  chaqueta: (
    <>
      <path d="M9 3.5 5 5.5 2.5 10l3 1.6V20.5h13V11.6l3-1.6L19 5.5l-4-2" />
      <path d="M9 3.5 12 7l3-3.5" />
      <path d="M12 7v13.5" />
      <path d="M9.5 13h1.5M13 13h1.5" />
    </>
  ),
  // Pantalón: cintura y dos piernas.
  pantalon: (
    <>
      <path d="M7 3h10l1 18h-4l-2-9-2 9H6L7 3Z" />
      <path d="M7 7h10" />
    </>
  ),
};

const NAME_TO_GLYPH: Record<string, CategoryGlyphName> = {
  Casaca: 'casaca',
  Casacas: 'casaca',
  Buzo: 'buzo',
  Buzos: 'buzo',
  Chaqueta: 'chaqueta',
  Chaquetas: 'chaqueta',
  Pantalón: 'pantalon',
  Pantalon: 'pantalon',
  Pantalones: 'pantalon',
};

/** Categorías sin glifo propio (p. ej. «Scrub») usan la casaca médica. */
const FALLBACK_GLYPH: CategoryGlyphName = 'casaca';

export function getCategoryGlyph(name: string): CategoryGlyphName {
  return NAME_TO_GLYPH[name] ?? FALLBACK_GLYPH;
}

export function CategoryGlyph({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const glyph = getCategoryGlyph(name);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {GLYPHS[glyph]}
    </svg>
  );
}
