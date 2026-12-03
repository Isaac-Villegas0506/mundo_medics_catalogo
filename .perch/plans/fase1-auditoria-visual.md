# FASE 1 — Auditoría y plan de mejoras visuales y de UX

**Proyecto:** Mundo Medic's (`mundo_medics`)
**Fecha:** 2026-12-03
**Estado:** diagnóstico cerrado. Sin cambios de código.
**Alcance:** 4 problemas reportados + revisión técnica previa.

> Todas las cifras de este documento salen de medir los archivos y los assets reales del repositorio, no de estimaciones.

---

## 0. Contexto que condiciona la implementación

**El árbol de trabajo tiene 25 archivos modificados sin commitear**, y entre ellos están exactamente los cuatro que hay que tocar:

```
src/components/navigation/TopAppBar.tsx       (+386 líneas de diff)
src/components/ui/InquiryPanel.tsx            (+128)
src/components/modals/ProductModal.tsx        (+72)
src/components/product/ProductOptions.tsx     (+127)
src/app/globals.css                           (+24)
```

Esto importa por dos razones: el diff de la Fase 2 se mezclaría con un rediseño a medias, y si algo sale mal no hay punto limpio al que volver. **Recomendación: commitear el estado actual antes de empezar la Fase 2.**

**Ningún test cubre lo que vamos a tocar.** `tests/fase1..7.test.ts` solo prueban utilidades (whatsapp, searchTerm, mapUrl, productColor, limaDate, catalogConstants, publicRest, settingsCache, favorites, inquiryList, scrollLock, filtro de género). Cero cobertura de layout, cabecera, modales o tutoriales. Los criterios de aceptación de la sección 6 son, por tanto, la única red — hay que verificarlos a mano.

---

## 1. Cabecera y visibilidad del logotipo

### 1.1 Diagnóstico

El logotipo no está pequeño por un error de una clase: está pequeño porque **el archivo es un lockup de 3:1 con mucho aire transparente y un subtítulo diminuto**, y se le pide que quepa en 140 px de ancho.

Medido sobre `public/logonuevo.webp`:

| Dato | Valor |
|---|---|
| Lienzo | 2172 × 724 px (ratio exacto 3,000) |
| Transparencia | 86,3 % del archivo |
| Caja de tinta real | x 118–2059 (1942 px), y 152–602 (451 px) |
| Aire vertical desperdiciado | 152 px arriba + 121 px abajo = 273 px (38 % de la altura) |
| Banda del logotipo "Mundo Medic's" | 170 px de alto |
| Banda del subtítulo "UNIFORMES MÉDICOS" | 116 px de alto |

Ahora el tamaño renderizado actual (`TopAppBar.tsx:105`, `w-[140px] md:w-[176px]`):

- Caja en móvil: 140 px de ancho → **46,7 px de alto** (140 / 3).
- De esos 46,7 px, la tinta ocupa 451/724 = 62 % → **29 px reales de logotipo**.
- El nombre "Mundo Medic's" se dibuja a **~11 px** de altura de mayúscula.
- El subtítulo "UNIFORMES MÉDICOS" se dibuja a **~7,5 px**.

**Ahí está la causa exacta de "las letras no se distinguen":** el subtítulo se está pintando a 7,5 px. A ese tamaño ninguna tipografía de trazo fino es legible, por bien enfocada que esté la imagen.

### 1.2 Causa técnica

Tres factores sumados:

1. **Aire transparente en el asset.** El 38 % de la altura del archivo es margen vacío. Se paga en tamaño de caja y no se ve.
2. **Ancho fijado a mano** (`w-[140px]`) sin relación con la altura disponible. La cabecera mide `h-[68px]` en móvil (`TopAppBar.tsx:69`) y el logo solo usa 46,7 px de esos 68. **Hay 21 px de alto sin usar.**
3. **`sizes` desalineado con el render.** `sizes="(max-width: 768px) 140px, 176px"` (`TopAppBar.tsx:102`). Si se ensancha el logo sin actualizar `sizes`, el navegador sigue pidiendo el candidato de 140 px y lo escala: el resultado sería **más grande y más borroso**. Este es el error clásico en este arreglo y hay que evitarlo explícitamente.

