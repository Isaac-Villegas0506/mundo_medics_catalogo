-- Fase 43 — Analítica de producto: eventos, popularidad y vistas del panel.
--
-- Qué resuelve:
--   · Registra interacciones reales por producto (vista, apertura de modal,
--     consulta individual y consulta desde lista).
--   · Expone un índice de popularidad con decaimiento temporal y un pequeño
--     impulso de exploración para que un producto nuevo no quede enterrado.
--   · Deja las estadísticas completas solo para administradores (RLS), y al
--     público solo el número de orden (sin conteos).
--
-- Privacidad: no se guarda IP, user-agent ni datos personales. Solo un
-- identificador de sesión anónimo (UUID aleatorio del navegador), el tipo de
-- evento, el origen y la fecha. Se acota el largo de cada texto.
--
-- Idempotente: se puede ejecutar varias veces sin error.

-- ── 1. Tabla de eventos ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.product_events (
  id          bigserial PRIMARY KEY,
  product_id  uuid REFERENCES public.products(id) ON DELETE CASCADE,
  event_type  text NOT NULL,
  source      text NOT NULL DEFAULT 'catalog',
  session_id  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_events_type_check
    CHECK (event_type IN ('view', 'modal_open', 'inquiry', 'inquiry_list', 'inquiry_list_batch'))
);

CREATE INDEX IF NOT EXISTS product_events_product_idx
  ON public.product_events (product_id, event_type);
CREATE INDEX IF NOT EXISTS product_events_created_idx
  ON public.product_events (created_at DESC);
CREATE INDEX IF NOT EXISTS product_events_dedupe_idx
  ON public.product_events (product_id, event_type, session_id, created_at DESC);

COMMENT ON TABLE public.product_events IS
  'Una fila por interacción de producto. Sin datos personales: solo sesión anónima, tipo, origen y fecha.';

-- ── 2. RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE public.product_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Solo admin lee product_events" ON public.product_events;
CREATE POLICY "Solo admin lee product_events"
  ON public.product_events FOR SELECT
  USING (public.is_admin());

-- La escritura NO se abre a anon: entra solo por las funciones SECURITY DEFINER
-- de abajo, que validan el tipo de evento y aplican el antiduplicado.

-- ── 3. Funciones de registro (SECURITY DEFINER) ─────────────────────────────

