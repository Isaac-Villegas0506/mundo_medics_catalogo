# Mundo Medics — Catálogo Digital

Catálogo web de indumentaria médica. **No es una tienda online**: no muestra precios ni procesa pagos. Su objetivo es que el cliente elija producto, color, talla y bordado y llegue a **WhatsApp** con la consulta ya redactada.

Producción: https://mundo-medics-catalogo.vercel.app

## Stack

| Pieza | Versión / uso |
|---|---|
| Next.js (App Router, Turbopack) | 16.2.9 |
| React | 19.2.4 |
| TypeScript / Tailwind CSS | 5 / 4 |
| Supabase (`@supabase/ssr`) | Postgres + Auth + RLS |
| ImageKit | subida firmada y entrega de imágenes |
| `next/image` | WebP preferido, calidad 90 en producto |
| Despliegue | Vercel |

## Flujo de consulta por WhatsApp

1. El catálogo público carga desde el servidor (SSR) con caché de 60 s. Los filtros por categoría, público, universidad, tallas y disponibilidad, la búsqueda y la paginación (16 por página) se resuelven contra Supabase.
2. En la **tarjeta** el cliente puede elegir color (cambia la foto) y talla. Esa selección se conserva al abrir la vista rápida.
3. En la **vista rápida** (`ProductModal`) y en la ficha `/product?id=…` el cliente elige:
   - **Talla**: obligatoria cuando el producto declara tallas; si falta, el botón muestra el aviso en lugar de abrir WhatsApp.
   - **Color**: variantes con su foto cuando existe.
   - **Bordado personalizado**: solo si el producto lo permite; se eligen zonas del esquema y se cobra un monto fijo **por prenda** (no por zona), configurable en Ajustes.
4. El botón **Consultar** abre `wa.me` con un mensaje que incluye producto, talla, color, bordado y el enlace a la ficha.
5. La **lista de consulta** permite guardar varios productos (con su talla, color y bordado) y enviarlos en un solo mensaje de WhatsApp. El panel flotante permite verlos, quitarlos, vaciar la lista y consultar todos.
6. **Favoritos** y **lista de consulta** viven en `localStorage`; no requieren cuenta.
7. Si el número de WhatsApp no está configurado o no es válido, los botones de consulta quedan deshabilitados.

## Rutas

| Ruta | Qué hace |
|---|---|
| `/` | Portada del catálogo: filtros, búsqueda, orden, vista, modal de producto, lista de consulta |
| `/categories` | Colecciones con imagen o icono |
| `/favorites` | Productos guardados en el navegador |
| `/product?id=…` | Ficha completa compartible, con Open Graph |
| `/login` | Inicio de sesión del administrador |
| `/admin` | Panel: métricas, productos, categorías, destacados y ajustes |
| `/admin/products`, `/admin/products/[id]`, `/admin/products/new` | Listado y edición de productos |
| `/admin/categories`, `/admin/featured`, `/admin/settings` | Categorías, destacados y configuración |
| `/admin/universities` | Universidades y carreras |
| `/api/imagekit/auth` | Firma de subida directa a ImageKit (solo sesión válida) |
| `/api/og` | Imagen Open Graph dinámica |
| `/sitemap.xml`, `/robots.txt` | SEO |

## Panel de administración

- `/admin/**` se protege en `src/proxy.ts` (redirección a login) y se vuelve a verificar en `src/app/admin/layout.tsx`.
- Escritura en Supabase solo para administradores (`admin_users` + `public.is_admin()`).
- Guardar productos o ajustes invalida/revalida la caché del catálogo.
- Ajustes editables: número de WhatsApp, banner superior (texto y encendido), dirección/mapa, redes sociales, precio del bordado.
- Subida de imágenes: validación de tipo/tamaño en el cliente y firma en el servidor para ImageKit.

## Cómo ejecutarlo

```bash
npm install
# copia .env.example como .env.local y rellena los valores
npm run dev        # http://localhost:3000
```

| Script | Uso |
|---|---|
| `npm run dev` | Desarrollo |
| `npm run build` / `npm run start` | Build y servidor de producción |
| `npm run typecheck` | Comprobación de TypeScript |
| `npx eslint .` | Linter |
| `npm run icons:check` | Verifica que los iconos usados existan en el subconjunto local |
| `npm run icons` | Regenera el subconjunto de iconos |

No hay suite de tests automáticos en el repositorio. La verificación se hace con `typecheck`, `eslint`, `npm run build` y prueba manual del flujo de consulta.

## Variables de entorno

| Variable | Dónde vive | Uso |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Pública | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pública (sujeta a RLS) | Cliente y servidor |
| `NEXT_PUBLIC_SITE_URL` | Pública | Canonical, sitemap, enlaces en los mensajes de WhatsApp y OG |
| `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | Pública | Endpoint de imágenes de ImageKit |
| `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY` | Pública | Subida desde el navegador |
| `IMAGEKIT_PRIVATE_KEY` | **Privada, solo servidor** | Firma HMAC de subida |

El número de WhatsApp **no** está en el entorno: se guarda en la tabla `settings` y se edita desde Ajustes.

## Base de datos

Migraciones en `supabase/migrations/`, numeradas en orden:

- `001` — esquema consolidado histórico (**solo documentación, no ejecutar**).
- `002`–`004` — RLS, índices y roles de administrador.
- `005`–`012` — imágenes/variantes de color, métricas, endurecimiento de seguridad, índices, etiquetas y mejoras Rosedu (universidades, carreras, público objetivo y bordado).

Tablas principales: `products`, `categories`, `settings`, `admin_users`, `universities`, `careers`, `product_views`, `page_views`, `admin_activity`.

La lectura pública depende de RLS; las escrituras quedan restringidas a administradores. Para el estado real de la base, revisa Supabase (las migraciones aplicadas no se pueden comprobar desde el código).

## Seguridad

- Nunca exponer `IMAGEKIT_PRIVATE_KEY` ni una `SUPABASE_SERVICE_ROLE_KEY` con prefijo `NEXT_PUBLIC_`.
- El registro público de Supabase Auth debe permanecer desactivado.
- Cabeceras de seguridad configuradas en `next.config.ts`.
- Detalles y pasos manuales en [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

## Estructura

```
src/
  app/            rutas (catálogo, producto, admin, API)
  components/     UI reutilizable (catálogo, modales, navegación, admin)
  hooks/          estado y lógica de producto / modales / lista
  utils/          Supabase, WhatsApp, consulta, colores, bordado, caché
  types/          tipos compartidos
  proxy.ts        refresco de sesión y protección de /admin
supabase/         migraciones SQL
scripts/          verificación/regeneración de iconos
docs/             guía técnica, decisiones y seguridad
public/           logo, guía de tallas, logos de universidades e iconos
```

## Documentación

| Archivo | Contenido |
|---|---|
| [`docs/GUIA_TECNICA.md`](docs/GUIA_TECNICA.md) | Flujo de WhatsApp, datos, caché, administración y verificación |
| [`docs/DECISIONES.md`](docs/DECISIONES.md) | Decisiones del dueño (DEC-1 a DEC-12) |
| [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md) | RLS, roles, secretos y pasos manuales de Supabase |
