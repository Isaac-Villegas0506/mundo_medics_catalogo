# Reparación integral — diciembre 2026

Registro del trabajo ejecutado sobre Mundo Medics. Sirve para continuar desde
la última fase sin repetir lo hecho.

## Estado general

| Fase | Tema | Estado |
|---|---|---|
| 0 | Revisión del repositorio y estado de git | ✅ |
| 1 | Dependencias, lockfile y build sin credenciales | ✅ |
| 2 | Seguridad: fail-closed + RLS de métricas | ✅ |
| 3 | Tienda pública y autenticación | ✅ |
| 4 | Panel de administración, diseño y modo oscuro | ✅ (con pendientes abajo) |
| 5 | Documentación y comprobaciones finales | ✅ |

Commits en la rama `freebuff/8a599e3a14a78e2f1a465e4c` y en `main`:

- `17117d3` talla obligatoria y género como campo propio.
- `409aa80` lockfile sincronizado, build sin credenciales y cliente Supabase diferido.
- `3684670` imágenes de ImageKit con calidad alta (cargador propio).
- `c1631c1` seguridad fail-closed y RLS de métricas.
- `54b5044` tienda pública, recuperación de contraseña y arreglos de ficha.
- `8cc6099` panel, reordenar, destacados atómicos, editor y modo oscuro.

## Fase 1 — Build y dependencias

Problemas resueltos:

- `npm ci` fallaba porque `package-lock.json` estaba desincronizado. Se regeneró
  con `npm install --package-lock-only`. Ahora `npm ci` termina con código 0.
- El build sin variables fallaba en `/_not-found`, `/categories` y portada porque
  el cliente de Supabase se creaba al importar el módulo. Ahora el cliente del
  navegador se crea al primer uso (Proxy), `PageViewTracker` importa Supabase de
  forma diferida y portada/categorías capturan el error y muestran estado de
  error (sin datos ficticios).
- Se quitó `motion` de `package.json` (no se usaba; las animaciones son CSS).

Archivos: `package.json`, `package-lock.json`, `src/utils/supabase/client.ts`,
`src/components/PageViewTracker.tsx`, `src/app/(catalog)/page.tsx`,
`src/app/(catalog)/CatalogClient.tsx`, `src/app/categories/page.tsx`.

## Fase 2 — Seguridad

Problemas resueltos:

- **Fail-open → fail-closed**: el panel (`admin/layout.tsx`), la server action
  `revalidateCatalog` y la firma de ImageKit dejaban pasar si fallaba la
  consulta a `admin_users` (por ejemplo, sin la migración 004). Ahora niegan el
  acceso y muestran un aviso.
- **RLS de métricas** (migración `009_seguridad_metricas.sql`):
  - lectura de `page_views`, `product_views` y `admin_activity` solo para
    administradores (`public.is_admin()`);
  - inserción en `admin_activity` solo para administradores;
  - `log_page_view` y `log_product_view` validan la ruta y cortan el registro
    por encima de 300 eventos por minuto (mitiga spam de tablas).

Riesgo/pendiente:

- La protección real de escritura depende de que **004 y 009 estén aplicadas**
  en Supabase. El repo no tiene acceso a la base desde este entorno: hay que
  ejecutar las migraciones en el SQL Editor con respaldo previo.
- Las funciones de métricas siguen abiertas a `anon` (necesario para contar
  visitas); el límite por minuto es global, no por IP. Un ataque distribuido
  podría ralentizar el registro, no comprometer datos.

## Fase 3 — Tienda y autenticación

Problemas resueltos:

- Productos `Oculto`: excluidos de portada (servidor y cliente), relacionados,
  favoritos, sitemap y vista previa OG; el detalle devuelve 404.
- Recuperación de contraseña: página nueva `/reset-password` (canjea `code`,
  `token_hash` o flujo implícito; exige mínimo 8 caracteres y confirmación;
  cierra la sesión de recuperación al terminar). El correo ahora apunta allí y
  los enlaces antiguos a `/login` se redirigen.
- Metadata propia para `/login`, `/favorites` y `/reset-password` (noindex en
  login y recuperación).
- Buscador: la lupa solo aparece si la página tiene búsqueda real
  (`/categories` y `/favorites` ya no muestran una lupa inútil).
- Modo oscuro: interruptor en la barra superior (persistente); estilos oscuros
  en portada, categorías, guardados, detalle, modal y barra inferior.
- Ficha y modal: variantes de color con su nombre y foto (el detalle antes las
  ignoraba), aviso real de productos incluidos (sin «Cargando…» infinito),
  corazón de relacionados funcional, WhatsApp con nombre del color, cierre con
  Escape y `role="dialog"`.
- Favoritos: al quitar/poner desde la página se avisa al resto de la app
  (`favoritesUpdated`) y se añade la barra de lista de consulta.

Pendiente:

