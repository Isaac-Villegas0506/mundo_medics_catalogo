# Especificación — Bordados personalizados, catálogo por universidad y correcciones de imagen

Estado: pendiente de aprobación
Fecha: 2026-12-03
Rama de trabajo: `renovacion-integral`

---

## Contexto

Mundo Medics vende uniformes y ropa con bordado personalizado. Hoy el sitio no
comunica el costo del bordado, no permite filtrar por universidad ni por carrera,
y no distingue visualmente una foto de referencia de bordado de una foto normal
del producto. Además hay dos defectos de imagen reportados por el dueño.

Esta especificación cubre los cinco pedidos en orden de dependencia.

---

## 1. Precio del bordado personalizado

**Regla de negocio:** cada bordado personalizado cuesta **S/ 5.00** (cinco soles),
por unidad de bordado. No es un costo único por prenda: si el cliente pide dos
bordados (por ejemplo pecho y espalda), son S/ 10.00.

**Requisitos:**

1. El precio debe ser un dato configurable, no un texto fijo en el código.
   Fuente: tabla `settings`, nueva clave `embroidery_unit_price` (numeric,
   default `5.00`).
2. En la ficha del producto, cuando el producto admita bordado, mostrar el cargo
   de forma explícita antes de que el cliente consulte:
   `Bordado personalizado: S/ 5.00 por bordado`
3. Si el cliente selecciona varias ubicaciones de bordado, mostrar el subtotal
   calculado en vivo: `2 bordados = S/ 10.00`.
4. El total debe reflejarse en el mensaje de consulta que se envía por WhatsApp
   (componente `InquiryPanel`), no solo en pantalla.
5. El administrador debe poder cambiar el precio desde
   `Ajustes → Bordados` sin tocar código.

**Criterio de aceptación:** cambiar el precio en Ajustes a S/ 7.00 y verificar que
la ficha, el subtotal y el mensaje de WhatsApp muestran S/ 7.00 sin recargar el
código.

---

## 2. Catálogo por universidad y por carrera

**Situación actual:** `products.category` es un `text` libre y `categories` es una
tabla plana (`id`, `name`, `icon`, `order_index`, `image_url`). No existe jerarquía
ni relación con carreras.

**Requisitos:**

1. **Universidades como categoría de primer nivel.** Crear las universidades como
   filas en `categories` con un campo nuevo `kind` (`'general' | 'universidad'`).
   La UTP es la primera. El catálogo público debe poder filtrar por universidad.
2. **Carreras como segundo nivel.** Nueva tabla `careers`:
   - `id`, `university_id` (FK a `categories`), `name`, `slug`, `order_index`
   - Un producto puede asociarse a una o más carreras mediante
     `products.career_ids text[]` (o tabla puente `product_careers` si se prefiere
     integridad referencial).
3. **Carga masiva desde PDF.** El dueño entregará un PDF de la UTP con el listado
   de carreras. Ese PDF **no está en el repositorio todavía** y es un bloqueo para
   esta parte. Al recibirlo:
   - Extraer el listado completo con `read_document`, citando el número de página.
   - Generar un script de inserción idempotente (`ON CONFLICT DO NOTHING`) en
     `supabase/migrations/011_universidades_carreras.sql`.
   - Reportar cuántas carreras se detectaron y cuántas se insertaron.
4. **En el administrador**, al crear o editar un producto:
   - Selector de universidad (opcional).
   - Selector múltiple de carrera, filtrado por la universidad elegida.
   - Si el producto no es de universidad, ambos campos quedan vacíos y no se
     muestran en la ficha pública.
5. **En el catálogo público:** filtro por universidad visible, y filtro por carrera
   dentro de la universidad seleccionada. Debe funcionar por URL
   (`?universidad=utp&carrera=ingenieria-de-sistemas`) para poder compartir el
   enlace, igual que ya se hace con el filtro de género.

**Criterio de aceptación:** un producto marcado como UTP + Ingeniería de Sistemas
aparece al filtrar por esa carrera, y no aparece al filtrar por otra universidad.

---

## 3. Imagen de referencia de bordado, diferenciada visualmente

**Problema:** hoy no se puede subir una foto que muestre *cómo se vería* el
producto con un bordado personalizado, sin que el cliente crea que esa foto es el
producto tal cual se vende.

**Requisitos:**

1. En el editor de producto, nueva sección **"Bordado de referencia"** separada de
   la galería principal. Máximo 4 imágenes.
2. Almacenamiento: nuevo campo `products.embroidery_reference_images text[]`.
   No mezclar con `gallery`.
3. **Tratamiento visual obligatorio:** toda imagen de referencia se muestra con un
   borde distintivo (marco dorado de 2 px, `border-[#c9a227]`, con esquina
   redondeada) y una etiqueta superpuesta: `Bordado personalizado de referencia`.
   El tratamiento debe aplicarse en la ficha, en el modal y en el lightbox, no solo
   en la miniatura.
4. **Aviso al cliente:** junto a esas imágenes, un texto breve que explique que el
   bordado es personalizable y que el diseño final se confirma con el vendedor.
5. Las imágenes de referencia **no** deben usarse como portada del producto ni
   aparecer en las tarjetas del catálogo.

**Criterio de aceptación:** subir una foto de referencia y comprobar que (a) no se
convierte en portada, (b) lleva el marco y la etiqueta en ficha y lightbox, y
(c) una foto normal del mismo producto no lleva marco.

---

## 4. Ubicación del bordado elegida por el cliente

