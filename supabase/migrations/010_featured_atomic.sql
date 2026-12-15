-- Fase 34 — Guardado atómico de productos destacados.
--
-- Antes el panel hacía dos pasos por separado:
--   1. `UPDATE products SET is_featured = false` a TODOS los productos.
--   2. Marcar uno por uno los seleccionados.
-- Si el paso 2 fallaba a medias (red, RLS), la tienda se quedaba sin destacados
-- o con solo una parte. Ahora una única función hace todo en una transacción y
-- comprueba que quien llama es administrador.
--
-- Requisito: 004_admin_roles.sql aplicada (crea `public.is_admin()`).
-- Idempotente.

CREATE OR REPLACE FUNCTION public.set_featured_products(p_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids uuid[] := coalesce(p_ids, ARRAY[]::uuid[]);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Solo un administrador puede cambiar los destacados.'
      USING ERRCODE = '42501';
  END IF;

  IF array_length(v_ids, 1) > 10 THEN
    RAISE EXCEPTION 'Máximo 10 productos destacados.' USING ERRCODE = '22023';
  END IF;

  -- Quita el destacado solo a los que ya no están en la lista.
  UPDATE public.products
  SET is_featured = false, order_index = 0
  WHERE is_featured = true
    AND NOT (id = ANY(v_ids));

  -- Marca los seleccionados respetando el orden recibido (1.º = order_index 0).
  UPDATE public.products
  SET is_featured = true,
      order_index = t.pos - 1
  FROM unnest(v_ids) WITH ORDINALITY AS t(id, pos)
  WHERE public.products.id = t.id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_featured_products(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.set_featured_products(uuid[]) TO authenticated;
