# Mundo Medics — Catálogo Digital

Catálogo web de indumentaria médica. Los productos se consultan por WhatsApp;
**el catálogo no muestra precios** (decisión DEC-2).

Producción: https://mundo-medics-catalogo.vercel.app

## Stack

| Pieza | Versión |
|---|---|
| Next.js (App Router, Turbopack) | 16.2.9 |
| React | 19.2.4 |
| Tailwind CSS | 4 |
| Supabase (`@supabase/ssr`) | 0.12.x |
| ImageKit (subida firmada y entrega de imágenes) | — |
| Animaciones | CSS puro (sin librería) |
| Despliegue | Vercel |

## Cómo ejecutarlo

```bash
npm ci
cp .env.example .env.local   # rellena los valores reales
npm run dev                  # http://localhost:3000
```

```bash
npm run build   # build de producción (prebuild verifica los iconos)
npm run start   # servir el build
npx tsc --noEmit
npx eslint .
npm run icons:check
```

## Variables de entorno

Ver `.env.example`. Reglas:

- Las que empiezan por `NEXT_PUBLIC_` llegan al navegador.
- `IMAGEKIT_PRIVATE_KEY` y `SUPABASE_SERVICE_ROLE_KEY` **nunca** llevan
  `NEXT_PUBLIC_` ni se commitean.
- El build **sin variables** completa (muestra estados de error, no datos
  ficticios). Para que la tienda funcione se necesitan las variables reales.

## Estructura

```
src/
  app/            rutas (App Router)
    page.tsx      portada — Server Component, datos en paralelo
    CatalogClient.tsx  interacción del catálogo (cliente)
    product/      detalle de producto (servidor + cliente)
    categories/   colecciones
    favorites/    guardados (localStorage)
    login/        acceso al panel
    reset-password/ nueva contraseña tras el correo de recuperación
    admin/        panel protegido (sesión + lista admin_users)
    api/          rutas de servidor (firma de ImageKit, OG image)
  components/     UI reutilizable
  utils/          Supabase, ImageKit, caché, validaciones
  proxy.ts        refresco de sesión y protección de /admin (Next 16)
supabase/
  migrations/     migraciones SQL numeradas (002 a 010)
docs/             decisiones, reportes por fase y changelog
public/           assets estáticos
```

## Seguridad

- La lectura de datos es pública. La escritura solo la permite la función
  `public.is_admin()` (tabla `admin_users`).
- `/admin/*` se protege en `src/proxy.ts` y se vuelve a verificar en el servidor.
  Si no se puede comprobar `admin_users`, el acceso se **niega** (fail-closed).
- La firma de subida a ImageKit exige sesión y rol de administrador.
- Las métricas (`page_views`, `product_views`, `admin_activity`) solo las lee
  un administrador (migración 009).
- El registro público de Supabase Auth debe estar **desactivado**.
- Detalles y pasos manuales en [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

## Migraciones (importante)

Ejecutar en Supabase **en orden** y con respaldo previo:

| Migración | Contenido |
|---|---|
| `002_rls_seguridad.sql` | RLS e índices base |
| `003_indices_rendimiento.sql` | Índices |
| `004_admin_roles.sql` | Tabla `admin_users`, `is_admin()` y escritura solo para admins. **Cambiar el correo de ejemplo antes de ejecutar.** |
| `005_color_images.sql` | Fotos por color (columna antigua) |
| `006_metrics.sql` | Tablas y vistas de métricas |
| `007_color_variants.sql` | Variantes de color (hex + nombre + foto) |
| `008_gender.sql` | Género de la prenda como campo propio |
| `009_seguridad_metricas.sql` | RLS de métricas solo admins + límite de eventos |
| `010_featured_atomic.sql` | Guardado atómico de destacados |

`001_esquema_consolidado.sql` es documentación histórica: **no ejecutar**.
`supabase/RUN_ME_SQL.sql` solo contiene 002 + 003; es anterior al resto.

## Documentación

| Archivo | Contenido |
|---|---|
| [`docs/DECISIONES.md`](docs/DECISIONES.md) | Decisiones del dueño (DEC-1 a DEC-12) |
| [`docs/REPARACION_INTEGRAL_2026-12.md`](docs/REPARACION_INTEGRAL_2026-12.md) | Reparación integral: fases, cambios, pruebas, pendientes y riesgos |
| [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md) | RLS, verificación y pasos en Supabase |
| [`docs/CHANGELOG_OPTIMIZACION.md`](docs/CHANGELOG_OPTIMIZACION.md) | Estado histórico de fases anteriores |
| [`docs/RESUMEN_GENERAL.md`](docs/RESUMEN_GENERAL.md) | Resumen histórico consolidado |

## Notas de mantenimiento

- **Iconos**: se usa un subconjunto local de Material Symbols
  (`public/fonts/material-symbols-subset.woff2`). Si añades un icono nuevo,
  ejecuta `npm run icons`. El build falla si falta un icono.
- **Imágenes**: las fotos nuevas se suben a ImageKit. Se sirven con
  `src/utils/imageLoader.ts` (calidad 90/95 y original en el visor), sin pasar
  por el optimizador de Next.
- **Género**: es la columna `gender` (`Hombre` / `Mujer` / `Unisex`), no una
  etiqueta. Las etiquetas quedan para `Nuevo`, `Tendencia`, `Oferta`, `Destacado`.
