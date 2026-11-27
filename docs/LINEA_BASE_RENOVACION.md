# Línea Base de Renovación Integral — Mundo Medics Catálogo

**Fecha de captura:** 2026-11-27  
**Rama de trabajo:** `renovacion-integral`  
**Respaldo previo intacto:** rama `backup/pre-renovacion` / tag `pre-renovacion-baseline` (commit `f17035d` sobre `main`)

---

## 1. Inventario de rutas (verificado con `next build`)

| Ruta | Tipo Next.js | Archivo origen | Propósito |
|---|---|---|---|
| `/` | `ƒ` Dinámica (pese a `revalidate = 60`, lee `searchParams`) | `src/app/(catalog)/page.tsx`, `CatalogClient.tsx`, `loading.tsx` | Portada del catálogo, filtros por categoría, búsqueda, badges sociales/ubicación, paginación (`16`), modal rápido y lista de consulta |
| `/categories` | `○` Estática con ISR (`revalidate = 60`) | `src/app/categories/page.tsx`, `loading.tsx` | Colecciones con imagen destacada o icono SVG |
| `/favorites` | `○` Estática (Client Component) | `src/app/favorites/page.tsx`, `loading.tsx` | Productos guardados en `localStorage` |
| `/product` | `ƒ` Dinámica (`searchParams.id`) | `src/app/product/page.tsx`, `ProductDetailClient.tsx` | Ficha completa compartible por WhatsApp con `generateMetadata` + Open Graph |
| `/login` | `○` Estática (Client Component) | `src/app/login/page.tsx`, `loading.tsx` | Inicio de sesión admin y solicitud de recuperación |
| `/admin` | `ƒ` Dinámica (protegida por `proxy.ts` + `admin/layout.tsx`) | `src/app/admin/page.tsx`, `layout.tsx`, `loading.tsx` | Dashboard con métricas reales (visitas, productos, ranking, actividad) |
| `/admin/products` | `ƒ` Dinámica | `src/app/admin/products/page.tsx`, `loading.tsx` | Listado, búsqueda, cambio de estado y eliminación de productos |
| `/admin/products/[id]` | `ƒ` Dinámica | `src/app/admin/products/[id]/page.tsx`, `loading.tsx` | Creación (`new`) y edición de productos, galería, variantes, tallas y sets |
| `/admin/categories` | `ƒ` Dinámica | `src/app/admin/categories/page.tsx`, `loading.tsx` | CRUD y reordenamiento de categorías |
| `/admin/featured` | `ƒ` Dinámica | `src/app/admin/featured/page.tsx`, `loading.tsx` | Selección y orden de hasta `10` productos destacados |
| `/admin/settings` | `ƒ` Dinámica | `src/app/admin/settings/page.tsx`, `loading.tsx` | WhatsApp, redes sociales y ubicación/mapa |
| `/api/imagekit/auth` | `ƒ` Route Handler (`POST`) | `src/app/api/imagekit/auth/route.ts` | Firma HMAC-SHA1 para subida directa desde navegador a ImageKit |
| `/api/og` | `ƒ` Edge Route Handler (`GET`) | `src/app/api/og/route.tsx` | Generación dinámica de imagen OG `1200×630` para WhatsApp |
| `/sitemap.xml` | `○` Estática (en build actual) | `src/app/sitemap.ts` | Sitemap dinámico de portada, categorías y productos |
| `/robots.txt` | `○` Estática | `src/app/robots.ts` | Reglas para buscadores (`/admin`, `/login`, `/api/` bloqueados) |
| `/_not-found` | `○` Estática | `src/app/not-found.tsx` | Página 404 |

---

## 2. Variables de entorno requeridas

Verificadas en `.env.example`, `.env.local` y referencias en código (`src/`):

