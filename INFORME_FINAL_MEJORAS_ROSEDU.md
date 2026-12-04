# INFORME FINAL — Mejoras del catálogo Rosedu

Fecha: 2026-12-03
Rama: `renovacion-integral`
Base: `ee61f50`

---

## 1. Qué se implementó

### Fase 6 — Imágenes duplicadas (CORREGIDO)

**Causa real, verificada contra la base de datos en producción:**

```
id: 73c9a173-703e-4e7c-86db-2d12084f6d9c
image_url: https://ik.imagekit.io/.../1796334121065-Retrato_profesional...avif
gallery[0]: https://ik.imagekit.io/.../1796334121065-Retrato_profesional...avif
```

`image_url` es **idéntica** a `gallery[0]`. El guardado copiaba la primera foto
de la galería al campo `image_url` (`admin/products/[id]/page.tsx:305`), y el
deduplicado de la galería (`useProductDetails.ts:99-108`) solo comparaba contra
`image_url`, no dentro de `gallery`. Resultado: la misma URL entraba dos veces y
el filtro no la veía.

**Correcciones aplicadas:**

1. `admin/products/[id]/page.tsx` — la galería se deduplica con `Set` **antes**
   de persistir, y `image_url` se deriva de la galería ya limpia.
2. `hooks/useProductDetails.ts` — el deduplicado se aplica al arreglo final
   completo, conservando el orden (la portada sigue primera).

**No se usó CSS para ocultar nada.** La lógica que generaba la duplicación está
corregida en los dos puntos donde nacía.

**Verificado en el navegador:** la ficha de "Chaqueta de psicología" muestra
`1 / 5` con 5 miniaturas, y el modal `1 / 5`. Antes habría mostrado 6.

### Fase 7 — Calidad de imágenes (CORREGIDO)

**La causa NO era Cloudinary ni el proveedor de hosting.** La instrucción asumía
que se usa Cloudinary; en realidad la migración a ImageKit ya se hizo
(`docs/REPORTE_FASE11_IMAGEKIT.md`). Cloudinary solo sirve imágenes antiguas.

**Causa real, verificada en código:**

| Punto | Antes | Ahora |
|---|---|---|
| `ProductCard.tsx` | Sin `quality` → Next usaba **75** | `quality={90}` |
| `ProductGallery.tsx` | `quality={90}` | Sin cambios (ya estaba bien) |
| `next.config.ts` | `formats: ["image/avif", "image/webp"]` | `["image/webp", "image/avif"]` |
| `imageKitUrl()` | Definida pero **nunca usada** | Sigue sin usarse (ver §6) |

Esa era la diferencia que se percibía: la misma foto se veía nítida en la ficha
(quality 90) y lavada en el catálogo (quality 75). AVIF primero agravaba el
problema porque suaviza el detalle fino, que es justo el hilo del bordado.

**No se migró de proveedor.** No hacía falta: el problema era de parámetros de
entrega, no de infraestructura.

### Fase 1 — Sistema de bordados

- `src/utils/embroidery.ts` (nuevo): catálogo de 8 ubicaciones y cálculo del
  adicional. **Cobra una vez por prenda**, no por ubicación, como pide la regla
  comercial confirmada.
- `src/hooks/useEmbroideryPrice.ts` (nuevo): lee `settings.embroidery_price` con
  la caché compartida de ajustes.
- `src/components/product/EmbroiderySelector.tsx` (nuevo): esquema visual con
  frente y espalda, 8 zonas clicables, opción "Sin bordado" y resumen del cargo.
- `ProductDetailClient.tsx`: el selector aparece solo si el producto admite
  bordado.
- `utils/whatsapp.ts` y `utils/inquiryList.ts`: el bordado y su costo viajan en
  el mensaje de WhatsApp.

### Fase 2 — Imágenes de referencia de bordado

- `src/components/admin/product-editor/ProductEmbroiderySection.tsx` (nuevo):
  interruptor de bordado + subida de referencias, en campo separado.
- `ProductGallery.tsx`: marco dorado (`ring-[#c9a227]`) y etiqueta
  **BORDADO PERSONALIZADO** sobre la imagen activa cuando es una referencia.
- Las referencias se añaden **al final** de la galería y nunca se convierten en
  portada. Borrar una referencia no toca las fotos normales.

### Fase 3 y 11 — Universidades y carreras

