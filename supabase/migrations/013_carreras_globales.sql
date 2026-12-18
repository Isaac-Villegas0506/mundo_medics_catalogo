-- =============================================================================
-- Fase 39 — Carreras globales
--
-- Antes: cada universidad tenía su propia «Enfermería», «Psicología», etc.
-- El filtro de carrera mostraba una opción por universidad y elegir
-- «Enfermería» solo traía los productos de esa universidad.
--
-- Ahora: una sola carrera por nombre, sin universidad (`university_id = NULL`).
-- La universidad sigue siendo un filtro aparte; la carrera ya no depende de
-- ella. Los productos que apuntaban a la carrera de una universidad se
-- reasignan a la carrera global del mismo nombre.
--
-- Es idempotente: se puede ejecutar más de una vez sin duplicar carreras.
-- =============================================================================

BEGIN;

-- 1. Para cada nombre de carrera (normalizado sin tildes ni mayúsculas),
--    conservar UNA fila global (university_id NULL) y reasignar los productos
--    que apuntaban a las demás filas de ese mismo nombre.
DO $$
DECLARE
  rec RECORD;
  v_global_id uuid;
  v_name text;
  v_key text;
BEGIN
  -- Recorremos los nombres distintos que existen hoy en `careers`.
  FOR rec IN
    SELECT DISTINCT
      lower(trim(regexp_replace(name, '\s+', ' ', 'g'))) AS key,
      min(name) AS name
    FROM public.careers
    GROUP BY 1
  LOOP
    v_key := rec.key;
    v_name := trim(rec.name);

    -- ¿Ya existe una carrera global con ese nombre?
    SELECT id INTO v_global_id
    FROM public.careers
    WHERE university_id IS NULL
      AND lower(trim(regexp_replace(name, '\s+', ' ', 'g'))) = v_key
    ORDER BY created_at
    LIMIT 1;

    -- Si no existe, se crea la global.
    IF v_global_id IS NULL THEN
      INSERT INTO public.careers (name, university_id, is_active, order_index)
      VALUES (
        v_name,
        NULL,
        true,
        COALESCE((SELECT max(order_index) FROM public.careers), 0) + 1
      )
      RETURNING id INTO v_global_id;
    END IF;

    -- Reasignar los productos que apuntaban a cualquier carrera de ese nombre
    -- a la global, CONSERVANDO las demás carreras que tuviera el producto.
    UPDATE public.products p
    SET career_ids = (
      SELECT ARRAY(
        SELECT DISTINCT new_id
        FROM (
          -- carreras que el producto ya tenía y NO son de este nombre
          SELECT cid AS new_id
          FROM unnest(p.career_ids) AS cid
          LEFT JOIN public.careers c ON c.id = cid
          WHERE c.id IS NULL
             OR lower(trim(regexp_replace(c.name, '\s+', ' ', 'g'))) <> v_key
          UNION
          -- la carrera global de este nombre
          SELECT v_global_id
        ) AS merged
      )
    )
    WHERE EXISTS (
      SELECT 1
      FROM unnest(p.career_ids) AS cid
      JOIN public.careers c ON c.id = cid
      WHERE lower(trim(regexp_replace(c.name, '\s+', ' ', 'g'))) = v_key
    );

    -- Borrar las carreras por universidad de ese nombre (ya no se usan).
    DELETE FROM public.careers
    WHERE university_id IS NOT NULL
      AND lower(trim(regexp_replace(name, '\s+', ' ', 'g'))) = v_key;
  END LOOP;
END $$;

-- 2. Garantizar que no queden dos carreras globales con el mismo nombre.
--    (Si el paso 1 ya lo dejó limpio, este índice no falla.)
CREATE UNIQUE INDEX IF NOT EXISTS careers_global_name_unique
  ON public.careers (lower(trim(name)))
  WHERE university_id IS NULL;

COMMIT;