**¿Hay espacio en la cabecera?** Sí, y es medible. El layout es `grid-cols-[1fr_auto_1fr]` (`TopAppBar.tsx:69`). La columna izquierda es un `<span>` vacío en móvil (`:89`) y la derecha lleva el botón de búsqueda `size-11` = 44 px. En un viewport de 360 px con `px-4` quedan 328 px útiles: 44 + logo + 44. **El logo puede llegar a ~200 px y seguir cabiendo.** No hace falta tocar la estructura del grid.

### 1.3 Solución recomendada

**A. Recortar el aire del asset (la mejora de mayor impacto por unidad de esfuerzo).**
Recortar a la caja de tinta con 8 px de respiro da **1958 × 467 px, ratio 4,193**. Verificado generando el recorte con `sharp`. Con el asset recortado, todo el ancho renderizado se convierte en tinta visible.

**B. Subir el ancho renderizado y la altura de cabecera, con criterio.**

| | Actual | Propuesto |
|---|---|---|
| Ancho móvil | 140 px | **184 px** |
| Ancho escritorio | 176 px | **216 px** |
| Alto de cabecera móvil | 68 px | **72 px** |
| Alto de cabecera escritorio | 84 px | 84 px (sin cambio) |
| `sizes` | `140px / 176px` | `184px / 216px` |

Resultado con el asset recortado a 184 px de ancho → 43,9 px de caja → **"Mundo Medic's" a ~16,5 px y subtítulo a ~11,3 px**. Frente a 11 px y 7,5 px de hoy: **+50 % de legibilidad en ambos**, sin que el logo devore la cabecera (43,9 px de 72 px = 61 % del alto, con aire arriba y abajo).

**C. Mantener proporción y evitar recorte.** Con `height` y `width` reales del asset nuevo + `h-auto` + `object-contain`, la imagen no se deforma ni se recorta. El `object-contain` ya está; solo hay que dejar de forzar el ancho contra un asset con aire.

**D. Alternativa si no se quiere tocar el asset:** subir a 200 px móvil / 232 px escritorio sin recortar. Funciona (subtítulo a ~10,7 px), pero gasta 38 % de la caja en aire y obliga a una cabecera más alta. **Recomiendo la opción A+B**: es más limpia y no engorda la cabecera.

### 1.4 Riesgo real que hay que resolver en el mismo paso: modo oscuro

El logotipo es tinta **azul marino muy oscuro + azul**, no blanco. Colores dominantes medidos por banda:

- "Mundo": `#002040` aprox.
- "Medic's": `#0040ff` aprox.
- Subtítulo: `#202060` aprox.

Sobre el fondo oscuro de la cabecera (`dark:bg-zinc-950/80`, ≈ `#09090b`) el contraste de "Mundo" y del subtítulo calculado es **≈ 1,2:1**. Es decir: en modo oscuro esas dos partes ya hoy son prácticamente invisibles. Al agrandar el logo el problema se hace más evidente, no menos.

**Opciones (elegir una en Fase 2):**
1. Placa clara detrás del logo solo en `dark:` (fondo `bg-white/90` con padding y radio). Simple, cero assets nuevos.
2. Variante del logo para modo oscuro (tinta clara). Mejor acabado, requiere un asset más.

Recomiendo la **1** para esta fase: resuelve el contraste sin abrir un frente de diseño de marca.

### 1.5 Comportamiento esperado

- **Móvil:** logo legible, subtítulo distinguible, cabecera de 72 px sin sensación de apretado, búsqueda y logo sin solaparse a 320 px de ancho.
- **Escritorio:** logo a 216 px, nav a la izquierda y buscador a la derecha intactos, cabecera a 84 px.
- **Modo oscuro:** marca visible sobre la placa clara.

---

## 2. Modal inferior de «Tu lista» en móviles

### 2.1 Diagnóstico

`InquiryPanel.tsx:257`:

```
max-h-[72dvh] ... md:max-h-[520px]
```

Y las filas de producto (`:302-337`): `p-2`, imagen `size-10` (**40 px**), nombre `text-[13px]`, variante `text-[11px]`, separación `mb-1.5`.