| Variable | Visibilidad | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Pública (cliente y servidor) | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública (cliente y servidor) | Clave anónima pública (regida por RLS) |
| `NEXT_PUBLIC_SITE_URL` | Pública | Canonical URL, `robots.ts`, `sitemap.ts`, enlaces compartidos en WhatsApp y OG |
| `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | Pública | Endpoint base de ImageKit (`ik.imagekit.io/...`) |
| `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY` | Pública | Clave pública usada al subir desde el navegador |
| `IMAGEKIT_PRIVATE_KEY` | **Privada (solo servidor)** | Firma HMAC-SHA1 en `src/utils/imagekit.ts` / `/api/imagekit/auth` |
| `VERCEL` | Automática en Vercel | Activa `<Analytics />` únicamente cuando `VERCEL === '1'` |

*Nota:* en `.env.local` del entorno actual están presentes las 6 variables configurables.

---

## 3. Base de datos, migraciones, RLS y RPCs (Supabase)

### Migraciones existentes (`supabase/migrations/`)
1. `001_esquema_consolidado.sql` — Esquema histórico documental (**no ejecutar**: contiene políticas abiertas originales).
2. `002_rls_seguridad.sql` — Restringe escritura a `authenticated` en `products`, `categories`, `settings` y bucket `products` (máx. 5 MB; `jpeg`, `png`, `webp`, `avif`).
3. `003_indices_rendimiento.sql` — Índices `idx_products_category` e `idx_products_created_at`.
4. `RUN_ME_SQL.sql` — Script consolidado idempotente de `002` + `003`.
5. `004_admin_roles.sql` — Tabla `admin_users`, función `public.is_admin()` y políticas restrictivas por rol admin. *(Pendiente verificar en producción si fue ejecutada; el código actual hace fallback permisivo si falla la consulta).*
6. `005_color_images.sql` — Columna `products.color_images jsonb`.
7. `006_metrics.sql` — Tablas `product_views`, `page_views`, `admin_activity`; RPCs `log_page_view(text)` y `log_product_view(uuid)`; vistas `page_views_daily` y `product_views_ranking`. *(Políticas actuales permiten `authenticated` sin `is_admin()`, y vistas sin `security_invoker`).*
8. `007_color_variants.sql` — Columna `products.color_variants jsonb` + migración de datos existentes *(el backfill copió `color_images ->> hex` dentro de `name` en productos multicolores y el trigger prometido no se creó).*

### Tablas, relaciones, RLS y funciones
- `public.products` (`id uuid PK`, `name`, `color_name`, `color_hex_codes text[]`, `color_images jsonb`, `color_variants jsonb`, `image_url`, `gallery text[]`, `action_text`, `description`, `care_instructions`, `material`, `category text`, `sizes text[]`, `status`, `tags text[]`, `internal_code`, `is_featured`, `order_index`, `customization_options text[]`, `is_set`, `included_products jsonb`, `created_at`). RLS: `SELECT` público (`USING (true)` — sin filtrar `Oculto`); `INSERT/UPDATE/DELETE` solo `authenticated` / `is_admin()`.
- `public.categories` (`id uuid PK`, `name`, `icon`, `order_index`, `featured_product_id uuid FK -> products(id) ON DELETE SET NULL`, `created_at`). RLS: `SELECT` público; escritura solo `authenticated` / `is_admin()`.
- `public.settings` (`id uuid PK`, `key varchar(255) UNIQUE`, `value text`, `created_at`). RLS: `SELECT` público; escritura solo `authenticated` / `is_admin()`.
- `public.admin_users` (`user_id uuid PK FK -> auth.users(id) ON DELETE CASCADE`, `email`, `created_at`). RLS: `SELECT` restringido a `user_id = auth.uid()`.
- `public.product_views` (`id bigserial PK`, `product_id uuid FK -> products(id) ON DELETE CASCADE`, `viewed_at`). RLS: `SELECT` para `authenticated`. Inserción anónima mediante RPC `SECURITY DEFINER` `public.log_product_view(uuid)`.
- `public.page_views` (`id bigserial PK`, `path`, `viewed_at`). RLS: `SELECT` para `authenticated`. Inserción anónima mediante RPC `SECURITY DEFINER` `public.log_page_view(text)`.
- `public.admin_activity` (`id bigserial PK`, `action`, `entity`, `entity_name`, `detail`, `created_at`). RLS: `SELECT/INSERT` para `authenticated`.
- Vistas: `public.page_views_daily`, `public.product_views_ranking` (acceso revocado a `anon`, concedido a `authenticated`).
- Storage bucket: `products` (lectura pública; subida/actualización/borrado restringidos a `authenticated` / `is_admin()`, máx. 5 MB).

---

## 4. Dependencias registradas y versiones instaladas

| Paquete | Rango `package.json` | Versión instalada (`package-lock.json`) | Notas |
|---|---|---|---|
| `next` | `16.2.9` | `16.2.9` | Framework principal |
| `react` / `react-dom` | `19.2.4` | `19.2.4` | Runtime UI |
| `@supabase/ssr` | `^0.12.7` | `0.12.7` | Clientes cookie SSR/navegador |
| `@supabase/supabase-js` | `^2.108.1` | `2.119.0` | SDK de Supabase |
| `@vercel/analytics` | `^2.0.1` | `2.0.1` | Analítica en Vercel |
| `next-themes` | `^0.4.6` | `0.4.6` | Proveedor de tema (`light` fijo hoy) |
| `motion` | `^12.40.0` | `12.40.0` | **Sin uso en `src/`** (candidata a eliminar en Fase 2/6) |
| `tailwindcss` / `@tailwindcss/postcss` | `^4` | `4.3.1` | Estilos |
| `typescript` | `^5` | `5.9.3` | Tipado estático |
| `eslint` / `eslint-config-next` | `^9` / `16.2.9` | `9.39.4` / `16.2.9` | Linter |
| `@types/node` / `@types/react` / `@types/react-dom` | `^20` / `^19` | `20.19.43` / `19.2.17` / `19.2.3` | Tipos dev |

---

## 5. Controles estáticos y mediciones iniciales de rendimiento

### Controles ejecutados antes de modificaciones
- `npx tsc --noEmit --incremental false`: **0 errores** (exit 0).
- `node scripts/check-icons.mjs`: **51 iconos usados, todos presentes en la fuente**.
- `npx eslint .`: **60 problemas (`36` errores, `24` advertencias)**.
- `sloplint.mjs` (`--scope page`, 23 archivos): **221 `FAIL`, 23 `WARN`**.
- `sloplint.mjs` (`--scope app`, 19 archivos): **375 `FAIL`, 9 `WARN`**.
- `npm run build`: **exit 0** (compilado en 10.3 s, TypeScript 7.7 s, páginas estáticas 15.3 s; emite advertencia de `turbopack.root` por lockfile en carpeta superior del usuario).

### Medición de ejecución en servidor de producción (`npm run start`)
- **Rutas probadas en vivo (`http://127.0.0.1:3099`):**
  - `GET /` → `200` (`8,602–8,810 ms` en frío / `7,087 ms` en segunda petición, `39,569 B` HTML; **14 scripts JS servidos en el HTML inicial = `959,487 B` sin comprimir**, incluyendo `/_next/static/chunks/1an-q4gw1a0wp.js` de `261,162 B` con el SDK de Supabase).
  - `GET /categories` → `200` (`59 ms`, `21,751 B`).
  - `GET /favorites` → `200` (`38 ms`, `24,842 B`).
  - `GET /login` → `200` (`59 ms`, `16,651 B`).
  - `GET /admin` (sin sesión) → `307` (`16 ms`).
  - `GET /robots.txt` → `200` (`37 ms`, `201 B`).
  - `GET /sitemap.xml` → `200` (`25 ms`, `451 B` — solo 2 URLs estáticas porque la consulta a Supabase falló durante el build).
  - `GET /product` (sin `?id=`) → `404`.
  - `GET /ruta-inexistente-prueba` → `404`.
  - `POST /api/imagekit/auth` (sin sesión) → `401`.
