# PLAN DE MEJORAS — Catálogo Rosedu

Fecha: 2026-12-03
Rama: `renovacion-integral`
Base: `ee61f50`

---

## 1. Auditoría del estado actual

### 1.1 Stack y estructura

- Next.js **16.2.9** (App Router), React, TypeScript, Tailwind.
- Backend: **Supabase** (Postgres + RLS). Migraciones `001` a `010` en
  `supabase/migrations/`.
- Imágenes: **ImageKit** (`ik.imagekit.io/vy0hnlrix`). Cloudinary quedó solo para
  imágenes antiguas.
- Rutas: `(catalog)`, `categories`, `favorites`, `product`, `login`, `admin/*`,
  `api/imagekit/auth`, `api/og`.

### 1.2 Hallazgo crítico: no existe carrito ni pedidos

La instrucción habla de "carrito o resumen del pedido" y de "información que
recibe el administrador". **Eso no existe en el proyecto.** No hay tabla `orders`,
no hay checkout, no hay carrito.

Lo que sí existe: `InquiryPanel` (`src/components/ui/InquiryPanel.tsx`) — una lista
de consulta que el visitante arma y que se envía por **WhatsApp** con
`buildWhatsappUrl()` / `buildInquiryMessage()` (`src/utils/inquiryList.ts`,
`src/utils/whatsapp.ts`).

**Consecuencia para el diseño:** el precio del bordado no se suma a un total de
carrito, porque no hay carrito. Se suma al **mensaje de consulta** y se muestra en
la ficha del producto. Crear un carrito real es un proyecto aparte y no está en
esta instrucción.

### 1.3 Modelo de datos actual

`products`: `id, name, color_name, color_hex_codes[], image_url, action_text,
description, care_instructions, material, category (text libre), sizes[], status,
tags[], internal_code, gallery[], is_featured, order_index,
customization_options[], is_set, included_products jsonb, created_at`.

`categories`: `id, name, icon, order_index, featured_product_id, created_at`.
Sin `kind`, sin `logo`, sin `description`, sin `is_active`.

`settings`: `id, key varchar(255) UNIQUE, value text, created_at`.
Claves en uso: `whatsapp_number`, `map_photo_url`.

**No existen** tablas de universidades ni de carreras.

### 1.4 Inventario real del PDF `Rosedu catalogo uniformes.pdf`

16 páginas, **todas escaneadas** (sin capa de texto). Leídas como imagen y
transcritas. Portada con 8 categorías; luego 15 fichas técnicas:

**Ciencias de la Salud**

| # | Ficha | Pág. |
|---|---|---|
| 1 | Enfermería | 2 |
| 2 | Farmacia y Bioquímica | 3 |
| 3 | Nutrición y Dietética | 4 |
| 4 | Obstetricia | 5 |
| 5 | Terapia Física | 6 |
| 6 | Tecnología Médica en Laboratorio Clínico y Anatomía Patológica | 7 |
| 7 | Odontología | 8 |
| 8 | Guardapolvo Industrial | 9 |
| 8 | Guardapolvo Drill (variante) | 10 |

**Educación**

| # | Ficha | Pág. |
|---|---|---|
| 1 | Uniforme de Educación Primaria | 11 |
| 2 | Polo Educación Primaria | 12 |
| 3 | Uniforme de Educación Inicial | 13 |
| 4 | Polo Educación Inicial | 14 |
| 5 | Uniforme Mandil Educación Inicial | 15 |
| 6 | Uniforme Scrub Psicología | 16 |

Cada ficha trae: tipo de prenda, tela, gramaje, tallas, colores con código hex y
especificación de bordado. **No trae precios.** No se inventará ninguno.

### 1.5 Problemas encontrados (con causa verificada)

| # | Problema | Causa real | Archivo |
|---|---|---|---|
| P1 | La primera imagen aparece duplicada | `image_url` se deriva de `gallery[0]`, y el dedup solo compara contra `image_url`, no dentro de `gallery` | `admin/products/[id]/page.tsx:305`, `hooks/useProductDetails.ts:99-108` |
| P2 | Pérdida de calidad en el catálogo | `ProductCard` no pasa `quality`, usa el default 75; la ficha sí usa 90. AVIF primero agrava el detalle fino | `components/ui/ProductCard.tsx:93`, `next.config.ts:25` |
| P3 | `imageKitUrl()` no se usa | Función de transformación definida y jamás invocada | `utils/imagekit.ts:64` |
| P4 | No hay precio de bordado configurable | `customization_options` es texto libre sin precio | esquema |
| P5 | No hay universidades ni carreras | Tablas inexistentes | esquema |
| P6 | `category` es texto libre | Sin FK, sin jerarquía | esquema |
| P7 | No hay banner de cabecera | No existe componente ni clave de settings | — |

### 1.6 Corrección a la instrucción

La Fase 7 dice "actualmente utilizamos Cloudinary". **Ya no.** La migración a
ImageKit se hizo en la Fase 11 del proyecto (`docs/REPORTE_FASE11_IMAGEKIT.md`).
Cloudinary solo sirve imágenes antiguas. Por tanto: no hay nada que migrar, y el
problema de calidad **no es del proveedor**. Se corrige en el frontend.

---

## 2. Cambios de base de datos

Migración nueva: `supabase/migrations/011_rosedu_mejoras.sql`

