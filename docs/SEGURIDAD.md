# Seguridad — Mundo Medics Catálogo

Documento operativo. Las tareas marcadas como manuales requieren acceso al panel
de Supabase y no se pueden hacer desde el código.

## 1. Modelo de acceso

- **Lectura pública** del catálogo (`products`, `categories`, `settings`,
  `universities`, `careers`) sujeta a RLS. Los productos con estado `Oculto` no
  se exponen al público.
- **Escritura solo para administradores**: las políticas comprueban
  `public.is_admin()` usando la tabla `admin_users` (migración 004). No basta
  con estar autenticado.
- **Analítica**: las visitas anónimas entran por RPC `SECURITY DEFINER`
  (`log_page_view`, `log_product_view`); las tablas base no se escriben
  directamente desde el cliente.
- **Panel**: `src/proxy.ts` refresca la sesión y protege `/admin/**` y `/login`;
  `src/app/admin/layout.tsx` re-verifica el usuario en servidor.
- **Subidas**: el navegador pide una firma al Route Handler autenticado
  `/api/imagekit/auth` y sube directo a ImageKit. La clave privada solo existe en
  el servidor.

## 2. Acciones manuales en Supabase (dueño)

### 2.1 Desactivar el registro público

1. Supabase Dashboard → **Authentication → Providers → Email**.
2. Desactiva **"Allow new users to sign up"** y guarda.
3. Revisa **Authentication → Users**: solo debe estar la cuenta del
   administrador. Elimina cuentas que no reconozcas.
4. Verifica en **Table Editor → admin_users** que los correos autorizados estén
   ahí. Un usuario autenticado que no figure en `admin_users` no puede escribir.

### 2.2 Migraciones

Ten aplicadas, en orden, las migraciones `002` a `012`
(`supabase/migrations/`). La `001` es documentación histórica y **no se ejecuta**
(contiene las políticas abiertas originales). `supabase/RUN_ME_SQL.sql` es el
script consolidado de las primeras migraciones.

Se puede comprobar el estado real con la clave anónima desde `supabase` o por
REST: por ejemplo, que `products` contenga `embroidery_enabled` y que existan
`universities` y `careers` (migración 011).

### 2.3 Bucket `products` (Storage)

Lectura pública; subida/actualización/borrado restringidos a administradores,
máximo 5 MB y formatos de imagen permitidos. Las imágenes nuevas se sirven desde
ImageKit; Storage y Cloudinary se conservan para fotos antiguas.

### 2.4 Secretos

- `IMAGEKIT_PRIVATE_KEY` es solo de servidor. Si se compartió por chat o quedó
  expuesta en algún log, **rótala en ImageKit**.
- Si en algún momento existió una `SUPABASE_SERVICE_ROLE_KEY`, nunca debe estar
  en el repo ni llevar prefijo `NEXT_PUBLIC_`. Rótala si se filtró.
- Los tokens de Supabase (`sbp_…`) y contraseñas de la base deben revocarse si
  se compartieron.
- En el repositorio solo se documentan **nombres** de variables
  (`.env.example`). `.env.local` está ignorado por git.

## 3. Verificación rápida de RLS

Con la clave anónima pública (sin sesión):

| Operación | Resultado esperado |
|---|---|
| `SELECT` en products / categories / settings | OK (lectura pública) |
| `INSERT` en products | Bloqueado (código 42501) |
| `UPDATE` / `DELETE` sobre una fila real | 0 filas afectadas |

Un `UPDATE` sobre un id inexistente devuelve 0 filas sin error; para probar de
verdad hay que usar una fila existente.

## 4. Cabeceras y pendientes

`next.config.ts` envía `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy`, `Permissions-Policy` y HSTS. Como pendiente recomendado:

- **CSP estricta con nonces**: hoy hay estilos inline (`style={{…}}`), por lo que
  una CSP estricta rompería la UI. Requiere mover estilos y generar nonces en
  `proxy.ts`.
- **Backups** periódicos de Supabase y revisión de logs de Auth.

## 5. Buenas prácticas al cambiar código

- No importar `@/utils/supabase/server` en componentes cliente.
- No usar `SUPABASE_SERVICE_ROLE_KEY` en el cliente ni en variables
  `NEXT_PUBLIC_`.
- Validar y sanear cualquier URL externa (mapa, imágenes) antes de mostrarla.
- No reintroducir números de WhatsApp de ejemplo: el número sale de `settings`.