**Requisitos:**

1. Catálogo de ubicaciones disponibles: `Pecho izquierdo`, `Pecho derecho`,
   `Espalda`, `Manga izquierda`, `Manga derecha`, `Costado`.
2. En la ficha, selector múltiple de ubicaciones, visible solo si el producto
   admite bordado. Reutilizar el campo existente `customization_options` para
   definir qué ubicaciones aplican a cada producto.
3. Cada ubicación seleccionada suma el precio unitario del punto 1.
4. La selección viaja en el mensaje de consulta, con el detalle y el total.

**Criterio de aceptación:** seleccionar Espalda y Manga derecha muestra
`2 bordados = S/ 10.00` y el mensaje de WhatsApp incluye ambas ubicaciones.

---

## 5. Corrección — la primera imagen aparece duplicada

**Diagnóstico (verificado en código):**

- `src/app/admin/products/[id]/page.tsx:305` guarda
  `image_url: formData.gallery[0]`. Es decir, `image_url` **se deriva** de la
  galería, así que el mismo archivo existe en dos campos.
- `src/hooks/useProductDetails.ts:99-108` arma la galería combinando
  `product.image_url` + `product.gallery` + la foto de la variante de color, y
  filtra duplicados **solo contra `image_url`**.
- La consecuencia: si la misma URL entra dos veces dentro de `gallery`, o si la
  foto de la variante coincide con una entrada de `gallery` distinta de
  `image_url`, el filtro no la detecta y la imagen se pinta dos veces.

**Requisitos:**

1. **Deduplicar en el origen:** en `handleSave`, limpiar `gallery` de repetidos
   (`Array.from(new Set(...))`) antes de persistir, y derivar `image_url` de la
   galería ya limpia.
2. **Deduplicar al leer:** en `useProductDetails`, aplicar el `Set` sobre el
   arreglo final, no solo contra `image_url`.
3. **Revisar los datos existentes:** script de auditoría que liste los productos
   cuyo `gallery` contiene URLs repetidas o contiene `image_url` más de una vez.
   Reportar el conteo antes de modificar nada.
4. No cambiar el orden de la galería al deduplicar: la primera foto debe seguir
   siendo la portada.

**Criterio de aceptación:** un producto con una sola foto y un solo color muestra
exactamente una miniatura y una imagen principal, tanto en el catálogo como al
abrir el modal.

---

## 6. Corrección — pérdida de calidad de imagen en el catálogo

**Diagnóstico (verificado en código). No es el proveedor de hosting.**

La causa está en la configuración de entrega, no en Cloudinary ni en ImageKit:

1. `src/components/ui/ProductCard.tsx:93-107` renderiza `<Image>` **sin la prop
   `quality`**, así que Next.js aplica su valor por defecto: **75**.
2. `src/components/product/ProductGallery.tsx:184` (la ficha y el lightbox) sí usa
   `quality={90}`. De ahí la diferencia que se percibe: la misma foto se ve nítida
   en la ficha y lavada en el catálogo.
3. `next.config.ts:25` sirve **AVIF** como primer formato. AVIF a calidad 75
   suaviza el detalle fino, y el bordado es exactamente detalle fino.
4. `src/utils/imagekit.ts` define `imageKitUrl()` con transformaciones
   (`tr:w-…,q-…`), pero **esa función no se usa en ningún archivo del proyecto**.
   No hay transformación aplicada en la entrega.

**Requisitos:**

1. Añadir `quality={90}` a la tarjeta del catálogo (`ProductCard`, ambas variantes).
2. Subir el peso de la tarjeta en pantallas grandes: revisar
   `sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"` para que en
   escritorio ancho no se sirva una versión de 360 px cuando la tarjeta se ve
   bastante más grande.
3. **No** desactivar AVIF de entrada. Primero medir con `quality={90}`; si el
   bordado sigue perdiendo detalle, servir WebP antes que AVIF para las fotos de
   producto.
4. **No cambiar de proveedor de hosting.** ImageKit ya está integrado y funciona;
   el problema es de parámetros de entrega. Migrar no arreglaría nada y añadiría
   trabajo.
5. Opcional, si se quiere control fino: usar `imageKitUrl()` en la subida para
   guardar una versión ya normalizada (ancho máximo 2000 px, `q-85`) y dejar que
   Next.js haga el resto.

**Criterio de aceptación:** comparar la misma foto en catálogo y en ficha a 100 %
de zoom; el bordado debe conservar el hilo visible en ambas. Medir el peso
transferido antes y después: no debe crecer más de un 40 %.

---

## Orden de ejecución sugerido

| # | Tarea | Depende de |
|---|---|---|
| 1 | Corrección de calidad de imagen (§6) | — |
| 2 | Corrección de imagen duplicada (§5) | — |
| 3 | Precio de bordado (§1) | — |
| 4 | Imagen de referencia con marco (§3) | §1 |
| 5 | Ubicaciones de bordado (§4) | §1 |
| 6 | Universidades y carreras (§2) | PDF de la UTP |

Las tareas 1 y 2 son correcciones y deberían ir primero: son las que el dueño ya
reportó como defectos visibles.

---

## Bloqueos

- **PDF de carreras de la UTP:** no está en el repositorio. Sin ese archivo no se
  puede completar el punto 2.
- **Migración `006_metrics.sql`:** sigue sin aplicarse. El aviso se quitó de la
  interfaz, pero la tarjeta "Visitas (30 días)" seguirá en gris sin explicación.