```sql
-- Precio del bordado (configurable)
INSERT INTO settings (key, value) VALUES ('embroidery_price', '5.00')
  ON CONFLICT (key) DO NOTHING;

-- Banner superior
INSERT INTO settings (key, value) VALUES ('banner_enabled', 'false')
  ON CONFLICT (key) DO NOTHING;
INSERT INTO settings (key, value) VALUES ('banner_text', '')
  ON CONFLICT (key) DO NOTHING;

-- Público objetivo (clasificación real, no etiqueta)
ALTER TABLE products ADD COLUMN IF NOT EXISTS audience text
  CHECK (audience IN ('Hombre','Mujer','Unisex'));

-- Bordado
ALTER TABLE products ADD COLUMN IF NOT EXISTS embroidery_enabled boolean DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS embroidery_reference_images text[] DEFAULT '{}';

-- Universidades
CREATE TABLE IF NOT EXISTS universities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  short_name text,
  logo_url text,
  description text,
  is_active boolean DEFAULT true,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Carreras
CREATE TABLE IF NOT EXISTS careers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  university_id uuid REFERENCES universities(id) ON DELETE CASCADE,
  is_active boolean DEFAULT true,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Relaciones producto <-> universidad / carrera
ALTER TABLE products ADD COLUMN IF NOT EXISTS university_id uuid
  REFERENCES universities(id) ON DELETE SET NULL;
ALTER TABLE products ADD COLUMN IF NOT EXISTS career_ids uuid[] DEFAULT '{}';
```

Todas las operaciones son aditivas (`ADD COLUMN IF NOT EXISTS`,
`CREATE TABLE IF NOT EXISTS`, `ON CONFLICT DO NOTHING`). Ningún producto existente
se modifica ni se borra.

**Nota:** `careers.university_id` es nullable a propósito: permite carreras
genéricas (Enfermería sin universidad) para productos de uso general.

---

## 3. Cambios de backend

- `utils/settings.ts`: lector de `embroidery_price` y del banner, con caché.
- `utils/embroidery.ts`: catálogo de ubicaciones, cálculo del adicional
  (**por prenda, no por ubicación**).
- `utils/inquiryList.ts`: el mensaje de consulta incluye bordado y su costo.
- Validación en guardado de producto: `audience` dentro del enum, `career_ids`
  deben existir, `embroidery_price` numérico positivo.

---

## 4. Cambios de frontend

| Fase | Componente | Acción |
|---|---|---|
| 6 | `useProductDetails.ts` | Dedup real con `Set` sobre el arreglo final |
| 6 | `admin/products/[id]/page.tsx` | Dedup al guardar; `image_url` desde galería limpia |
| 7 | `ProductCard.tsx` | `quality={90}` + `sizes` afinado |
| 7 | `next.config.ts` | WebP antes que AVIF para producto |
| 1 | `EmbroiderySelector.tsx` (nuevo) | Esquema frontal/posterior con 8 zonas |
| 1 | `ProductDetailClient.tsx` | Precio de bordado + selector |
| 2 | `ProductMediaSection.tsx` | Sección "Bordado personalizado" |
| 2 | `ProductGallery.tsx` | Marco + etiqueta BORDADO PERSONALIZADO |
| 3 | `admin/universities/` (nuevo) | CRUD universidades y carreras |
| 3 | `CatalogClient.tsx` | Filtros por universidad y carrera |
| 5 | `admin/products/[id]/page.tsx` | Formulario en 9 secciones |
| 8 | `TopBanner.tsx` (nuevo) | Franja informativa |
| 9 | `components/admin/ui/` (nuevo) | Sistema de diseño unificado |

---

## 5. Orden de implementación

1. **P1 y P2** — los dos defectos que el dueño ya ve. Bajo riesgo, alto impacto.
2. **Fase 1** — precio de bordado configurable + ubicaciones.
3. **Fase 2** — imágenes de referencia con marco.
4. **Fase 8** — banner.
5. **Fase 3 + 11** — universidades y carreras (esquema, admin, filtros).
6. **Fase 5** — reorganización del formulario.
7. **Fase 9** — unificación del panel.
8. **Fase 12** — pruebas.

---

## 6. Riesgos y protecciones

| Riesgo | Protección |
|---|---|
| Romper productos existentes | Migración solo aditiva; ningún `DROP` ni `UPDATE` masivo |
| Romper URLs de imágenes | No se migra ni se reescribe ninguna URL |
| Duplicar registros | `ON CONFLICT DO NOTHING`; dedup en guardado |
| Inventar datos del PDF | Se transcribe lo que dice; sin precios inventados |
| Perder calidad por "optimizar" | Se sube calidad, no se baja; se mide peso antes/después |
| Carrito inexistente | El bordado va al mensaje de WhatsApp, no a un total ficticio |

---

## 7. Decisiones que requieren confirmación del dueño

1. **Precio del bordado:** la instrucción dice "S/ 5 por prenda, no multiplicar por
   ubicación". Se implementa así. (La versión anterior de la especificación asumía
   por ubicación; queda descartada.)
2. **Universidades iniciales:** UTP, UCV, USS, USAT. Sin logos oficiales en el
   repositorio — se deja el campo para que el administrador los suba. No se
   inventan logos.
3. **Carreras:** se cargan las 11 que aparecen en el PDF, asociadas a UTP. El resto
   queda para que el administrador las agregue.
