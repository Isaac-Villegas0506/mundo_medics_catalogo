-- Fase 34 — Género de la prenda como campo propio.
--
-- Antes "Varón", "Mujer" y "Unisex" vivían dentro de `tags` y se pintaban como
-- una etiqueta más. Ahora son una pregunta obligatoria al crear/editar un
-- producto ("¿Para quién es la prenda?") y se guardan en `gender`.
--
-- Valores esperados: 'Hombre' | 'Mujer' | 'Unisex' (o NULL en datos antiguos).
-- Idempotente: se puede ejecutar varias veces sin error.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS gender text;

COMMENT ON COLUMN public.products.gender IS
  'Público de la prenda: Hombre, Mujer o Unisex. Independiente de las etiquetas (tags).';

-- Migración de los datos existentes: si un producto tenía el antiguo tag de
-- género, se pasa a `gender` (Varón -> Hombre) y se quita de `tags`.
UPDATE public.products
SET gender = CASE
  WHEN 'Mujer' = ANY(tags) THEN 'Mujer'
  WHEN 'Varón' = ANY(tags) OR 'Hombre' = ANY(tags) THEN 'Hombre'
  WHEN 'Unisex' = ANY(tags) THEN 'Unisex'
  ELSE gender
END
WHERE gender IS NULL
  AND tags && ARRAY['Varón', 'Hombre', 'Mujer', 'Unisex'];

UPDATE public.products
SET tags = array_remove(
            array_remove(
              array_remove(
                array_remove(tags, 'Varón'),
                'Hombre'),
              'Mujer'),
            'Unisex')
WHERE tags && ARRAY['Varón', 'Hombre', 'Mujer', 'Unisex'];
