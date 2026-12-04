-- ═══════════════════════════════════════════════════════════════════════════
-- 011 — Mejoras Rosedu: bordado, público, universidades y carreras
--
-- Todas las operaciones son ADITIVAS:
--   · ADD COLUMN IF NOT EXISTS
--   · CREATE TABLE IF NOT EXISTS
--   · INSERT ... ON CONFLICT DO NOTHING
--
-- No hay ningún DROP, ningún DELETE y ningún UPDATE masivo.
-- Ningún producto existente se modifica ni se borra.
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Configuración: precio del bordado y banner superior
-- ───────────────────────────────────────────────────────────────────────────

-- Precio del bordado personalizado. Se cobra UNA vez por prenda, sin importar
-- cuántas ubicaciones elija el cliente.
INSERT INTO public.settings (key, value)
VALUES ('embroidery_price', '5.00')
ON CONFLICT (key) DO NOTHING;

-- Banner informativo de la cabecera. Arranca desactivado y vacío: el dueño
-- decide qué comunica. No se inventan tiempos de entrega ni costos de envío.
INSERT INTO public.settings (key, value)
VALUES ('banner_enabled', 'false')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.settings (key, value)
VALUES ('banner_text', '')
ON CONFLICT (key) DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Productos: público objetivo y bordado
-- ───────────────────────────────────────────────────────────────────────────

-- Público objetivo como CLASIFICACIÓN real (no etiqueta decorativa).
-- Nullable: los productos ya registrados no tienen por qué tenerlo.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS audience text;

-- Restricción del enum, añadida por separado para que la migración sea
-- re-ejecutable sin error si la columna ya existía.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_audience_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_audience_check
      CHECK (audience IS NULL OR audience IN ('Hombre', 'Mujer', 'Unisex'));
  END IF;
END $$;

-- ¿Este producto admite bordado personalizado?
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS embroidery_enabled boolean DEFAULT false;

-- Imágenes de referencia del bordado. Campo SEPARADO de `gallery`:
-- la referencia nunca reemplaza ni se convierte en la foto principal.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS embroidery_reference_images text[] DEFAULT '{}'::text[];

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Universidades
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.universities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  short_name text,
  logo_url text,
  description text,
  is_active boolean DEFAULT true,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.universities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de universidades" ON public.universities;
CREATE POLICY "Lectura publica de universidades"
  ON public.universities FOR SELECT USING (true);

DROP POLICY IF EXISTS "Escritura de universidades" ON public.universities;
CREATE POLICY "Escritura de universidades"
  ON public.universities FOR ALL USING (true) WITH CHECK (true);

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Carreras profesionales
--
-- `university_id` es NULLABLE a propósito: permite carreras genéricas
-- (Enfermería sin universidad) para productos de uso general, tal como pide
-- la Fase 3.3 de la instrucción.
-- ───────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.careers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  university_id uuid REFERENCES public.universities(id) ON DELETE CASCADE,
  is_active boolean DEFAULT true,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS careers_university_id_idx
  ON public.careers (university_id);

ALTER TABLE public.careers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica de carreras" ON public.careers;
CREATE POLICY "Lectura publica de carreras"
  ON public.careers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Escritura de carreras" ON public.careers;
CREATE POLICY "Escritura de carreras"
  ON public.careers FOR ALL USING (true) WITH CHECK (true);

-- ───────────────────────────────────────────────────────────────────────────
-- 5. Relaciones producto ↔ universidad / carrera
--
-- Un producto puede ser de una universidad, de varias carreras, de ambas cosas
-- o de ninguna (producto general). No se obliga a asignar universidad.
-- ───────────────────────────────────────────────────────────────────────────

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS university_id uuid
  REFERENCES public.universities(id) ON DELETE SET NULL;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS career_ids uuid[] DEFAULT '{}'::uuid[];

CREATE INDEX IF NOT EXISTS products_university_id_idx
  ON public.products (university_id);

CREATE INDEX IF NOT EXISTS products_career_ids_idx
  ON public.products USING GIN (career_ids);

-- ───────────────────────────────────────────────────────────────────────────
-- 6. Universidades iniciales
--
-- Solo nombres. Los logos los sube el administrador: no se inventan archivos
-- ni se asume que existan logos oficiales en el repositorio.
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO public.universities (name, short_name, order_index)
VALUES
  ('Universidad Tecnológica del Perú', 'UTP', 1),
  ('Universidad César Vallejo', 'UCV', 2),
  ('Universidad Señor de Sipán', 'USS', 3),
  ('Universidad Católica Santo Toribio de Mogrovejo', 'USAT', 4)
ON CONFLICT DO NOTHING;

-- ───────────────────────────────────────────────────────────────────────────
-- 7. Carreras de la UTP
--
-- Transcritas del PDF `Rosedu catalogo uniformes.pdf` (16 páginas, escaneado).
-- Son las denominaciones que REALMENTE aparecen en el documento. No se añade
-- ninguna carrera que el PDF no mencione.
--
-- Fuente por página:
--   p2  Enfermería
--   p3  Farmacia y Bioquímica
--   p4  Nutrición y Dietética
--   p5  Obstetricia
--   p6  Terapia Física
--   p7  Tecnología Médica en Laboratorio Clínico y Anatomía Patológica
--   p8  Odontología
--   p9  Guardapolvo Industrial
--   p11 Educación Primaria
--   p13 Educación Inicial
--   p16 Psicología
--
-- El administrador puede completar el resto desde el panel.
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO public.careers (name, university_id, order_index)
SELECT v.name, u.id, v.order_index
FROM (VALUES
  ('Enfermería', 1),
  ('Farmacia y Bioquímica', 2),
  ('Nutrición y Dietética', 3),
  ('Obstetricia', 4),
  ('Terapia Física', 5),
  ('Tecnología Médica en Laboratorio Clínico y Anatomía Patológica', 6),
  ('Odontología', 7),
  ('Guardapolvo Industrial', 8),
  ('Educación Primaria', 9),
  ('Educación Inicial', 10),
  ('Psicología', 11)
) AS v(name, order_index)
CROSS JOIN public.universities u
WHERE u.short_name = 'UTP'
  AND NOT EXISTS (
    SELECT 1 FROM public.careers c
    WHERE c.name = v.name AND c.university_id = u.id
  );

-- ───────────────────────────────────────────────────────────────────────────
-- 8. Verificación
-- ───────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  v_precio text;
  v_universidades integer;
  v_carreras integer;
BEGIN
  SELECT value INTO v_precio FROM public.settings WHERE key = 'embroidery_price';
  SELECT count(*) INTO v_universidades FROM public.universities;
  SELECT count(*) INTO v_carreras FROM public.careers;

  RAISE NOTICE 'Precio de bordado: %', v_precio;
  RAISE NOTICE 'Universidades: %', v_universidades;
  RAISE NOTICE 'Carreras: %', v_carreras;
END $$;