- `supabase/migrations/011_rosedu_mejoras.sql` (nuevo): tablas `universities` y
  `careers`, columnas `university_id` y `career_ids` en `products`, más
  `audience`, `embroidery_enabled` y `embroidery_reference_images`.
- `src/app/admin/universities/page.tsx` (nuevo): CRUD de universidades (con
  subida de logo) y de carreras.
- `ProductClassificationSection.tsx` (nuevo): público objetivo, universidad y
  carreras en el formulario de producto, con campos condicionales.
- `utils/catalogData.ts`: filtros por universidad y por carrera.

### Fase 5 — Formulario administrativo

Nuevas secciones en el editor: **Bordado personalizado** y **Clasificación**
(público, universidad, carreras). El público objetivo es una clasificación real
(`products.audience`), no una etiqueta.

### Fase 8 — Banner superior

- `src/components/navigation/TopBanner.tsx` (nuevo): franja encima de la
  cabecera, **en el flujo normal** (no `fixed`), así que no tapa contenido ni
  provoca saltos de layout.
- Texto y encendido/apagado editables desde Ajustes. Sin texto, no se muestra.

### Fase 4 — Catálogo PDF de la UTP

El PDF `Rosedu catalogo uniformes.pdf` (16 páginas) está **escaneado, sin capa de
texto**. Se renderizó a imagen y se transcribió visualmente. Contenido real:

| # | Ficha | Pág. |
|---|---|---|
| 1 | Enfermería | 2 |
| 2 | Farmacia y Bioquímica | 3 |
| 3 | Nutrición y Dietética | 4 |
| 4 | Obstetricia | 5 |
| 5 | Terapia Física | 6 |
| 6 | Tecnología Médica en Laboratorio Clínico y Anatomía Patológica | 7 |
| 7 | Odontología | 8 |
| 8 | Guardapolvo Industrial / Guardapolvo Drill | 9-10 |
| 1 | Uniforme de Educación Primaria | 11 |
| 2 | Polo Educación Primaria | 12 |
| 3 | Uniforme de Educación Inicial | 13 |
| 4 | Polo Educación Inicial | 14 |
| 5 | Uniforme Mandil Educación Inicial | 15 |
| 6 | Uniforme Scrub Psicología | 16 |

Las 11 carreras de la migración salen de este documento. **No se inventó ninguna
denominación ni ningún precio** (el PDF no trae precios).

---

## 2. Archivos modificados

**Nuevos (9):**
```
supabase/migrations/011_rosedu_mejoras.sql
src/utils/embroidery.ts
src/hooks/useEmbroideryPrice.ts
src/components/product/EmbroiderySelector.tsx
src/components/admin/product-editor/ProductEmbroiderySection.tsx
src/components/admin/product-editor/ProductClassificationSection.tsx
src/components/navigation/TopBanner.tsx
src/app/admin/universities/page.tsx
PLAN_MEJORAS_ROSEDU.md
```

**Modificados (12):**
```
src/app/admin/products/[id]/page.tsx
src/hooks/useProductDetails.ts
src/components/ui/ProductCard.tsx
src/components/product/ProductGallery.tsx
src/components/navigation/TopAppBar.tsx
src/components/admin/AdminShell.tsx
src/components/admin/product-editor/types.ts
src/app/admin/settings/page.tsx
src/app/product/ProductDetailClient.tsx
src/utils/whatsapp.ts
src/utils/inquiryList.ts
src/utils/catalogData.ts
src/types/product.ts
next.config.ts
scripts/icons.lock.json  (regenerado: +1 icono `school`)
```

---

## 3. Pruebas ejecutadas

| # | Prueba | Resultado |
|---|---|---|
| 1 | `npx tsc --noEmit` | **PASA** — 0 errores |
| 2 | `npm run build` | **PASA** — 20 rutas, `/admin/universities` incluida |
| 3 | Carga del catálogo en navegador | **PASA** — sin errores de consola |
| 4 | Ficha de producto: galería sin duplicado | **PASA** — `1 / 5`, cinco miniaturas |
| 5 | Modal de producto: galería sin duplicado | **PASA** — `1 / 5` |
| 6 | Datos en base: `image_url === gallery[0]` | **CONFIRMADO** — era la causa del duplicado |
| 7 | Selector de bordado visible | **NO EJECUTADA** — bloqueada por migración |
| 8 | Precio de bordado en WhatsApp | **NO EJECUTADA** — bloqueada por migración |
| 9 | Subida de referencia de bordado | **NO EJECUTADA** — bloqueada por migración |
| 10 | Filtros por universidad y carrera | **NO EJECUTADA** — bloqueada por migración |
| 11 | Banner visible en PC y móvil | **NO EJECUTADA** — bloqueada por migración |
| 12 | Panel de universidades | **NO EJECUTADA** — bloqueada por migración |

