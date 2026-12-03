/**
 * limaDate — utilidades de fecha en zona horaria America/Lima (UTC-5)
 *
 * Usando Intl.DateTimeFormat para evitar dependencias externas.
 * Compatible con Node.js 18+ y navegadores modernos.
 */

/** Retorna la fecha actual en Lima como string 'YYYY-MM-DD'. */
export function getLimaToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Genera un array de los últimos N días en Lima (orden ascendente).
 * @param days - Cantidad de días hacia atrás (por defecto 14)
 */
export function getLimaLastDays(days = 14): string[] {
  const result: string[] = [];
  // Obtener medianoche de hoy en Lima
  const todayStr = getLimaToday();
  const todayLima = new Date(`${todayStr}T00:00:00-05:00`);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(todayLima.getTime() - i * 86_400_000);
    result.push(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d)
    );
  }
  return result;
}