Con un viewport de 640 px de alto, el reparto real es:

| Elemento | Alto |
|---|---|
| Hoja (72dvh) | 460,8 px |
| Asa de arrastre (`h-8`) | 32 px |
| Cabecera (`pt-1 pb-2.5` + título y subtítulo) | ~43 px |
| Pie de acciones (`pt-2.5` + `min-h-11` + safe-area) | ~66 px |
| **Disponible para la lista** | **~320 px** |
| Paso por fila (40 + 8+8 + 6) | 62 px |
| **Filas visibles** | **~5** |

Dos problemas distintos, y conviene no confundirlos:

1. **La foto de 40 px es el problema principal.** Una miniatura de 40 px de una prenda no comunica nada: no se distingue el color ni el corte. El usuario no puede "revisar cómodamente" porque no ve el producto.
2. **La altura útil es corta pero no crítica.** 72dvh deja ver 5 productos. El problema no es tanto cuántos caben como **qué tamaño tienen**.

**El scroll ya funciona.** La hoja es `flex flex-col` y la lista es `min-h-0 flex-1 overflow-y-auto overscroll-contain` (`:300`). El requisito "incorporar desplazamiento vertical" **ya está cumplido**; lo que falta es altura y tamaño de fila. Importante: no hay que reimplementar scroll, solo darle más espacio y contenido más grande.

### 2.2 Causa técnica

- `max-h-[72dvh]` es una decisión conservadora heredada de un commit anterior (`38ee419`) que bajó el panel de 85dvh a 60dvh para "dejar catálogo visible". Se quedó corta.
- Las miniaturas están a `size-10` con `width={40} height={40}` en `next/image` (`:310-312`). **Si se sube el tamaño visual sin cambiar esos props, Next sirve la imagen de 40 px y la escala: borrosa.** Hay que cambiar las tres cosas juntas (clase, `width`, `height`).

### 2.3 Solución recomendada

| Cambio | De | A |
|---|---|---|
| Altura máxima móvil | `max-h-[72dvh]` | `max-h-[88dvh]` |
| Altura máxima escritorio | `md:max-h-[520px]` | `md:max-h-[70dvh]` |
| Miniatura | `size-10` / 40×40 | **`size-16` / 64×64** |
| Padding de fila | `p-2` | `p-2.5` |
| Separación entre filas | `mb-1.5` | `mb-2` |
| Nombre | `text-[13px]` | `text-[14px]` |
| Variante (color · talla) | `text-[11px]` | `text-[12px]` |
| Radio de la miniatura | `rounded-lg` | `rounded-xl` |

Con 88dvh en el mismo viewport: 563 px de hoja − 141 px de cromo = **~422 px de lista**, y con filas de 64+20+8 = 92 px de paso → **~4,5 filas visibles pero con fotos legibles**. Es el intercambio correcto: menos filas, pero cada una se puede revisar de verdad. Y con scroll, la lista completa sigue accesible.

**El pie se mantiene visible y accesible** sin tocar nada: es `shrink-0` y la lista es `flex-1 min-h-0`, así que subir `max-h` no lo desplaza. El botón de WhatsApp sigue anclado abajo.

### 2.4 Riesgos

- **88dvh tapa casi toda la pantalla.** Es lo esperado en una hoja inferior, pero conviene conservar el asa de arrastre y el cierre por toque en el fondo (ambos ya existen y funcionan vía `useDragToClose`).
- **Filas más altas = más scroll** en listas largas. Aceptable; es preferible a miniaturas ilegibles.
- **`next/image` con `width`/`height` desactualizados** produciría miniaturas borrosas. Los tres valores van juntos.
- Verificar que el badge de cantidad del FAB y el layout del pie no cambian.

---

## 3. Recuperar el tutorial flotante

### 3.1 Diagnóstico: hay **dos** pistas distintas, y ninguna es la que se pide

**Pista A — la original (perdida).** Está en el commit `38ee419`, en `ProductModal.tsx`. Era una burbuja flotante anclada al botón de añadir, con flecha:

```
absolute bottom-full right-0 z-30 mb-2 w-[230px]
rounded-2xl bg-[#1a1a1a] px-3 py-2.5 text-white shadow-lg mm-in-pop
  → flecha: absolute -bottom-1 right-5 size-2.5 rotate-45 bg-[#1a1a1a]
  → texto: "Añade a tu lista y consulta varios productos en un solo mensaje."
  → botón "Entendido"
  → role="status" + aria-describedby="inquiry-hint"
  → localStorage 'inquiryHintDismissed'
  → se descartaba sola al añadir el primer producto
```

Esa es exactamente la experiencia que el usuario describe: **flotante, con flecha señalando el botón, cerrable, no repetitiva.**

**Pista B — la actual en el modal (degradada).** En el árbol de trabajo, `ProductModal.tsx:296-324` la sustituyó por un **banner en línea dentro del flujo de contenido**: `bg-surface-subtle`, sin flecha, sin apuntar a nada, con una X. Sigue usando la misma clave `'inquiryHintDismissed'`. Es la "indicación diferente" que menciona el usuario.

**Pista C — la nueva del panel (duplicada).** `InquiryPanel.tsx:20` introdujo **otra** pista con **otra clave** (`'mm_inquiry_hint_seen'`), flotando sobre el FAB móvil, que **se autodestruye a los 7 s** (`:73-85`). Texto: "Tu lista de consulta / Guarda prendas y color y talla, y envíalas juntas por WhatsApp."

Resultado: **dos sistemas de ayuda con dos claves de localStorage distintas, ninguno con flecha, y el usuario ve uno u otro según dónde esté.** Eso es la causa de "ya no funciona como debería".

### 3.2 El conflicto de fondo (esto es lo importante)

`InquiryPanel.tsx:131` hace `if (hasOpenDialog) return null`. **Mientras el modal de producto está abierto, el FAB y su burbuja no existen en el DOM.**

Pero el producto se añade **desde dentro del modal**. Es decir: en el instante exacto en que el usuario añade algo, la superficie que debería mostrar la indicación flotante está oculta. Por eso el tutorial con flecha "desapareció": no se puede señalar un botón que no está pintado.

**Conclusión de diseño:** la indicación tiene que vivir en dos momentos, no en uno:

1. **Dentro del modal, al añadir** → confirma la acción en el sitio (aquí el banner en línea actual es correcto en concepto, pero debe recuperar el aspecto de burbuja y la flecha hacia el botón `playlist_add`).
2. **Al volver al catálogo con productos en la lista** → burbuja flotante con flecha apuntando al FAB. Este es el que falta y el que el usuario echa de menos.

### 3.3 Solución recomendada

**A. Unificar en un solo sistema de ayuda, con una sola clave.** Retirar `'mm_inquiry_hint_seen'` y quedarse con `'inquiryHintDismissed'`. Una sola fuente de verdad, un solo descarte.

**B. Restaurar el patrón visual original** (burbuja oscura + flecha `rotate-45` + `mm-in-pop`), reutilizando el markup de `38ee419`. No hay que inventar nada: está en el historial y encaja con los tokens actuales.

**C. Disparar por evento de añadido, no por montaje.** Hoy `hintVisible = items.length > 0 && !hintDismissed` (`InquiryPanel.tsx:53`) se evalúa al montar: un usuario que vuelve con 3 productos guardados ve la burbuja sin haber añadido nada. Hay que detectar la **transición de n a n+1** suscribiéndose al store (`subscribeInquiry`, ya importado) y mostrar la burbuja solo en ese caso.

**D. Anclar la burbuja al FAB con la flecha hacia abajo**, apuntando al botón de lista. El contenedor ya es `absolute bottom-[calc(100%+10px)] right-0` (`:175`): solo hay que añadir la flecha y cambiar el estilo al patrón original.

**E. Cierre natural + manual.** Autoocultar a los ~8 s (ya existe el patrón de timeout) y permitir cierre explícito. Una sola aparición por navegador.

### 3.4 Comportamiento esperado

- El usuario añade un producto desde el modal → el banner del modal confirma.
- Cierra el modal → aparece la burbuja flotante con flecha sobre el FAB, una vez.
- La cierra o pasan ~8 s → no vuelve a salir nunca más en ese navegador.
- No bloquea la interacción: `role="status"`, sin captura de foco, `pointer-events` normales.