-- Un evento puntual: vista, apertura de modal o consulta individual.
CREATE OR REPLACE FUNCTION public.log_product_event(
  p_product_id uuid,
  p_event_type text,
  p_source     text DEFAULT 'catalog',
  p_session_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type   text := lower(coalesce(p_event_type, ''));
  v_source text := left(coalesce(nullif(p_source, ''), 'catalog'), 40);
  v_sess   text := left(nullif(p_session_id, ''), 64);
BEGIN
  IF v_type NOT IN ('view', 'modal_open', 'inquiry') THEN
    RAISE EXCEPTION 'tipo de evento no permitido: %', v_type;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN
    RETURN;
  END IF;

  -- Antiduplicado: el mismo evento, del mismo producto y de la misma sesión
  -- dentro de 30 s se ignora. Protege frente a re-renders de React.
  IF v_sess IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.product_events
    WHERE product_id = p_product_id
      AND event_type = v_type
      AND session_id = v_sess
      AND created_at > now() - interval '30 seconds'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.product_events (product_id, event_type, source, session_id)
  VALUES (p_product_id, v_type, v_source, v_sess);
END;
$$;

-- Envío de una lista de consulta: una fila de lote (product_id NULL) más una
-- fila 'inquiry_list' por cada producto de la lista. Así el total de consultas
-- de cada producto incluye las que llegaron dentro de una lista.
CREATE OR REPLACE FUNCTION public.log_inquiry_list(
  p_product_ids uuid[],
  p_source      text DEFAULT 'inquiry_panel',
  p_session_id  text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text := left(coalesce(nullif(p_source, ''), 'inquiry_panel'), 40);
  v_sess   text := left(nullif(p_session_id, ''), 64);
  v_id     uuid;
BEGIN
  IF p_product_ids IS NULL OR array_length(p_product_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  -- Lote: una sola fila por envío de lista.
  INSERT INTO public.product_events (product_id, event_type, source, session_id)
  VALUES (NULL, 'inquiry_list_batch', v_source, v_sess);

  -- Una fila por producto, solo si existe y no está repetido en la lista.
  FOREACH v_id IN ARRAY p_product_ids LOOP
    IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = v_id) THEN
      CONTINUE;
    END IF;

    IF v_sess IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.product_events
      WHERE product_id = v_id
        AND event_type = 'inquiry_list'
        AND session_id = v_sess
        AND created_at > now() - interval '30 seconds'
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.product_events (product_id, event_type, source, session_id)
    VALUES (v_id, 'inquiry_list', v_source, v_sess);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.log_product_event(uuid, text, text, text) FROM public;
REVOKE ALL ON FUNCTION public.log_inquiry_list(uuid[], text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.log_product_event(uuid, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_inquiry_list(uuid[], text, text) TO anon, authenticated;

-- ── 4. Índice de popularidad (público: solo el número de orden) ─────────────
-- Peso por interacción: consulta 5 · consulta en lista 4 · modal 3 · vista 1.
-- Cada evento pesa la mitad a los 14 días (vida media).
-- Impulso de exploración: un producto de menos de 21 días recibe hasta +6 que
-- decae linealmente; además hay una rotación diaria de hasta +0.75 por hash
-- estable (mismo día → mismo orden, sin parpadeo).
CREATE OR REPLACE VIEW public.product_popularity
WITH (security_invoker = false)
AS
WITH ev AS (
  SELECT
    e.product_id,
    CASE e.event_type
      WHEN 'view'         THEN 1.0
      WHEN 'modal_open'   THEN 3.0
      WHEN 'inquiry'      THEN 5.0
      WHEN 'inquiry_list' THEN 4.0
      ELSE 0.0
    END AS weight,
    e.created_at
  FROM public.product_events e
  WHERE e.product_id IS NOT NULL
    AND e.created_at > now() - interval '90 days'
),
agg AS (
  SELECT
    product_id,
    sum(
      weight * power(0.5, extract(epoch FROM (now() - created_at)) / 86400.0 / 14.0)
    ) AS decayed
  FROM ev
  GROUP BY product_id
)
SELECT
  p.id AS product_id,
  round(
    coalesce(a.decayed, 0)
    + CASE
        WHEN p.created_at > now() - interval '21 days'
          THEN 6.0 * (1.0 - extract(epoch FROM (now() - p.created_at)) / (21 * 86400.0))
        ELSE 0.0
      END
    + ((hashtext(p.id::text || to_char(now(), 'YYYY-MM-DD')) & 1023) / 1024.0) * 0.75,
    3
  ) AS popularity
FROM public.products p
LEFT JOIN agg a ON a.product_id = p.id;

REVOKE ALL ON public.product_popularity FROM public;
GRANT SELECT ON public.product_popularity TO anon, authenticated;

-- ── 5. Estadísticas completas (solo admin: RLS de product_events) ───────────
CREATE OR REPLACE VIEW public.product_analytics
WITH (security_invoker = true)
AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  p.image_url,
  p.category,
  p.status,
  count(*) FILTER (WHERE e.event_type = 'view')::int          AS views,
  count(*) FILTER (WHERE e.event_type = 'modal_open')::int    AS modal_opens,
  count(*) FILTER (WHERE e.event_type = 'inquiry')::int       AS inquiries,
  count(*) FILTER (WHERE e.event_type = 'inquiry_list')::int  AS inquiry_list,
  (
    count(*) FILTER (WHERE e.event_type = 'inquiry')
    + count(*) FILTER (WHERE e.event_type = 'inquiry_list')
  )::int AS total_inquiries,
  max(e.created_at) AS last_event_at
FROM public.products p
LEFT JOIN public.product_events e
  ON e.product_id = p.id
 AND e.created_at > now() - interval '90 days'
GROUP BY p.id, p.name, p.image_url, p.category, p.status;

REVOKE ALL ON public.product_analytics FROM anon;
GRANT SELECT ON public.product_analytics TO authenticated;

-- Totales globales para las tarjetas del panel.
CREATE OR REPLACE VIEW public.product_analytics_totals
WITH (security_invoker = true)
AS
SELECT
  count(*) FILTER (WHERE event_type = 'view')::int          AS views,
  count(*) FILTER (WHERE event_type = 'modal_open')::int    AS modal_opens,
  count(*) FILTER (WHERE event_type = 'inquiry')::int       AS inquiries,
  count(*) FILTER (WHERE event_type = 'inquiry_list')::int  AS inquiry_list,
  count(*) FILTER (WHERE event_type = 'inquiry_list_batch')::int AS inquiry_lists,
  count(DISTINCT session_id)::int AS sessions
FROM public.product_events
WHERE created_at > now() - interval '90 days';

REVOKE ALL ON public.product_analytics_totals FROM anon;
GRANT SELECT ON public.product_analytics_totals TO authenticated;

-- Serie diaria por producto (para el gráfico de evolución).
CREATE OR REPLACE VIEW public.product_events_daily
WITH (security_invoker = true)
AS
SELECT
  product_id,
  date_trunc('day', created_at AT TIME ZONE 'America/Lima')::date AS day,
  event_type,
  count(*)::int AS total
FROM public.product_events
WHERE product_id IS NOT NULL
GROUP BY 1, 2, 3;

REVOKE ALL ON public.product_events_daily FROM anon;
GRANT SELECT ON public.product_events_daily TO authenticated;
