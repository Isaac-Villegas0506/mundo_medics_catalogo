-- Fase 54 — Notificaciones push (suscripciones, campañas e historial).
--
-- Qué crea:
--   · `push_subscriptions` — una fila por suscripción Web Push del navegador.
--     Se identifica por endpoint (único) y guarda un `visitor_id` anónimo.
--   · `push_campaigns`     — cada notificación enviada: título, cuerpo, imagen,
--     enlace, estado, conteos de éxito/error y si programada o manual.
--   · `push_deliveries`    — una fila por envío a cada suscripción, con su
--     resultado (ok / error) y el momento del clic si el cliente lo registra.
--
-- Seguridad (RLS):
--   · El público (anon) SOLO puede suscribirse y darse de baja mediante las
--     funciones SECURITY DEFINER; no puede leer, borrar ni editar filas ajenas.
--   · Solo un administrador (public.is_admin()) puede listar suscripciones,
--     crear campañas, ver envíos y registrar clics/diagnóstico.
--   · Las claves VAPID nunca se guardan aquí: viven en variables de entorno del
--     servidor (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT).
--
-- Idempotente: se puede ejecutar varias veces sin error.

-- ── 1. Suscripciones ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint     text NOT NULL UNIQUE,
  p256dh       text NOT NULL,
  auth         text NOT NULL,
  visitor_id   text,
  user_agent   text,
  is_active    boolean NOT NULL DEFAULT true,
  failed_count integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_active_idx
  ON public.push_subscriptions (is_active, updated_at DESC);
CREATE INDEX IF NOT EXISTS push_subscriptions_visitor_idx
  ON public.push_subscriptions (visitor_id);

COMMENT ON TABLE public.push_subscriptions IS
  'Suscripciones Web Push. Identificador anónimo (visitor_id) del navegador; nunca datos personales.';

-- ── 2. Campañas ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_campaigns (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  body          text NOT NULL,
  url           text,
  image_url     text,
  kind          text NOT NULL DEFAULT 'custom',
  status        text NOT NULL DEFAULT 'draft',
  target_count  integer NOT NULL DEFAULT 0,
  sent_count    integer NOT NULL DEFAULT 0,
  failed_count  integer NOT NULL DEFAULT 0,
  clicked_count integer NOT NULL DEFAULT 0,
  error_message text,
  scheduled_for timestamptz,
  sent_at       timestamptz,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_campaigns_created_idx
  ON public.push_campaigns (created_at DESC);
CREATE INDEX IF NOT EXISTS push_campaigns_scheduled_idx
  ON public.push_campaigns (status, scheduled_for) WHERE scheduled_for IS NOT NULL;

ALTER TABLE public.push_campaigns DROP CONSTRAINT IF EXISTS push_campaigns_kind_check;
ALTER TABLE public.push_campaigns ADD CONSTRAINT push_campaigns_kind_check
  CHECK (kind IN ('new_product', 'collection', 'promotion', 'discount', 'featured', 'custom'));
ALTER TABLE public.push_campaigns DROP CONSTRAINT IF EXISTS push_campaigns_status_check;
ALTER TABLE public.push_campaigns ADD CONSTRAINT push_campaigns_status_check
  CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'failed'));

COMMENT ON TABLE public.push_campaigns IS
  'Campañas de notificaciones push. Un registro por envío, con su resultado agregado.';

