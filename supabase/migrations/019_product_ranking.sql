-- Fase 52 — Ordenamiento inteligente del catálogo (puntuación, exploración y rotación).
--
-- Qué añade sobre la analítica existente (015 / 016):
--   · Una puntuación de popularidad compuesta por producto:
--       35 % tasa de apertura del modal sobre impresiones
--       35 % tasa de incorporación a la lista de consulta sobre impresiones
--       15 % novedad del producto (30 días)
--       15 % disponibilidad de tallas
--     Las tasas se suavizan con un prior bayesiano (20 impresiones equivalentes)
--     para que un producto con muy pocas impresiones no dispare una puntuación
--     artificial. Solo cuentan los últimos 30 días, con decaimiento (vida media
--     de 14 días) para que el interés reciente pese más.
--   · Una puntuación relativa dentro de cada categoría (`category_score`), para
--     que un producto popular de una categoría no desplace a los de otra.
--   · Una prioridad de exploración (`exploration_priority`) para los productos
--     con pocos datos: cuanta menos confianza, más oportunidad de exposición.
--   · Una clave de rotación diaria estable (`rotation_key`): el orden cambia
--     como mucho una vez al día (hora de Lima), nunca durante la navegación.
--
-- Privacidad: la vista pública expone SOLO índices normalizados (0..1), nunca
-- conteos ni sesiones. Los conteos siguen siendo exclusivos del panel admin.
--
-- Rendimiento: la vista lee de una foto (`product_ranking_snapshot`) si tiene
-- menos de 10 minutos; si no, calcula en vivo. `refresh_product_ranking()`
-- actualiza la foto y puede llamarse desde el panel o desde un cron.
--
-- Idempotente: se puede ejecutar varias veces sin error.

-- ── 1. Índice para la ventana de 30 días ────────────────────────────────────
CREATE INDEX IF NOT EXISTS product_events_rank_idx
  ON public.product_events (product_id, event_type, created_at DESC)
  WHERE product_id IS NOT NULL;

