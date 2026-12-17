export const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];

/* Extensiones aceptadas, como respaldo cuando el navegador no informa el MIME.
   En Windows ocurre con archivos .webp: `file.type` llega vacío y el archivo
   se rechazaba como «formato desconocido» aunque fuera válido. */
const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];

/** Tipo MIME normalizado del archivo, o '' si no se puede determinar. */
export function resolveImageType(file: File): string {
  if (file.type && ALLOWED_IMAGE_TYPES.includes(file.type)) return file.type;
  const name = (file.name || '').toLowerCase();
  const ext = name.slice(name.lastIndexOf('.'));
  if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) return file.type || '';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/avif';
}

/**
 * Valida una imagen antes de subirla. Devuelve un mensaje de error legible
 * o `null` si el archivo es válido (hallazgo S6).
 */
export function validateImageFile(file: File): string | null {
  const type = resolveImageType(file);
  if (!ALLOWED_IMAGE_TYPES.includes(type)) {
    return `Formato no permitido (${file.type || 'desconocido'}). Usa JPG, PNG, WebP o AVIF.`;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return `La imagen supera el límite de 5 MB (${(file.size / 1024 / 1024).toFixed(1)} MB).`;
  }
  return null;
}
