-- Fase 48 — Analítica avanzada: búsquedas, embudo, visitantes únicos y períodos.
--
-- Amplía la tabla `product_events` de la migración 015 sin romper nada:
--   · Añade `visitor_id` (seudónimo persistente en localStorage), `metadata`
--     (jsonb con el texto buscado, nº de resultados, etc.), `duration_ms`
--     (tiempo con el modal abierto) e `inquiry_id` (agrupa una consulta).
--   · Amplía los tipos de evento permitidos: búsqueda, búsqueda sin resultados,
--     clic en tarjeta, añadir/quitar de lista, filtro aplicado, compartir.
--   · Añade funciones RPC de lectura con período (p_from / p_to) que solo
--     responden a administradores (comprueban public.is_admin()).
--
-- Privacidad: no se guarda IP, user-agent ni datos personales. `visitor_id` es
-- un UUID aleatorio del navegador, sin relación con la identidad de la persona.
--
-- Idempotente: se puede ejecutar varias veces sin error.

-- ── 1. Columnas nuevas en product_events ────────────────────────────────────
ALTER TABLE public.product_events ADD COLUMN IF NOT EXISTS visitor_id  text;
ALTER TABLE public.product_events ADD COLUMN IF NOT EXISTS metadata    jsonb;
ALTER TABLE public.product_events ADD COLUMN IF NOT EXISTS duration_ms integer;
ALTER TABLE public.product_events ADD COLUMN IF NOT EXISTS inquiry_id  text;

-- Índices para las consultas analíticas.
CREATE INDEX IF NOT EXISTS product_events_visitor_idx
  ON public.product_events (visitor_id);
CREATE INDEX IF NOT EXISTS product_events_session_idx
  ON public.product_events (session_id);
CREATE INDEX IF NOT EXISTS product_events_type_created_idx
  ON public.product_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS product_events_inquiry_idx
  ON public.product_events (inquiry_id) WHERE inquiry_id IS NOT NULL;

-- Ampliar los tipos de evento permitidos.
ALTER TABLE public.product_events DROP CONSTRAINT IF EXISTS product_events_type_check;
ALTER TABLE public.product_events ADD CONSTRAINT product_events_type_check
  CHECK (event_type IN (
    'view', 'modal_open', 'inquiry', 'inquiry_list', 'inquiry_list_batch',
    'search', 'search_no_results', 'card_click', 'add_to_list',
    'remove_from_list', 'filter_apply', 'share'
  ));

COMMENT ON COLUMN public.product_events.visitor_id IS
  'UUID anónimo persistente del navegador. No identifica a ninguna persona.';
COMMENT ON COLUMN public.product_events.metadata IS
  'Datos del evento: texto buscado, nº de resultados, filtro aplicado, etc.';
COMMENT ON COLUMN public.product_events.duration_ms IS
  'Tiempo (ms) que el modal de características estuvo abierto.';
COMMENT ON COLUMN public.product_events.inquiry_id IS
  'Identificador que agrupa los eventos de una misma consulta o lista.';

-- ── 2. Funciones de registro (SECURITY DEFINER) ─────────────────────────────