- **Hallazgo real al ejecutar (`0.6`):**
  - La petición directa de Node a `NEXT_PUBLIC_SUPABASE_URL` (`/rest/v1/categories`) falló con **`ENOTFOUND`** en `104 ms` (proyecto pausado, dominio inexistente o DNS no resuelto desde este entorno).
  - Como `src/app/(catalog)/page.tsx` **no comprueba `prodResult.error`**, ante un fallo de Supabase la portada oculta el error y renderiza `"No se encontraron productos."` (`initialLoadError` inexistente) en lugar de activar el estado de error con botón **Reintentar** (hallazgo incorporado a **Fase 1**).
- **Nota sobre Lighthouse móvil/escritorio (`0.7`):** Chrome está instalado en el equipo (`C:\Program Files\Google\Chrome\Application\chrome.exe`), pero `lighthouse` no está instalado globalmente en npm y en modo headless de terminal devolvió DOM vacío bajo el sandbox actual; la medición completa de Core Web Vitals (LCP, INP, CLS, TBT) se ejecutará al habilitar navegador/Lighthouse en Fase 2.

### Medición de bundle y assets de partida (`.next/static/chunks` + `public/`)
- **Chunks JS compartidos raíz (`build-manifest.json`):** 8 archivos, **569,551 bytes** (~556.2 KiB sin comprimir).
- **JS total cargado inicialmente por ruta (raíz + chunks de ruta, sin comprimir):**
  - `/`: **959,487 bytes** (6 chunks de ruta = 389,936 B; incluye chunk `1an-q4gw1a0wp.js` de **261,162 B** con Supabase SDK arrastrado por `PageViewTracker`).
  - `/categories`: **938,078 bytes** (6 chunks de ruta = 368,527 B).
  - `/favorites`: **971,139 bytes** (6 chunks de ruta = 401,588 B).
  - `/product`: **948,491 bytes** (6 chunks de ruta = 378,940 B).
  - `/admin`: **945,608 bytes** (6 chunks de ruta = 376,057 B).
  - `/login`: **908,569 bytes** (5 chunks de ruta = 339,018 B).
