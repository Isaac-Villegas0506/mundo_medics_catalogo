/**
 * Bordado personalizado — catálogo de ubicaciones y cálculo del adicional.
 *
 * REGLA COMERCIAL (confirmada por el dueño):
 *   Se cobra un precio FIJO por PRENDA que lleva bordado, sin importar cuántas
 *   ubicaciones elija el cliente. Elegir pecho + espalda NO duplica el precio.
 *
 * El precio vive en `settings.embroidery_price` para poder cambiarlo desde el
 * administrador sin tocar código.
 */

/** Ubicaciones disponibles, en el orden en que se muestran al cliente. */
export const EMBROIDERY_LOCATIONS = [
  { id: 'chest-left', label: 'Pecho izquierdo', view: 'front' },
  { id: 'chest-right', label: 'Pecho derecho', view: 'front' },
  { id: 'front-center', label: 'Parte frontal central', view: 'front' },
  { id: 'sleeve-left', label: 'Manga izquierda', view: 'front' },
  { id: 'sleeve-right', label: 'Manga derecha', view: 'front' },
  { id: 'side-left', label: 'Costado izquierdo', view: 'front' },
  { id: 'side-right', label: 'Costado derecho', view: 'front' },
  { id: 'back', label: 'Espalda', view: 'back' },
] as const;

export type EmbroideryLocationId = (typeof EMBROIDERY_LOCATIONS)[number]['id'];

/** Precio por defecto si la base no responde. Debe coincidir con la migración. */
export const DEFAULT_EMBROIDERY_PRICE = 5;

/**
 * Precio del bordado para una prenda.
 *
 * Devuelve 0 si el cliente no eligió ninguna ubicación: el bordado NO se cobra
 * automáticamente. Si eligió una o varias, devuelve el precio unitario UNA vez.
 */
export function embroideryCharge(
  selectedLocations: readonly string[],
  unitPrice: number
): number {
  if (!selectedLocations || selectedLocations.length === 0) return 0;
  return Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
}

/** Formatea un monto en soles peruanos. */
export function formatSoles(amount: number): string {
  return `S/ ${amount.toFixed(2)}`;
}

/** Etiquetas legibles de las ubicaciones elegidas, para el mensaje de consulta. */
export function locationLabels(selectedLocations: readonly string[]): string[] {
  const labels: string[] = [];
  for (const id of selectedLocations) {
    const found = EMBROIDERY_LOCATIONS.find((l) => l.id === id);
    if (found) labels.push(found.label);
  }
  return labels;
}