-- Reemplaza la versión de 015 añadiendo visitor_id y metadata.
DROP FUNCTION IF EXISTS public.log_product_event(uuid, text, text, text);
CREATE OR REPLACE FUNCTION public.log_product_event(
  p_product_id uuid,
  p_event_type text,
  p_source     text DEFAULT 'catalog',
  p_session_id text DEFAULT NULL,
  p_visitor_id text DEFAULT NULL,
  p_metadata   jsonb DEFAULT NULL,
  p_duration_ms integer DEFAULT NULL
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
  v_vis    text := left(nullif(p_visitor_id, ''), 64);
BEGIN
  IF v_type NOT IN ('view', 'modal_open', 'inquiry', 'card_click',
                    'add_to_list', 'remove_from_list', 'share') THEN
    RAISE EXCEPTION 'tipo de evento no permitido: %', v_type;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN
    RETURN;
  END IF;

  -- Antiduplicado: mismo evento, producto y sesión dentro de 30 s se ignora.
  IF v_sess IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.product_events
    WHERE product_id = p_product_id
      AND event_type = v_type
      AND session_id = v_sess
      AND created_at > now() - interval '30 seconds'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.product_events
    (product_id, event_type, source, session_id, visitor_id, metadata, duration_ms)
  VALUES
    (p_product_id, v_type, v_source, v_sess, v_vis,
     CASE WHEN p_metadata IS NULL THEN NULL
          ELSE jsonb_strip_nulls(p_metadata) END,
     CASE WHEN p_duration_ms IS NULL THEN NULL
          ELSE greatest(0, least(p_duration_ms, 3600000)) END);
END;
$$;

-- Registro de búsqueda (con o sin resultados). product_id NULL.
CREATE OR REPLACE FUNCTION public.log_search(
  p_query      text,
  p_results    integer DEFAULT 0,
  p_source     text DEFAULT 'search',
  p_session_id text DEFAULT NULL,
  p_visitor_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_query text := left(trim(coalesce(p_query, '')), 120);
  v_sess  text := left(nullif(p_session_id, ''), 64);
  v_vis   text := left(nullif(p_visitor_id, ''), 64);
  v_res   integer := greatest(0, coalesce(p_results, 0));
BEGIN
  IF length(v_query) < 2 THEN
    RETURN;
  END IF;

  -- Antiduplicado: la misma búsqueda de la misma sesión en 20 s no se repite.
  IF v_sess IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.product_events
    WHERE event_type IN ('search', 'search_no_results')
      AND session_id = v_sess
      AND metadata->>'query' = v_query
      AND created_at > now() - interval '20 seconds'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.product_events
    (product_id, event_type, source, session_id, visitor_id, metadata)
  VALUES
    (NULL,
     CASE WHEN v_res = 0 THEN 'search_no_results' ELSE 'search' END,
     left(coalesce(nullif(p_source, ''), 'search'), 40),
     v_sess, v_vis,
     jsonb_build_object('query', v_query, 'results', v_res));
END;
$$;

-- Evento de cliente sin producto (filtro aplicado, etc.).
CREATE OR REPLACE FUNCTION public.log_client_event(
  p_event_type text,
  p_source     text DEFAULT 'catalog',
  p_session_id text DEFAULT NULL,
  p_visitor_id text DEFAULT NULL,
  p_metadata   jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text := lower(coalesce(p_event_type, ''));
  v_sess text := left(nullif(p_session_id, ''), 64);
  v_vis  text := left(nullif(p_visitor_id, ''), 64);
BEGIN
  IF v_type NOT IN ('filter_apply') THEN
    RAISE EXCEPTION 'tipo de evento no permitido: %', v_type;
  END IF;

  INSERT INTO public.product_events
    (product_id, event_type, source, session_id, visitor_id, metadata)
  VALUES
    (NULL, v_type, left(coalesce(nullif(p_source, ''), 'catalog'), 40),
     v_sess, v_vis,
     CASE WHEN p_metadata IS NULL THEN NULL ELSE jsonb_strip_nulls(p_metadata) END);
END;
$$;

-- Lista de consulta: añade visitor_id e inquiry_id (agrupa la consulta).
DROP FUNCTION IF EXISTS public.log_inquiry_list(uuid[], text, text);
CREATE OR REPLACE FUNCTION public.log_inquiry_list(
  p_product_ids uuid[],
  p_source      text DEFAULT 'inquiry_panel',
  p_session_id  text DEFAULT NULL,
  p_visitor_id  text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_source text := left(coalesce(nullif(p_source, ''), 'inquiry_panel'), 40);
  v_sess   text := left(nullif(p_session_id, ''), 64);
  v_vis    text := left(nullif(p_visitor_id, ''), 64);
  v_inq    text := gen_random_uuid()::text;
  v_id     uuid;
BEGIN
  IF p_product_ids IS NULL OR array_length(p_product_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.product_events
    (product_id, event_type, source, session_id, visitor_id, inquiry_id, metadata)
  VALUES
    (NULL, 'inquiry_list_batch', v_source, v_sess, v_vis, v_inq,
     jsonb_build_object('products', coalesce(array_length(p_product_ids, 1), 0)));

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

    INSERT INTO public.product_events
      (product_id, event_type, source, session_id, visitor_id, inquiry_id)
    VALUES
      (v_id, 'inquiry_list', v_source, v_sess, v_vis, v_inq);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.log_product_event(uuid, text, text, text, text, jsonb, integer) FROM public;
REVOKE ALL ON FUNCTION public.log_search(text, integer, text, text, text) FROM public;
REVOKE ALL ON FUNCTION public.log_client_event(text, text, text, text, jsonb) FROM public;
REVOKE ALL ON FUNCTION public.log_inquiry_list(uuid[], text, text, text) FROM public;

GRANT EXECUTE ON FUNCTION public.log_product_event(uuid, text, text, text, text, jsonb, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_search(text, integer, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_client_event(text, text, text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_inquiry_list(uuid[], text, text, text) TO anon, authenticated;

-- ── 3. Funciones de lectura con período (solo admin) ────────────────────────
-- Todas comprueban public.is_admin() y lanzan error si no lo es: aunque la
-- función sea SECURITY DEFINER, un visitante anónimo no puede leer analíticas.

CREATE OR REPLACE FUNCTION public.analytics_overview(
  p_from timestamptz DEFAULT now() - interval '30 days',
  p_to   timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'solo administradores';
  END IF;

  SELECT jsonb_build_object(
    'views',          count(*) FILTER (WHERE event_type = 'view'),
    'unique_products', count(DISTINCT product_id) FILTER (WHERE event_type = 'view'),
    'modal_opens',    count(*) FILTER (WHERE event_type = 'modal_open'),
    'inquiries',      count(*) FILTER (WHERE event_type = 'inquiry'),
    'inquiry_list',   count(*) FILTER (WHERE event_type = 'inquiry_list'),
    'inquiry_lists',  count(*) FILTER (WHERE event_type = 'inquiry_list_batch'),
    'inquiry_products', count(*) FILTER (WHERE event_type IN ('inquiry', 'inquiry_list')),
    'searches',       count(*) FILTER (WHERE event_type = 'search'),
    'searches_empty', count(*) FILTER (WHERE event_type = 'search_no_results'),
    'sessions',       count(DISTINCT session_id),
    'visitors',       count(DISTINCT visitor_id),
    'add_to_list',    count(*) FILTER (WHERE event_type = 'add_to_list'),
    'card_clicks',    count(*) FILTER (WHERE event_type = 'card_click'),
    'filters',        count(*) FILTER (WHERE event_type = 'filter_apply'),
    'modal_avg_ms',   round(avg(duration_ms) FILTER (WHERE event_type = 'modal_open' AND duration_ms IS NOT NULL))
  )
  INTO v
  FROM public.product_events
  WHERE created_at >= p_from AND created_at < p_to;

  RETURN coalesce(v, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.analytics_products(
  p_from timestamptz DEFAULT now() - interval '30 days',
  p_to   timestamptz DEFAULT now()
)
RETURNS TABLE (
  product_id uuid,
  product_name text,
  image_url text,
  category text,
  status text,
  university_id uuid,
  university_name text,
  views bigint,
  unique_visitors bigint,
  modal_opens bigint,
  modal_avg_ms numeric,
  inquiries bigint,
  inquiry_list bigint,
  total_inquiries bigint,
  searches bigint,
  add_to_list bigint,
  card_clicks bigint,
  last_event_at timestamptz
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
  SELECT
    p.id,
    p.name::text,
    p.image_url::text,
    p.category::text,
    p.status::text,
    p.university_id,
    u.short_name::text AS university_name,
    count(*) FILTER (WHERE e.event_type = 'view')::bigint,
    count(DISTINCT e.visitor_id) FILTER (WHERE e.event_type = 'view')::bigint,
    count(*) FILTER (WHERE e.event_type = 'modal_open')::bigint,
    round(avg(e.duration_ms) FILTER (WHERE e.event_type = 'modal_open' AND e.duration_ms IS NOT NULL))::numeric,
    count(*) FILTER (WHERE e.event_type = 'inquiry')::bigint,
    count(*) FILTER (WHERE e.event_type = 'inquiry_list')::bigint,
    (count(*) FILTER (WHERE e.event_type = 'inquiry')
     + count(*) FILTER (WHERE e.event_type = 'inquiry_list'))::bigint,
    count(*) FILTER (WHERE e.event_type = 'card_click' AND e.source = 'search')::bigint,
    count(*) FILTER (WHERE e.event_type = 'add_to_list')::bigint,
    count(*) FILTER (WHERE e.event_type = 'card_click')::bigint,
    max(e.created_at)
  FROM public.products p
  LEFT JOIN public.universities u ON u.id = p.university_id
  LEFT JOIN public.product_events e
    ON e.product_id = p.id
   AND e.created_at >= p_from AND e.created_at < p_to
  GROUP BY p.id, p.name, p.image_url, p.category, p.status, p.university_id, u.short_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.analytics_searches(
  p_from timestamptz DEFAULT now() - interval '30 days',
  p_to   timestamptz DEFAULT now()
)
RETURNS TABLE (
  query text,
  total bigint,
  empty bigint,
  unique_visitors bigint,
  last_searched timestamptz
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
  SELECT
    lower(trim(e.metadata->>'query')) AS query,
    count(*)::bigint,
    count(*) FILTER (WHERE e.event_type = 'search_no_results')::bigint,
    count(DISTINCT e.visitor_id)::bigint,
    max(e.created_at)
  FROM public.product_events e
  WHERE e.event_type IN ('search', 'search_no_results')
    AND e.created_at >= p_from AND e.created_at < p_to
    AND coalesce(e.metadata->>'query', '') <> ''
  GROUP BY 1
  ORDER BY 2 DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.analytics_timeseries(
  p_from timestamptz DEFAULT now() - interval '30 days',
  p_to   timestamptz DEFAULT now()
)
RETURNS TABLE (
  day date,
  event_type text,
  total bigint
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
  SELECT
    date_trunc('day', e.created_at AT TIME ZONE 'America/Lima')::date AS day,
    e.event_type,
    count(*)::bigint
  FROM public.product_events e
  WHERE e.created_at >= p_from AND e.created_at < p_to
  GROUP BY 1, 2
  ORDER BY 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.analytics_hours(
  p_from timestamptz DEFAULT now() - interval '30 days',
  p_to   timestamptz DEFAULT now()
)
RETURNS TABLE (
  hour integer,
  weekday integer,
  total bigint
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
  SELECT
    extract(hour FROM e.created_at AT TIME ZONE 'America/Lima')::int,
    extract(dow FROM e.created_at AT TIME ZONE 'America/Lima')::int,
    count(*)::bigint
  FROM public.product_events e
  WHERE e.created_at >= p_from AND e.created_at < p_to
  GROUP BY 1, 2;
END;
$$;

CREATE OR REPLACE FUNCTION public.analytics_product_events(
  p_product_id uuid,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  id bigint,
  event_type text,
  source text,
  session_id text,
  visitor_id text,
  duration_ms integer,
  metadata jsonb,
  created_at timestamptz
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
  SELECT e.id, e.event_type, e.source, e.session_id, e.visitor_id,
         e.duration_ms, e.metadata, e.created_at
  FROM public.product_events e
  WHERE e.product_id = p_product_id
  ORDER BY e.created_at DESC
  LIMIT greatest(1, least(coalesce(p_limit, 100), 500));
END;
$$;

REVOKE ALL ON FUNCTION public.analytics_overview(timestamptz, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.analytics_products(timestamptz, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.analytics_searches(timestamptz, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.analytics_timeseries(timestamptz, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.analytics_hours(timestamptz, timestamptz) FROM public;
REVOKE ALL ON FUNCTION public.analytics_product_events(uuid, integer) FROM public;

GRANT EXECUTE ON FUNCTION public.analytics_overview(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_products(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_searches(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_timeseries(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_hours(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_product_events(uuid, integer) TO authenticated;