### 3.5 Riesgos

- **Duplicar la pista** si no se retira la clave vieja → el usuario ve dos avisos. Por eso el punto A es obligatorio, no opcional.
- **La burbuja puede tapar el badge de cantidad** del FAB. Hay que verificar el offset en pantallas de 320 px.
- **`hasOpenDialog` y el `MutationObserver`** (`:96-113`) son delicados: cualquier cambio en el ciclo de apertura del modal puede dejar el FAB oculto. Verificar apertura/cierre repetidos.

---

## 4. Espaciado entre tallas y botones de consulta

### 4.1 Diagnóstico: la causa es exacta y está en una sola línea

`ProductOptions.tsx:101`:

```jsx
<div className={isModal ? undefined : 'mb-7'}>
```

**En el modal, el bloque de tallas no tiene margen inferior. Cero.**

Y el pie de acciones (`ProductModal.tsx:409`) arranca con `pt-2` = **8 px**.

Por tanto, el hueco real entre el último botón de talla y el borde superior del pie es:

```
0 px (margen tallas) + 8 px (pt-2 del pie) = 8 px
```

Ocho píxeles. Eso es el "amontonado" que reporta el usuario, y está medido, no estimado.

Hay una asimetría que lo confirma: el bloque de color sí lleva `mb-5` en el modal (`:37`), pero el de tallas no lleva nada. No es un criterio de diseño, es un descuido.

### 4.2 Contexto histórico (para no repetir un error ya corregido)

El commit `677d7e7` arregló un problema **distinto y opuesto**: aparecía un **hueco gris grande** entre tallas y botones porque el panel de contenido no tenía `flex-1` y el sobrante del wrapper se veía con el gris del modal (`#eeecea`). Se resolvió dando `flex-1` al panel y quitando paddings.

**Consecuencia:** si ahora se añade espacio tocando el wrapper o el panel, se puede reintroducir aquel hueco gris. **La solución debe añadir el margen en el lado del contenido blanco**, no en el contenedor gris. El panel es `bg-surface` (blanco), así que un margen en el bloque de tallas es seguro.

### 4.3 Solución recomendada

| Cambio | Archivo | De | A |
|---|---|---|---|
| Margen inferior del bloque de tallas en modal | `ProductOptions.tsx:101` | `undefined` | **`mb-6`** (24 px) |
| Padding superior del pie | `ProductModal.tsx:409` | `pt-2` | **`pt-3`** (12 px) |

Hueco resultante: **24 + 12 = 36 px** entre el último botón de talla y el pie. Frente a 8 px: separación clara entre "seleccionar" y "actuar", que es la jerarquía que se pide.

Alternativa más conservadora si 36 px parece mucho: `mb-5` + `pt-3` = 32 px.

**Sobre "diferentes cantidades de tallas":** el margen va en el **bloque contenedor**, no en los botones. Por eso el espaciado es idéntico tanto si hay 3 tallas en una fila como si hay 8 en tres filas. No hace falta lógica condicional.

**Sobre el scroll:** el margen está dentro del área desplazable (el wrapper), así que se desplaza con el contenido y no se "pega" al pie. Correcto por construcción.

### 4.4 Riesgos

- **Reintroducir el hueco gris de `677d7e7`.** Mitigación: margen en el bloque de contenido (blanco), nunca en el wrapper ni en el panel.
- **Contenido corto:** con pocas tallas y descripción breve, el margen extra empuja el pie y puede dejar espacio de más. Verificar con un producto de 1 talla y sin descripción.
- **Pantallas cortas:** en `max-height: 840px` la imagen baja a 44dvh (`.mm-modal-stage`, `globals.css:543-547`), lo que da más aire al contenido. Verificar ahí también.

---

## 5. Revisión técnica previa (hallazgos transversales)

### 5.1 CSS duplicado o muerto

Tres reglas en `globals.css` **no las usa nadie** (0 referencias en `src`):

