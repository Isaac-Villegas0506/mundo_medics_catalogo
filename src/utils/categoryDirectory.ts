/**
 * Directorio de categorías de prendas.
 *
 * Los diez accesos principales son fijos (aunque todavía no tengan productos)
 * para que la pestaña Categorías funcione como directorio. Las categorías de la
 * tabla `categories` que no coincidan con ninguno de estos accesos se añaden
 * automáticamente al final, sin duplicarlas.
 *
 * `aliases` contiene los nombres reales de `products.category` que alimentan
 * cada tarjeta. Así «Chaqueta» (valor guardado en la base) se muestra como
 * «Chaquetas», y «Scrub» como «Scrubs médicos», sin renombrar datos.
 */

export interface CategoryDirectoryDbItem {
  id: string;
  name: string;
  /** Foto propia de la categoría (la sube el administrador). */
  image_url?: string | null;
  /** Imagen del producto elegido como portada en el panel. */
  featured_image_url?: string | null;
}

export interface CategoryDirectoryEntry {
  slug: string;
  /** Nombre visible en la tarjeta del directorio. */
  name: string;
  /** Título de la pantalla de catálogo de la categoría. */
  title: string;
  /** Valores de `products.category` que pertenecen a esta categoría. */
  aliases: string[];
  imageUrl: string | null;
  /** Las categorías iniciales pedidas para el directorio. */
  isPrimary: boolean;
}

export const PRIMARY_CATEGORY_ENTRIES: CategoryDirectoryEntry[] = [
  {
    slug: 'scrubs-medicos',
    name: 'Scrub médico',
    title: 'Scrubs médicos',
    aliases: ['Scrub', 'Scrubs', 'Scrub médico', 'Scrub medico', 'Scrubs médicos', 'Scrubs medicos'],
    imageUrl: '/categories/scrubs-medicos-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'camisas-medicas',
    name: 'Camisas médicas',
    title: 'Camisas médicas',
    aliases: ['Camisa', 'Camisas', 'Camisa médica', 'Camisa medica', 'Camisas médicas', 'Camisas medicas'],
    imageUrl: '/categories/camisas-medicas-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'pantalones-medicos',
    name: 'Pantalones médicos',
    title: 'Pantalones médicos',
    aliases: ['Pantalón', 'Pantalon', 'Pantalones', 'Pantalón médico', 'Pantalon medico', 'Pantalones médicos', 'Pantalones medicos'],
    imageUrl: '/categories/pantalones-medicos-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'casacas',
    name: 'Casacas',
    title: 'Casacas',
    aliases: ['Casaca', 'Casacas'],
    imageUrl: '/categories/casacas-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'chaquetas',
    name: 'Chaquetas',
    title: 'Chaquetas',
    aliases: ['Chaqueta', 'Chaquetas'],
    imageUrl: '/categories/chaquetas-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'buzos',
    name: 'Buzos',
    title: 'Buzos',
    aliases: ['Buzo', 'Buzos'],
    imageUrl: '/categories/buzos-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'gorros-medicos',
    name: 'Gorros médicos',
    title: 'Gorros médicos',
    aliases: ['Gorro', 'Gorros', 'Gorro médico', 'Gorro medico', 'Gorros médicos', 'Gorros medicos'],
    imageUrl: '/categories/gorros-medicos-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'uniformes-completos',
    name: 'Uniformes completos',
    title: 'Uniformes completos',
    aliases: ['Uniforme', 'Uniformes', 'Uniforme completo', 'Uniformes completos'],
    imageUrl: '/categories/uniformes-completos-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'mascarillas',
    name: 'Mascarillas',
    title: 'Mascarillas',
    aliases: ['Mascarilla', 'Mascarillas'],
    imageUrl: '/categories/mascarillas-v2.webp',
    isPrimary: true,
  },
  {
    slug: 'otros',
    name: 'Otros',
    title: 'Otros',
    aliases: ['Otro', 'Otros', 'Accesorios', 'Accesorio', 'Otros accesorios'],
    imageUrl: '/categories/otros-v2.webp',
    isPrimary: true,
  },
];

/** Normaliza un nombre para comparar sin importar mayúsculas ni tildes. */
export function normalizeCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function slugifyCategoryName(name: string): string {
  const slug = normalizeCategoryName(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'categoria';
}

/**
 * Une los accesos principales con las categorías reales de la base.
 * Las categorías existentes que ya están representadas por un alias no se
 * repiten; las que no coinciden se añaden al final con su propia tarjeta.
 */
export function buildCategoryDirectory(
  dbCategories: CategoryDirectoryDbItem[]
): CategoryDirectoryEntry[] {
  /* Solo se muestran las categorías que EXISTEN en la base. Los accesos
     principales sirven para darles nombre, título, alias e imagen bonitos,
     pero una categoría sin fila en `categories` no se pinta: antes el
     directorio enseñaba diez tarjetas fijas aunque solo hubiera cuatro
     categorías reales. */
  const entries: CategoryDirectoryEntry[] = [];
  const usedSlugs = new Set<string>();

  for (const category of dbCategories) {
    const normalized = normalizeCategoryName(category.name);
    const primary = PRIMARY_CATEGORY_ENTRIES.find((entry) =>
      entry.aliases.some((alias) => normalizeCategoryName(alias) === normalized)
    );

    /* Prioridad de la portada: la foto que subió el administrador, luego la
       imagen del producto que eligió como portada y, solo si no hay ninguna,
       la imagen estática del directorio. */
    const adminImage = category.image_url || category.featured_image_url || null;

    if (primary) {
      if (usedSlugs.has(primary.slug)) continue;
      usedSlugs.add(primary.slug);
      entries.push({ ...primary, imageUrl: adminImage ?? primary.imageUrl ?? null });
      continue;
    }

    const baseSlug = slugifyCategoryName(category.name);
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);

    entries.push({
      slug,
      name: category.name,
      title: category.name,
      aliases: [category.name],
      imageUrl: adminImage,
      isPrimary: false,
    });
  }

  return entries;
}

export function findCategoryEntry(
  slug: string,
  dbCategories: CategoryDirectoryDbItem[]
): CategoryDirectoryEntry | undefined {
  return buildCategoryDirectory(dbCategories).find((entry) => entry.slug === slug);
}

/** ¿El valor de `products.category` pertenece a esta categoría del directorio? */
export function matchesCategoryValue(entry: CategoryDirectoryEntry, categoryValue: string): boolean {
  const normalized = normalizeCategoryName(categoryValue);
  return entry.aliases.some((alias) => normalizeCategoryName(alias) === normalized);
}