-- ── 3. Envíos ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_deliveries (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id   uuid NOT NULL REFERENCES public.push_campaigns(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.push_subscriptions(id) ON DELETE SET NULL,
  status        text NOT NULL DEFAULT 'sent',
  error         text,
  clicked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_deliveries_campaign_idx
  ON public.push_deliveries (campaign_id, status);

ALTER TABLE public.push_deliveries DROP CONSTRAINT IF EXISTS push_deliveries_status_check;
ALTER TABLE public.push_deliveries ADD CONSTRAINT push_deliveries_status_check
  CHECK (status IN ('sent', 'clicked', 'failed', 'expired'));

-- ── 4. RLS ──────────────────────────────────────────────────────────────────
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Solo admin gestiona suscripciones" ON public.push_subscriptions;
CREATE POLICY "Solo admin gestiona suscripciones"
  ON public.push_subscriptions FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Solo admin gestiona campanas" ON public.push_campaigns;
CREATE POLICY "Solo admin gestiona campanas"
  ON public.push_campaigns FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Solo admin gestiona envios" ON public.push_deliveries;
CREATE POLICY "Solo admin gestiona envios"
  ON public.push_deliveries FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Lectura pública de lo mínimo para el cliente: no se abre ninguna tabla al
-- público; el cliente solo necesita saber si su suscripción sigue activa y eso
-- lo resuelve la RPC `push_subscribe` / `push_unsubscribe`.

-- ── 5. Funciones públicas (anon) ────────────────────────────────────────────

-- Registrar o actualizar una suscripción. El endpoint es la clave natural:
-- si ya existe se reactiva y se actualizan claves y última actividad.
CREATE OR REPLACE FUNCTION public.push_subscribe(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_visitor_id text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_endpoint text := left(trim(coalesce(p_endpoint, '')), 800);
  v_p256dh   text := left(trim(coalesce(p_p256dh, '')), 400);
  v_auth     text := left(trim(coalesce(p_auth, '')), 200);
  v_visitor  text := left(nullif(trim(coalesce(p_visitor_id, '')), ''), 64);
  v_agent    text := left(nullif(trim(coalesce(p_user_agent, '')), ''), 300);
  v_id       uuid;
BEGIN
  IF v_endpoint = '' OR v_p256dh = '' OR v_auth = '' THEN
    RAISE EXCEPTION 'suscripcion incompleta';
  END IF;

  INSERT INTO public.push_subscriptions
    (endpoint, p256dh, auth, visitor_id, user_agent)
  VALUES
    (v_endpoint, v_p256dh, v_auth, v_visitor, v_agent)
  ON CONFLICT (endpoint) DO UPDATE SET
    p256dh       = EXCLUDED.p256dh,
    auth         = EXCLUDED.auth,
    visitor_id   = COALESCE(EXCLUDED.visitor_id, public.push_subscriptions.visitor_id),
    user_agent   = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent),
    is_active    = true,
    failed_count = 0,
    updated_at   = now(),
    last_seen_at = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- Darse de baja por endpoint (al desactivar en el navegador o al fallar).
CREATE OR REPLACE FUNCTION public.push_unsubscribe(
  p_endpoint text,
  p_visitor_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_endpoint text := left(trim(coalesce(p_endpoint, '')), 800);
  v_visitor  text := left(nullif(trim(coalesce(p_visitor_id, '')), ''), 64);
BEGIN
  IF v_endpoint = '' THEN
    RETURN;
  END IF;

  UPDATE public.push_subscriptions
  SET is_active = false,
      updated_at = now()
  WHERE endpoint = v_endpoint
    AND (v_visitor IS NULL OR visitor_id IS NULL OR visitor_id = v_visitor);
END;
$$;

-- Registrar un clic en una notificación (desde el service worker o la página).
CREATE OR REPLACE FUNCTION public.push_track_click(
  p_campaign_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_campaign_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.push_campaigns
  SET clicked_count = clicked_count + 1
  WHERE id = p_campaign_id;

  UPDATE public.push_deliveries
  SET status = 'clicked',
      clicked_at = COALESCE(clicked_at, now())
  WHERE campaign_id = p_campaign_id
    AND id = (
      SELECT id FROM public.push_deliveries
      WHERE campaign_id = p_campaign_id AND status = 'sent'
      ORDER BY created_at DESC LIMIT 1
    );
END;
$$;

REVOKE ALL ON FUNCTION public.push_subscribe(text, text, text, text, text) FROM public;
REVOKE ALL ON FUNCTION public.push_unsubscribe(text, text) FROM public;
REVOKE ALL ON FUNCTION public.push_track_click(uuid) FROM public;

GRANT EXECUTE ON FUNCTION public.push_subscribe(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_unsubscribe(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_track_click(uuid) TO anon, authenticated;

-- ── 6. Funciones de administración (solo admin) ─────────────────────────────

-- Resumen de suscripciones para el panel.
CREATE OR REPLACE FUNCTION public.push_admin_overview()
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
    'total', count(*),
    'active', count(*) FILTER (WHERE is_active),
    'inactive', count(*) FILTER (WHERE NOT is_active),
    'with_failures', count(*) FILTER (WHERE failed_count > 0),
    'new_30d', count(*) FILTER (WHERE created_at > now() - interval '30 days'),
    'last_seen', max(last_seen_at)
  )
  INTO v
  FROM public.push_subscriptions;

  RETURN coalesce(v, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.push_admin_overview() FROM public;
GRANT EXECUTE ON FUNCTION public.push_admin_overview() TO authenticated;