- `InquiryPanel` no se añadió al detalle porque el pie fijo de esa página
  choca con su barra flotante; el detalle ya tiene su botón de añadir a la
  lista y la barra sí está en portada y guardados.
- `/login` no tiene enlace de vuelta a la tienda (no se pidió).

## Fase 4 — Panel, diseño y modo oscuro

Problemas resueltos:

- **Estados**: «activo» es todo lo que no es `Oculto`. El ojo ya no convierte
  `Agotado` o `Próximamente` en `Disponible`; ocultar/publicar conserva la
  lógica simple (Oculto ⇄ Disponible). Filtros con los cuatro estados.
- **Dashboard**: «Hoy» y el gráfico usan UTC, igual que la vista SQL (antes en
  Perú las barras salían corridas un día); muestra el detalle de actividad.
- **Categorías**: al renombrar se actualizan los productos con el nombre viejo;
  al borrar pasan a `Todos`; se registra actividad; se eliminaron los `any`.
- **Destacados**: guardado atómico con `set_featured_products(uuid[])`
  (migración `010_featured_atomic.sql`, SECURITY DEFINER + `is_admin()`, máximo
  10). Si falta la migración, el panel lo dice.
- **Reordenar**: ahora usa la posición real de las tarjetas y el elemento DOM
  pulsado. Funciona en listas y en la galería (antes fallaba con objetos nuevos
  y con salto de línea).
- **Editor de producto**: campos de material y cuidados; descripción hasta 200
  caracteres; validación de color hex `#RRGGBB`; subidas usan actualización
  funcional; aviso de «Producto no encontrado» con esqueleto de carga.
- **Ajustes**: si falla la carga, guardar queda bloqueado y se ofrece reintentar
  (antes se sobrescribía con vacíos); cabecera con tamaño y offset unificados.
- **Diálogos**: Enter solo confirma con el foco en el botón principal; foco
  atrapado dentro (`Tab`); icono correcto al cerrar sesión.
- **Shell**: la pestaña sigue activa en `/admin/products/[id]`.
- **Diseño**: títulos del panel unificados a 24/30 px; mismas tarjetas,
  espaciados y botones; esqueletos de carga en el editor.

Pendientes:

- **ESLint** sigue con errores (ver abajo). No se suprimieron reglas.
- Modo oscuro del **panel administrativo**: no se aplicó (el panel mantiene su
  paleta clara; el interruptor está en la tienda). Hacerlo exige repasar todas
  las clases del panel.
- La unificación de encabezados se hizo por tamaño/tipografía, no con un
  componente común nuevo (se evitó refactorizar de más).
- `eslint.config.mjs` marca `react-hooks/set-state-in-effect` como error en
  varios componentes cliente antiguos; corregirlo exige reestructurar esos
  efectos (mover la carga a funciones asíncronas o `startTransition`).

## Fase 5 — Pruebas y verificación

Ejecutadas en el entorno (sin credenciales reales de Supabase/ImageKit):

| Comprobación | Resultado |
|---|---|
| `npm ci` | ✅ código 0 (tras regenerar el lockfile) |
| `npx tsc --noEmit` | ✅ código 0 |
| `npm run build` con variables de ejemplo | ✅ código 0 |
| `npm run build` sin variables | ✅ código 0 (Fase 1) |
| `npm run icons:check` | ✅ 51 iconos presentes (prebuild) |
| `npx eslint .` | ❌ 35 errores, 20 avisos |
| `npm run icons` | ✅ fuente regenerada con `gpp_maybe` |

No ejecutadas (requieren servicios reales o intervención manual):

- Subida real de imagen a ImageKit y comprobación visual de calidad.
- Login real, recuperación de contraseña real y permisos con usuarios reales.
- Pruebas en navegador de la tienda, el panel, modos de color y móvil.
- Migraciones SQL en Supabase (no hay conexión ni credenciales en este entorno).

El detalle de ESLint se obtiene con `npx eslint .`. Las reglas que fallan son,
sobre todo, `@typescript-eslint/no-explicit-any` (restos en editor y páginas
del panel) y `react-hooks/set-state-in-effect`.

## Riesgos abiertos

1. Si 008, 009 o 010 no están aplicadas en Supabase, el editor fallará al
   guardar (`gender`), el panel mostrará el aviso de destacados y las métricas
   seguirán con las políticas antiguas.
2. La seguridad de escritura depende de RLS (004/009). No se debe activar el
   registro público de Supabase Auth.
3. Las fotos dependen de ImageKit; si se agota la cuota o cambia el endpoint,
   las URLs guardadas dejarían de cargar. Existe `res.cloudinary.com` en
   `next.config.ts` para imágenes antiguas.
4. `docs/SEGURIDAD.md`, `docs/RESUMEN_GENERAL.md` y `docs/CHANGELOG_OPTIMIZACION.md`
   contienen referencias históricas a Cloudinary y fases antiguas; este
   documento y el `README.md` son la referencia actual.