- **CSS compilado total:** 1 archivo, **81,165 bytes** (~79.3 KiB).
- **Assets estáticos en `public/`:** `228,249` bytes (`material-symbols-subset.woff2` 47,152 B; `logomundomedics.png` 12,177 B; `medidas1.webp` 61,320 B; `medidas1@2x.webp` 107,600 B).

---

## 6. Inventario de funcionalidades que deben conservarse

1. **Modelo sin precios (`DEC-2`):** cero precios mostrados; todo se canaliza hacia consulta por WhatsApp.
2. **Exploración del catálogo público (`/`):** filtro por categoría sincronizado en URL (`?category=`), búsqueda en servidor con debounce (`250 ms`), paginación incremental (`Ver más productos`, 16 en 16), orden con destacados primero (`is_featured` -> `order_index` -> `created_at`).
3. **Acceso directo a tienda y redes:** modal de ubicación (`Dirección`, mapa embed, foto de local, enlace «Ver ruta en Google Maps») y enlaces configurables a Instagram, TikTok y Facebook con interruptores de visibilidad.
4. **Vista rápida (`ProductModal`) y ficha compartible (`/product?id=...`):** galería de imágenes con swipe táctil, zoom a pantalla completa (`ImageLightbox` con pinch/doble toque/rueda/teclado), selector de colores con cambio de foto propia, selector de tallas, guía de tallas (`/medidas1.webp`), etiqueta de personalización, vista de productos incluidos en sets (`is_set`), productos relacionados, descripción/material/cuidados y botón directo de WhatsApp con enlace al producto y vista previa Open Graph (`/api/og`).
5. **Favoritos (`localStorage`):** marcar/desmarcar en tarjetas, modal y detalle, con página dedicada `/favorites` y limpieza de IDs huérfanos.
6. **Lista de consulta múltiple (`inquiryList.ts` + `InquiryPanel`):** guardar varios productos con color y talla elegidos y enviar un único mensaje agrupado por WhatsApp.
7. **Colecciones (`/categories`):** listado ordenado con imagen del producto portada o icono SVG local de respaldo.
8. **Navegación adaptable:** `TopAppBar` con menú lateral en escritorio y buscador desplegable; `BottomNav` fija en móvil con safe-area y enlace directo a WhatsApp.
9. **Analítica y métricas reales (`DEC-8` parcial):** registro anónimo de visitas de página y vistas de producto mediante RPCs `SECURITY DEFINER`, sin datos inventados.
10. **Panel administrativo (`/admin`) y autenticación (`/login`):** login con Supabase Auth, protección en `proxy.ts` + `admin/layout.tsx`, dashboard real, CRUD de productos/categorías/destacados/ajustes, subida firmada a ImageKit (máx. 5 MB, formatos de imagen permitidos) y revalidación bajo demanda (`revalidateCatalog`).
