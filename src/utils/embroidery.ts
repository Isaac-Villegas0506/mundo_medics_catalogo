/**
 * Bordado personalizado — catálogo de ubicaciones y cálculo del adicional.
 *
 * REGLA COMERCIAL (Fase 47):
 *   Se cobra un precio FIJO por CADA UBICACIÓN de bordado elegida. Elegir pecho
 *   + espalda suma dos veces el precio unitario (S/ 5 + S/ 5 = S/ 10).
 *
 * El precio unitario vive en `settings.embroidery_price` para poder cambiarlo
 * desde el administrador sin tocar código.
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
 * Devuelve 0 si el cliente no eligió ninguna ubicación. Si eligió una o varias,
 * cobra el precio unitario POR CADA UNA: `ubicaciones × precio`.
 */
export function embroideryCharge(
  selectedLocations: readonly string[],
  unitPrice: number
): number {
  if (!selectedLocations || selectedLocations.length === 0) return 0;
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return 0;
  return unitPrice * selectedLocations.length;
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