| Regla | Línea | Estado |
|---|---|---|
| `.pb-modal-actions` | 205-213 | Muerta. Era el padding del pie antiguo. **Es justo la clase que podría entrar en conflicto** si alguien la reintroduce creyendo que sigue viva. |
| `.pb-bottom-nav` | 195-203 | Muerta. |
| `.mm-collapse` (+ `> *` y `[data-open]`) | 417-434 | Muerta. Resto del buscador desplegable anterior. |

**Recomendación:** eliminarlas en Fase 2 como limpieza, o al menos dejar constancia. `.pb-modal-actions` es la más peligrosa por su nombre.

### 5.2 Breakpoints

- Un único breakpoint de ancho: **768 px** (`md:`), usado de forma consistente.
- Un breakpoint de **altura**, poco habitual y relevante aquí: `@media (max-width: 767px) and (max-height: 840px)` → `.mm-modal-stage { max-height: 44dvh }` (`globals.css:543-547`). En móviles bajos la imagen del modal se encoge y el contenido gana espacio. **Los cambios del punto 4 deben verificarse en ambos lados de ese umbral.**

### 5.3 Contenedores que limitan altura

| Contenedor | Altura | Archivo |
|---|---|---|
| Modal de producto | `h-[92dvh]` | `ProductModal.tsx:195` |
| Escenario de galería | `max-h-[54dvh]` / `44dvh` en pantallas bajas | `ProductGallery.tsx:114` + CSS |
| Hoja de la lista | `max-h-[72dvh]` | `InquiryPanel.tsx:257` |
| Cabecera | `h-[68px]` / `md:h-[84px]` | `TopAppBar.tsx:69` |

Los cuatro son los techos reales. Los puntos 1, 2 y 4 se resuelven ajustando estos valores, no la estructura.

### 5.4 Implementación anterior del tutorial

**Sí existe y es recuperable.** Commit `38ee419`, `src/components/modals/ProductModal.tsx`. Markup completo de la burbuja con flecha, animación `mm-in-pop`, clave `'inquiryHintDismissed'` y descarte al añadir. Detalle en la sección 3.1.

### 5.5 Interferencias con otras funcionalidades

- **`data-has-inquiry`**: `InquiryPanel` lo pone en `<html>` (`:56-66`) y `globals.css:169-193` lo usa para empujar `.pb-nav` y `.pb-detail-content`. Si se cambia cuándo se monta el panel, se mueve el padding inferior de todo el catálogo. **No tocar esa lógica en esta fase.**
- **`hasOpenDialog`**: al ocultar el panel con un diálogo abierto, cualquier cambio en el ciclo del modal afecta a la visibilidad del FAB.
- **`scrollLock`** y `useModalDialog`: los modales usan `<dialog>` nativo. La hoja de la lista ya lleva `data-inquiry-sheet` para no contarse a sí misma como "diálogo abierto" (`:100`). Mantener ese atributo.
- **Modo oscuro**: el punto 1 añade un riesgo nuevo (contraste del logo). El resto de cambios usan tokens existentes y no lo afectan.

---

## 6. Orden de implementación recomendado

Ordenado por riesgo creciente y por independencia entre pasos. Cada paso es verificable por separado.

| # | Paso | Archivos | Riesgo |
|---|---|---|---|
| 0 | **Commitear el estado actual** | — | Ninguno. Habilita revertir. |
| 1 | **Espaciado tallas ↔ botones** (punto 4) | `ProductOptions.tsx`, `ProductModal.tsx` | Bajo. Dos valores. |
| 2 | **Altura y filas de la hoja de lista** (punto 2) | `InquiryPanel.tsx` | Bajo. Valores + `width/height` de imagen. |
| 3 | **Logotipo: recorte + tamaño + `sizes`** (punto 1) | `public/logonuevo.webp` (nuevo asset), `TopAppBar.tsx` | Medio. Asset + cabecera. |
| 4 | **Logotipo en modo oscuro** (punto 1.4) | `TopAppBar.tsx` | Bajo. Solo `dark:`. |
| 5 | **Unificar y restaurar el tutorial flotante** (punto 3) | `InquiryPanel.tsx`, `ProductModal.tsx` | **Alto.** Dos superficies + estado + localStorage. |
| 6 | **Limpieza de CSS muerto** | `globals.css` | Bajo, pero hacerlo al final para no mezclar. |

