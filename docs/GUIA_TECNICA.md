# Guía técnica — Mundo Medics Catálogo

Documento de referencia del estado actual (diciembre 2026). Sustituye a los
reportes por fase que se archivaron durante la limpieza del repositorio.

## 1. Propósito

El sitio es un **catálogo informativo** cuya única conversión es abrir una
conversación de WhatsApp. No hay carrito, checkout, pasarela de pago ni pedidos
en línea. Los precios de producto no se publican (DEC-2); el único importe que se
muestra es el adicional por bordado personalizado, que se configura en Ajustes.

## 2. Recorrido del cliente

```
Catálogo (/)
  └─ tarjeta: color (cambia la foto) + talla (se conserva al abrir)
       ├─ vista rápida (modal) ─┬─ elegir talla / color / bordado
       │                        ├─ "Consultar" → wa.me con mensaje de 1 producto
       │                        └─ "Añadir a tu lista" → lista de consulta
       └─ ficha /product?id=… (misma lógica, URL compartible)
Lista de consulta (localStorage)
  └─ panel flotante en móvil / píldora en escritorio → "Consultar" → wa.me
```

Reglas de negocio implementadas:

- **Talla obligatoria** cuando el producto tiene tallas. El botón de consulta no
  abre WhatsApp hasta que se elige; muestra un `role="alert"`.
- **Color**: se muestran las variantes (`color_variants`) o el color heredado
  (`color_hex_codes` / `color_name`). Si la variante tiene foto, se usa en la
  galería y en la miniatura de la lista.
- **Bordado**: solo en productos con `embroidery_enabled`. Las ubicaciones son
  las 8 zonas de `EMBROIDERY_LOCATIONS`; el cargo (`settings.embroidery_price`,
  por defecto S/ 5.00) se cobra **una vez por prenda**, no por zona.
- **Sets**: `is_set` + `included_products` muestran los productos incluidos.
- **Sin número válido**: `buildWhatsappUrl` devuelve `''` y el botón queda
  deshabilitado. El número son 9 dígitos peruanos (se antepone 51) o 10–15
  dígitos internacionales.

### Mensajes de WhatsApp

- Producto individual (`buildProductWhatsappMessage`): nombre, talla, color,
  bordado con su cargo y enlace a `/product?id=…&ref=wa2`.
- Lista (`buildInquiryMessage`): numeración de cada producto con su variante y
  bordado, enlace a cada ficha, resumen del bordado y cierre con la pregunta de
  disponibilidad y precio.

Ambos viven en `src/utils/whatsapp.ts` e `src/utils/inquiryList.ts` y se abren
siempre por `https://wa.me/<numero>?text=…`.

## 3. Carga de datos y caché

- La portada es un Server Component (`src/app/(catalog)/page.tsx`) que consulta
  en paralelo categorías, ajustes, universidades y la primera página.
- `src/utils/catalogData.ts` usa `unstable_cache` con tag `catalog` y una
  revalidación de 60 s. Guardar en el panel llama a la Server Action
  `revalidateCatalog`, que invalida el tag.
- El cliente usa Supabase de forma dinámica solo cuando el usuario filtra, busca
  o pide la página siguiente; así el SDK no pesa en la primera visita.
- Filtros y URL: categoría, género/público, tallas, disponibilidad y universidad
  se reflejan en la URL (`buildCatalogHref`). La búsqueda tiene debounce de
  250 ms. El orden local (`nombre A-Z/Z-A`) se aplica sobre lo cargado.
- Ajustes: `settingsCache` evita consultas repetidas; el evento
  `settingsUpdated` refresca número, banner y enlaces sin recargar.

## 4. Administración

| Ruta | Contenido |
|---|---|
| `/login` | Supabase Auth por correo; recuperación de contraseña |
| `/admin` | Dashboard con métricas reales (visitas, ranking, actividad) |
| `/admin/products` | Listado, búsqueda, estado y eliminación |
| `/admin/products/[id]` | Edición (y alta con `new`): básicos, media, galería, variantes, tallas, sets, bordado y clasificación |
| `/admin/categories` | CRUD y orden de categorías |
| `/admin/featured` | Selección/orden de hasta 10 destacados |
| `/admin/settings` | WhatsApp, redes, ubicación/mapa, banner y precio de bordado |
| `/admin/universities` | Universidades (logo, activo) y carreras |

Protección: `src/proxy.ts` (matcher `/admin/:path*` y `/login`) refresca la
sesión y redirige; `src/app/admin/layout.tsx` vuelve a comprobar al usuario en
servidor. Las operaciones de escritura están limitadas por RLS a administradores
(`admin_users` + `public.is_admin()`, migración 004).

Subidas: `src/utils/imageUploadClient.ts` pide una firma a
`/api/imagekit/auth` (POST autenticado) y sube directo a ImageKit. La validación
de tipo y tamaño está en `src/utils/imageUpload.ts`.

## 5. Datos

- `products`: nombre, estado (`Disponible` / `Agotado` / `Próximamente` /
  `Oculto`), categoría, `audience`, `university_id`, `career_ids`, tallas,
  colores, galería, sets, bordado y referencias.
- `categories`: nombre, icono, orden, producto destacado.
- `settings`: número de WhatsApp, banner, mapa, redes, precio de bordado.
- `universities` / `careers`: catálogo de clasificación.
- Analítica: `page_views`, `product_views`, `admin_activity` y vistas derivadas.
  Los registros anónimos entran por RPC `SECURITY DEFINER`.

Los estados `Oculto` se filtran por RLS y además en el cliente como defensa en
profundidad (`isPubliclyVisible`, `.neq('status','Oculto')`).

## 6. Variables y despliegue

- Variables: ver `.env.example` y el README. `IMAGEKIT_PRIVATE_KEY` es la única
  privada; nunca debe llevar `NEXT_PUBLIC_`.
- `NEXT_PUBLIC_SITE_URL` debe ser el dominio público real (afecta canonical,
  sitemap y enlaces compartidos).
- `<Analytics />` de Vercel se monta solo si `VERCEL=1`.
- `next.config.ts` define formatos de imagen, hosts remotos permitidos y
  cabeceras de seguridad.

## 7. Verificación recomendada tras cambios

1. `npm run typecheck` → 0 errores.
2. `npx eslint .` → 0 errores/warnings.
3. `npm run build` → compila y genera las rutas.
4. Prueba manual del flujo:
   - abrir un producto sin talla → aviso, sin enlace a WhatsApp;
   - elegir talla (y color/bordado si aplica) → aparece `wa.me` con el mensaje;
   - añadir a la lista y enviar la consulta múltiple;
   - abrir `/product?id=…` y repetir;
   - entrar a `/admin` sin sesión → redirección a `/login`.
