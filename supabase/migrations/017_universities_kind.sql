-- Fase 49 — Universidades e institutos en la misma tabla.
--
-- La tabla `universities` ya guarda nombre, siglas, logo y orden. Se añade
-- `kind` para distinguir «universidad» de «instituto» sin duplicar tablas ni
-- romper los productos que ya apuntan a `university_id`.
--
-- Idempotente: se puede ejecutar varias veces sin error.

ALTER TABLE public.universities
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'universidad';

ALTER TABLE public.universities DROP CONSTRAINT IF EXISTS universities_kind_check;
ALTER TABLE public.universities ADD CONSTRAINT universities_kind_check
  CHECK (kind IN ('universidad', 'instituto'));

COMMENT ON COLUMN public.universities.kind IS
  'Tipo de institución: universidad o instituto. Se usa para etiquetar filtros y el panel.';

CREATE INDEX IF NOT EXISTS universities_kind_idx ON public.universities (kind);