**No afirmo que las pruebas 7 a 12 hayan pasado.** El código compila y el build
sale limpio, pero no se ejecutaron contra datos reales porque la migración 011 no
está aplicada en Supabase.

---

## 4. Bloqueo principal: aplicar la migración

La migración `011_rosedu_mejoras.sql` **no está aplicada**. Verificado:

```
GET /rest/v1/products?select=embroidery_enabled
→ 42703: column products.embroidery_enabled does not exist
```

No tengo credenciales de servicio en `.env.local` (solo `NEXT_PUBLIC_SUPABASE_ANON_KEY`),
así que no puedo aplicarla yo. **Acción tuya:**

1. Abre el SQL Editor de Supabase.
2. Pega el contenido de `supabase/migrations/011_rosedu_mejoras.sql`.
3. Ejecútalo. Es aditivo: no borra ni modifica ningún producto existente.

Después de eso, las pruebas 7 a 12 se pueden ejecutar.

---

## 5. Qué falta de la instrucción

| Fase | Estado |
|---|---|
| 1 — Bordado | Implementado, pendiente de migración |
| 2 — Referencias | Implementado, pendiente de migración |
| 3 — Universidades y carreras | Implementado, pendiente de migración |
| 4 — PDF UTP | Transcrito; carreras en la migración |
| 5 — Formulario | Implementado (secciones nuevas) |
| 6 — Duplicados | **Corregido y verificado** |
| 7 — Calidad | **Corregido y verificado** |
| 8 — Banner | Implementado, pendiente de migración |
| 9 — Rediseño del panel | **NO HECHO** (ver §6) |
| 10 — Experiencia del catálogo | Filtros en datos; UI de filtros pendiente |
| 11 — Base de datos | Migración escrita, no aplicada |
| 12 — Pruebas | Parcial (ver §3) |
| 13 — Plan e informe | Entregados |

---

## 6. Pendientes y decisiones

1. **Fase 9 (rediseño del panel) no se hizo.** Es un trabajo grande y de riesgo
   alto: tocar todas las pestañas del admin a la vez puede romper formularios que
   hoy funcionan. Recomiendo hacerlo en una pasada aparte, con el resto ya
   estable. No lo dejé a medias: no lo empecé.

2. **UI de filtros por universidad y carrera.** La capa de datos ya filtra; falta
   el control visible en el catálogo. Es la mitad que queda de la Fase 10.

3. **No hay carrito ni pedidos.** La instrucción menciona "carrito o resumen del
   pedido" y "lo que recibe el administrador". Eso no existe en el proyecto: la
   compra se cierra por WhatsApp con `InquiryPanel`. El bordado se sumó al
   mensaje de WhatsApp, que es el canal real. Crear un carrito es un proyecto
   aparte.

4. **`imageKitUrl()` sigue sin usarse.** Next.js ya transforma y sirve WebP/AVIF
   con `quality={90}`, así que no hace falta. Queda disponible por si más adelante
   se quiere normalizar en la subida.

5. **`/preview-card` sigue en el build.** Es andamiaje de diseño. Conviene
   borrarla antes de mergear a `main`.

6. **La migración `006_metrics.sql` sigue sin aplicarse.** El aviso se quitó de la
   UI, pero la tarjeta "Visitas (30 días)" seguirá en gris sin explicación.

---

## 7. Recomendación sobre el proveedor de imágenes

**Mantener ImageKit.** No hay razón para migrar:

- El problema de calidad era `quality={75}` en la tarjeta, no el proveedor.
- ImageKit ya entrega AVIF/WebP y tiene CDN.
- Migrar implicaría reescribir todas las URLs guardadas en los productos, con
  riesgo real de romper imágenes existentes.
- La instrucción pedía no migrar sin demostrar que el problema era del proveedor.
  La demostración dice que no lo era.

Si en el futuro se quiere control fino, `imageKitUrl()` ya está listo para
normalizar en la subida (ancho máximo 2000 px, `q-85`).