-- ── 2. Cálculo de la puntuación (solo agregados, sin conteos expuestos) ─────
CREATE OR REPLACE FUNCTION public.compute_product_ranking()
RETURNS TABLE (
  product_id           uuid,
  category             text,
  open_rate            numeric,
  add_rate             numeric,
  novelty              numeric,
  size_score           numeric,
  score                numeric,
  category_score       numeric,
  confidence           numeric,
  rotation_key         numeric,
  exploration_priority numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
WITH ev AS (
  SELECT
    e.product_id,
    e.event_type,
    power(0.5, extract(epoch FROM (now() - e.created_at)) / 86400.0 / 14.0) AS decay
  FROM public.product_events e
  WHERE e.product_id IS NOT NULL
    AND e.created_at > now() - interval '30 days'
),
agg AS (
  SELECT
    product_id,
    sum(CASE WHEN event_type = 'view'         THEN decay ELSE 0 END) AS impressions,
    sum(CASE WHEN event_type = 'modal_open'   THEN decay ELSE 0 END) AS modal_opens,
    sum(CASE WHEN event_type = 'add_to_list'  THEN decay ELSE 0 END) AS add_to_list,
    sum(CASE WHEN event_type IN ('inquiry', 'inquiry_list') THEN decay ELSE 0 END) AS inquiries
  FROM ev
  GROUP BY product_id
),
globals AS (
  SELECT
    COALESCE(sum(modal_opens) / NULLIF(sum(impressions), 0), 0) AS g_open,
    COALESCE(sum(add_to_list) / NULLIF(sum(impressions), 0), 0) AS g_add
  FROM agg
),
base AS (
  SELECT
    p.id AS product_id,
    p.category::text AS category,
    COALESCE(a.impressions, 0) AS impressions,
    COALESCE(a.modal_opens, 0) AS modal_opens,
    COALESCE(a.add_to_list, 0) AS add_to_list,
    g.g_open,
    g.g_add,
    -- Suavizado bayesiano: K = 20 impresiones equivalentes del promedio global.
    least(1.0, (COALESCE(a.modal_opens, 0) + 20.0 * g.g_open)
               / (COALESCE(a.impressions, 0) + 20.0)) AS open_rate,
    least(1.0, (COALESCE(a.add_to_list, 0) + 20.0 * g.g_add)
               / (COALESCE(a.impressions, 0) + 20.0)) AS add_rate,
    -- Novedad: 1 el día de creación, 0 a los 30 días.
    greatest(0.0, 1.0 - extract(epoch FROM (now() - p.created_at)) / (30 * 86400.0)) AS novelty,
    -- Disponibilidad de tallas: fracción de la corrida completa (XS..XXL = 6).
    CASE
      WHEN p.status = 'Agotado' THEN 0.0
      ELSE least(1.0, cardinality(coalesce(p.sizes, '{}'::text[])) / 6.0)
    END AS size_score,
    -- Confianza: 0 sin impresiones, tiende a 1 con muchas.
    COALESCE(a.impressions, 0) / (COALESCE(a.impressions, 0) + 20.0) AS confidence,
    -- Rotación diaria estable (mismo día → mismo orden).
    ((hashtext(p.id::text || to_char(now() AT TIME ZONE 'America/Lima', 'YYYY-MM-DD')) & 1023) / 1024.0) AS rotation_key
  FROM public.products p
  LEFT JOIN agg a ON a.product_id = p.id
  CROSS JOIN globals g
  WHERE p.status IS DISTINCT FROM 'Oculto'
),
scored AS (
  SELECT
    b.*,
    (0.35 * b.open_rate + 0.35 * b.add_rate + 0.15 * b.novelty + 0.15 * b.size_score) AS score
  FROM base b
),
ranked AS (
  SELECT
    s.*,
    CASE
      WHEN count(*) OVER (PARTITION BY s.category) <= 1 THEN 1.0
      ELSE 1.0 - (rank() OVER (PARTITION BY s.category ORDER BY s.score DESC) - 1)::numeric
                 / (count(*) OVER (PARTITION BY s.category) - 1)
    END AS category_score
  FROM scored s
)
SELECT
  r.product_id,
  r.category,
  round(r.open_rate::numeric, 4),
  round(r.add_rate::numeric, 4),
  round(r.novelty::numeric, 4),
  round(r.size_score::numeric, 4),
  round(r.score::numeric, 4),
  round(r.category_score::numeric, 4),
  round(r.confidence::numeric, 4),
  round(r.rotation_key::numeric, 4),
  round(
    (1.0 - r.confidence)
    * (0.5 + 0.5 * r.novelty)
    * (0.5 + 0.5 * r.size_score)
    * (0.75 + 0.25 * r.rotation_key),
    4
  ) AS exploration_priority
FROM ranked r;
$$;

REVOKE ALL ON FUNCTION public.compute_product_ranking() FROM public;

-- ── 3. Foto periódica del ranking ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.product_ranking_snapshot (
  product_id           uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  category             text,
  open_rate            numeric,
  add_rate             numeric,
  novelty              numeric,
  size_score           numeric,
  score                numeric,
  category_score       numeric,
  confidence           numeric,
  rotation_key         numeric,
  exploration_priority numeric,
  computed_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.product_ranking_snapshot IS
  'Foto periódica del ranking inteligente. Solo la lee la vista product_ranking (security definer).';

ALTER TABLE public.product_ranking_snapshot ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.refresh_product_ranking()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'solo administradores';
  END IF;

  DELETE FROM public.product_ranking_snapshot;

  INSERT INTO public.product_ranking_snapshot
    (product_id, category, open_rate, add_rate, novelty, size_score, score,
     category_score, confidence, rotation_key, exploration_priority, computed_at)
  SELECT product_id, category, open_rate, add_rate, novelty, size_score, score,
         category_score, confidence, rotation_key, exploration_priority, now()
  FROM public.compute_product_ranking();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_product_ranking() FROM public;
GRANT EXECUTE ON FUNCTION public.refresh_product_ranking() TO authenticated;

-- ── 4. Vista pública del ranking (solo índices 0..1) ────────────────────────
CREATE OR REPLACE VIEW public.product_ranking
WITH (security_invoker = false)
AS
WITH fresh AS (
  SELECT
    product_id, category, open_rate, add_rate, novelty, size_score, score,
    category_score, confidence, rotation_key, exploration_priority, computed_at
  FROM public.product_ranking_snapshot
  WHERE computed_at > now() - interval '10 minutes'
),
live AS (
  SELECT
    c.product_id, c.category, c.open_rate, c.add_rate, c.novelty, c.size_score,
    c.score, c.category_score, c.confidence, c.rotation_key, c.exploration_priority,
    now() AS computed_at
  FROM public.compute_product_ranking() c
  WHERE NOT EXISTS (SELECT 1 FROM fresh f WHERE f.product_id = c.product_id)
)
SELECT * FROM fresh
UNION ALL
SELECT * FROM live;

REVOKE ALL ON public.product_ranking FROM public;
GRANT SELECT ON public.product_ranking TO anon, authenticated;

COMMENT ON VIEW public.product_ranking IS
  'Ranking inteligente del catálogo. Solo índices normalizados (0..1); sin conteos ni sesiones.';

-- ── 5. Lectura para el panel (solo admin, con conteos reales) ───────────────
CREATE OR REPLACE FUNCTION public.analytics_ranking()
RETURNS TABLE (
  product_id           uuid,
  product_name         text,
  image_url            text,
  category             text,
  status               text,
  created_at           timestamptz,
  views                bigint,
  modal_opens          bigint,
  add_to_list          bigint,
  inquiries            bigint,
  open_rate            numeric,
  add_rate             numeric,
  novelty              numeric,
  size_score           numeric,
  score                numeric,
  category_score       numeric,
  confidence           numeric,
  exploration_priority numeric,
  computed_at          timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'solo administradores';
  END IF;

  RETURN QUERY
  WITH ev AS (
    SELECT e.product_id, e.event_type
    FROM public.product_events e
    WHERE e.product_id IS NOT NULL
      AND e.created_at > now() - interval '30 days'
  ),
  counts AS (
    SELECT
      product_id,
      count(*) FILTER (WHERE event_type = 'view')::bigint AS views,
      count(*) FILTER (WHERE event_type = 'modal_open')::bigint AS modal_opens,
      count(*) FILTER (WHERE event_type = 'add_to_list')::bigint AS add_to_list,
      count(*) FILTER (WHERE event_type IN ('inquiry', 'inquiry_list'))::bigint AS inquiries
    FROM ev
    GROUP BY product_id
  )
  SELECT
    p.id,
    p.name::text,
    p.image_url::text,
    p.category::text,
    p.status::text,
    p.created_at,
    COALESCE(c.views, 0),
    COALESCE(c.modal_opens, 0),
    COALESCE(c.add_to_list, 0),
    COALESCE(c.inquiries, 0),
    r.open_rate,
    r.add_rate,
    r.novelty,
    r.size_score,
    r.score,
    r.category_score,
    r.confidence,
    r.exploration_priority,
    r.computed_at
  FROM public.products p
  LEFT JOIN counts c ON c.product_id = p.id
  LEFT JOIN public.product_ranking r ON r.product_id = p.id
  WHERE p.status IS DISTINCT FROM 'Oculto'
  ORDER BY COALESCE(r.score, 0) DESC, p.name;
END;
$$;

REVOKE ALL ON FUNCTION public.analytics_ranking() FROM public;
GRANT EXECUTE ON FUNCTION public.analytics_ranking() TO authenticated;

-- ── 6. La vista antigua se conserva como respaldo ───────────────────────────
-- `product_popularity` (015) sigue existiendo para no romper consultas antiguas.