**Por qué este orden:** los pasos 1 y 2 son ajustes de valores con efecto visible inmediato y sin estado — sirven para confirmar que el ciclo de verificación funciona. El 3 y el 4 van juntos conceptualmente (asset y contraste). El 5 se deja para el final porque es el único que toca lógica de estado compartida y el que más fácilmente puede romper algo que hoy funciona.

---

## 7. Criterios de aceptación

Verificación manual (no hay tests que cubran esto). Viewports: **320, 360, 390, 768, 1280 px**, en claro y oscuro.

### Punto 1 — Logotipo
- [ ] El subtítulo "UNIFORMES MÉDICOS" es legible a simple vista en un móvil de 360 px.
- [ ] El logo no se deforma ni se recorta (proporción 3:1 o 4,19:1 según el asset, sin estirar).
- [ ] La cabecera no se siente apretada: hay aire visible arriba y abajo del logo.
- [ ] A 320 px, logo y botón de búsqueda no se solapan.
- [ ] En escritorio, nav izquierda y buscador derecho siguen alineados; la cabecera no crece.
- [ ] El logo se ve nítido en pantalla 2x/3x (confirma que `sizes` está bien).
- [ ] **Modo oscuro:** la marca es visible.

### Punto 2 — Hoja de «Tu lista»
- [ ] Con 6+ productos, la hoja ocupa ~88dvh y las fotos se distinguen con claridad.
- [ ] Nombre, color y talla se leen sin esfuerzo.
- [ ] Hay scroll vertical y llega hasta el último producto.
- [ ] El botón de WhatsApp y «Vaciar» están siempre visibles sin hacer scroll.
- [ ] El asa arrastra y cierra; tocar el fondo cierra.
- [ ] Las miniaturas no se ven borrosas (confirma `width`/`height` actualizados).
- [ ] Con 1 solo producto, la hoja no queda desproporcionadamente alta.

### Punto 3 — Tutorial flotante
- [ ] Al añadir un producto desde el modal, hay confirmación en el modal.
- [ ] Al cerrar el modal, aparece **una** burbuja flotante con flecha apuntando al FAB.
- [ ] La burbuja se cierra a mano y también sola.
- [ ] Tras cerrarla, **no vuelve a aparecer** al recargar ni en otra página.
- [ ] **No aparecen dos avisos a la vez** (confirma la unificación de claves).
- [ ] No bloquea el toque en el FAB ni en el resto de la página.
- [ ] Un usuario que vuelve con productos guardados **no** ve la burbuja si ya la descartó.

### Punto 4 — Espaciado tallas ↔ botones
- [ ] Hueco visible y claro (~32-36 px) entre la última talla y el pie.
- [ ] Igual con 3 tallas en una fila y con 8 en tres filas.
- [ ] Al hacer scroll dentro del modal, el espacio se mantiene (no se pega al pie).
- [ ] **No reaparece el hueco gris** de `677d7e7` entre contenido y pie.
- [ ] Verificado en pantalla baja (< 840 px de alto), donde la imagen baja a 44dvh.
- [ ] Producto con 1 talla y sin descripción: sin espacio muerto excesivo.

### Transversal
- [ ] `npx tsc --noEmit` sin errores.
- [ ] `npm run build` correcto.
- [ ] Rutas `/`, `/categories`, `/favorites`, `/product?id=...` responden 200.
- [ ] Los tests existentes siguen pasando.
- [ ] El padding inferior del catálogo (`data-has-inquiry`) se comporta igual que antes.

---

## 8. Fuera de alcance de esta fase

- Rediseño de la marca o del logotipo en sí (solo tamaño, recorte y contraste).
- Cambios en el flujo de WhatsApp o en el formato del mensaje.
- Reestructurar el grid de la cabecera (no hace falta: hay espacio medido).
- Reimplementar el scroll de la hoja (ya funciona).
- Añadir tests automatizados de UI (no hay infraestructura; se propone aparte si se quiere).

---

**Siguiente paso:** aprobar este plan para pasar a la Fase 2 (implementación), en el orden de la sección 6.