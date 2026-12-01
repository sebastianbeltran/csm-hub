-- Pedidos de la reunión — 24 nov 2026
-- 1. Cumpleaños de los docentes (los carga el admin) → evento automático en el dashboard
-- 2. Trimestres por escuela → el lesson plan numera las semanas desde 1 en cada trimestre
-- 3. Rúbrica obligatoria para las actividades sumativas (archivo en Storage)
-- 4. Solicitudes de reemplazo (clases y vigilancias): el docente acepta o rechaza
-- Ejecutar TODO de una vez: pbcopy < este archivo, Cmd+V en el SQL Editor vacío, Run.

-- 1. CUMPLEAÑOS ------------------------------------------------------------
-- Se guarda una fecha con año 2000: solo importan el día y el mes.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS birthday DATE;

-- El docente no puede cambiar su propio cumpleaños (solo el admin)
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS '
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF (NEW.role = ''super_admin'' OR OLD.role = ''super_admin'')
     AND NEW.role IS DISTINCT FROM OLD.role
     AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION ''PERMISO: solo un super_admin puede asignar o quitar el rol super_admin'';
  END IF;
  IF NOT COALESCE(public.is_admin(), FALSE) AND (
       NEW.role      IS DISTINCT FROM OLD.role
    OR NEW.school_id IS DISTINCT FROM OLD.school_id
    OR NEW.active    IS DISTINCT FROM OLD.active
    OR NEW.email     IS DISTINCT FROM OLD.email
    OR NEW.birthday  IS DISTINCT FROM OLD.birthday) THEN
    RAISE EXCEPTION ''PERMISO: no puedes cambiar el rol, la escuela, el estado ni el cumpleaños de tu cuenta'';
  END IF;
  RETURN NEW;
END;
';

CREATE OR REPLACE FUNCTION public.admin_set_birthday(p_user UUID, p_birthday DATE)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS '
BEGIN
  IF NOT COALESCE(public.is_admin(), FALSE) THEN
    RAISE EXCEPTION ''PERMISO: solo un admin puede cambiar cumpleaños'';
  END IF;
  IF NOT COALESCE(public.is_super_admin(), FALSE)
     AND NOT (public.get_my_school_id() IN (SELECT public.user_school_ids(p_user)))
     AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND school_id IS NULL) THEN
    RAISE EXCEPTION ''PERMISO: el usuario pertenece a otra escuela'';
  END IF;
  UPDATE public.profiles SET birthday = p_birthday WHERE id = p_user;
END;
';

REVOKE ALL ON FUNCTION public.admin_set_birthday(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_birthday(UUID, DATE) TO authenticated;

-- Cumpleaños de las personas activas que comparten alguna escuela conmigo
CREATE OR REPLACE FUNCTION public.school_birthdays()
RETURNS TABLE (user_id UUID, full_name TEXT, birthday DATE)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS '
  SELECT p.id, COALESCE(p.full_name, p.email), p.birthday
    FROM public.profiles p
   WHERE p.birthday IS NOT NULL
     AND COALESCE(p.active, FALSE)
     AND EXISTS (SELECT 1 FROM public.user_school_ids(p.id) AS s(id)
                  WHERE s.id IN (SELECT public.get_my_school_ids()))
';

REVOKE ALL ON FUNCTION public.school_birthdays() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.school_birthdays() TO authenticated;

-- 2. TRIMESTRES ------------------------------------------------------------
-- Cada fila es el inicio de un trimestre; termina cuando empieza el siguiente.
CREATE TABLE IF NOT EXISTS academic_terms (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  start_date  DATE NOT NULL,
  created_by  UUID REFERENCES auth.users(id) DEFAULT auth.uid(),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (school_id, start_date)
);

ALTER TABLE academic_terms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "academic_terms_select" ON academic_terms;
CREATE POLICY "academic_terms_select"
  ON academic_terms FOR SELECT
  USING (auth.uid() IS NOT NULL AND (school_id IN (SELECT public.get_my_school_ids()) OR public.is_super_admin()));

DROP POLICY IF EXISTS "academic_terms_write_admin" ON academic_terms;
CREATE POLICY "academic_terms_write_admin"
  ON academic_terms FOR ALL
  USING (public.is_super_admin() OR (public.is_admin() AND school_id = public.get_my_school_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND school_id = public.get_my_school_id()));

-- 3. RÚBRICAS --------------------------------------------------------------
ALTER TABLE plans ADD COLUMN IF NOT EXISTS rubrica_path TEXT;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS rubrica_name TEXT;

-- Sin rúbrica no se puede guardar un plan con evaluación sumativa
CREATE OR REPLACE FUNCTION public.require_rubric()
RETURNS TRIGGER
LANGUAGE plpgsql
AS '
BEGIN
  IF NEW.evaluacion @> ''["Sumativa"]''::jsonb
     AND (NEW.rubrica_path IS NULL OR length(trim(NEW.rubrica_path)) = 0) THEN
    RAISE EXCEPTION ''Las actividades sumativas necesitan una rúbrica: sube el archivo antes de guardar'';
  END IF;
  RETURN NEW;
END;
';

DROP TRIGGER IF EXISTS trg_require_rubric ON plans;
CREATE TRIGGER trg_require_rubric
  BEFORE INSERT OR UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION public.require_rubric();

-- Archivos: rubricas/<escuela>/<docente>/<archivo>. Privado; se descarga con enlace temporal.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('rubricas', 'rubricas', FALSE, 10485760, ARRAY[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg'
])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "rubricas_insert_own" ON storage.objects;
CREATE POLICY "rubricas_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'rubricas'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND (storage.foldername(name))[1] IN (SELECT s.id::text FROM public.get_my_school_ids() AS s(id))
  );

DROP POLICY IF EXISTS "rubricas_select_school" ON storage.objects;
CREATE POLICY "rubricas_select_school"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'rubricas'
    AND (public.is_super_admin()
         OR (storage.foldername(name))[1] IN (SELECT s.id::text FROM public.get_my_school_ids() AS s(id)))
  );

DROP POLICY IF EXISTS "rubricas_delete_own" ON storage.objects;
CREATE POLICY "rubricas_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'rubricas' AND (storage.foldername(name))[2] = auth.uid()::text);

-- 4. REEMPLAZOS ------------------------------------------------------------
-- Una fila por hora de clase o vigilancia a cubrir.
CREATE TABLE IF NOT EXISTS substitution_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     UUID NOT NULL REFERENCES schools(id),
  requester_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  substitute_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  date          DATE NOT NULL,
  kind          TEXT NOT NULL DEFAULT 'clase' CHECK (kind IN ('clase', 'vigilancia')),
  label         TEXT NOT NULL,
  slot_id       TEXT,
  course        TEXT,
  time_start    TEXT,
  time_end      TEXT,
  vig_section   TEXT,
  vig_spot      TEXT,
  vig_slot      TEXT,
  note          TEXT,
  status        TEXT NOT NULL DEFAULT 'pendiente'
                  CHECK (status IN ('pendiente', 'aceptada', 'rechazada', 'cancelada')),
  responded_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_substitution_requests_date ON substitution_requests(school_id, date);

ALTER TABLE substitution_requests ENABLE ROW LEVEL SECURITY;

-- Las ven: quien pide, quien reemplaza y la coordinación de la escuela
DROP POLICY IF EXISTS "substitution_select" ON substitution_requests;
CREATE POLICY "substitution_select"
  ON substitution_requests FOR SELECT
  USING (
    requester_id = auth.uid()
    OR substitute_id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_coordinator_or_above() AND school_id = public.get_my_school_id())
  );

DROP POLICY IF EXISTS "substitution_insert_own" ON substitution_requests;
CREATE POLICY "substitution_insert_own"
  ON substitution_requests FOR INSERT
  WITH CHECK (
    requester_id = auth.uid()
    AND substitute_id IS NOT NULL
    AND substitute_id <> auth.uid()
    AND status = 'pendiente'
    AND school_id IN (SELECT public.get_my_school_ids())
  );

DROP POLICY IF EXISTS "substitution_update_parties" ON substitution_requests;
CREATE POLICY "substitution_update_parties"
  ON substitution_requests FOR UPDATE
  USING (requester_id = auth.uid() OR substitute_id = auth.uid())
  WITH CHECK (requester_id = auth.uid() OR substitute_id = auth.uid());

-- Qué puede cambiar cada uno: el reemplazo acepta o rechaza; quien pide cancela o elige a otro
CREATE OR REPLACE FUNCTION public.guard_substitution_update()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS '
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.date IS DISTINCT FROM OLD.date
     OR NEW.kind IS DISTINCT FROM OLD.kind
     OR NEW.label IS DISTINCT FROM OLD.label THEN
    RAISE EXCEPTION ''No se pueden cambiar los datos de la solicitud'';
  END IF;
  IF auth.uid() = OLD.requester_id THEN
    IF NEW.status = ''cancelada'' THEN
      RETURN NEW;
    END IF;
    IF NEW.substitute_id IS DISTINCT FROM OLD.substitute_id THEN
      IF NEW.substitute_id IS NULL OR NEW.substitute_id = auth.uid() THEN
        RAISE EXCEPTION ''Elige a otro docente'';
      END IF;
      IF OLD.status = ''cancelada'' THEN
        RAISE EXCEPTION ''La solicitud está cancelada'';
      END IF;
      NEW.status := ''pendiente'';
      NEW.responded_at := NULL;
      RETURN NEW;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION ''Solo el docente invitado puede aceptar o rechazar'';
    END IF;
    RETURN NEW;
  END IF;
  IF auth.uid() = OLD.substitute_id THEN
    IF NEW.substitute_id IS DISTINCT FROM OLD.substitute_id
       OR OLD.status <> ''pendiente''
       OR NEW.status NOT IN (''aceptada'', ''rechazada'') THEN
      RAISE EXCEPTION ''Solo puedes aceptar o rechazar una solicitud pendiente'';
    END IF;
    NEW.responded_at := NOW();
    RETURN NEW;
  END IF;
  RAISE EXCEPTION ''PERMISO: no participas en esta solicitud'';
END;
';

DROP TRIGGER IF EXISTS trg_guard_substitution_update ON substitution_requests;
CREATE TRIGGER trg_guard_substitution_update
  BEFORE UPDATE ON substitution_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_substitution_update();

-- Avisos en la campanita
CREATE OR REPLACE FUNCTION public.notify_substitution()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS '
DECLARE
  req_name TEXT;
  sub_name TEXT;
  v_body   TEXT;
BEGIN
  SELECT COALESCE(full_name, email) INTO req_name FROM public.profiles WHERE id = NEW.requester_id;
  SELECT COALESCE(full_name, email) INTO sub_name FROM public.profiles WHERE id = NEW.substitute_id;
  v_body := concat(to_char(NEW.date, ''DD/MM''), '' · '', NEW.label,
            CASE WHEN NEW.time_start IS NOT NULL THEN '' · '' || NEW.time_start || ''–'' || COALESCE(NEW.time_end, NEW.time_start) END);

  -- Nueva solicitud, o quien pide eligió a otro docente
  IF NEW.substitute_id IS NOT NULL AND NEW.status = ''pendiente''
     AND (TG_OP = ''INSERT'' OR NEW.substitute_id IS DISTINCT FROM OLD.substitute_id) THEN
    INSERT INTO public.notifications (user_id, school_id, kind, title, body, link)
    VALUES (NEW.substitute_id, NEW.school_id, ''substitution_request'',
            COALESCE(req_name, ''Un docente'') || '' te pide un reemplazo'', v_body, ''/horario'');
  END IF;

  IF TG_OP = ''UPDATE'' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN (''aceptada'', ''rechazada'') THEN
      INSERT INTO public.notifications (user_id, school_id, kind, title, body, link)
      VALUES (NEW.requester_id, NEW.school_id, ''substitution_answer'',
              COALESCE(sub_name, ''El docente'') || CASE WHEN NEW.status = ''aceptada''
                THEN '' aceptó tu reemplazo'' ELSE '' rechazó tu reemplazo: elige a otro docente'' END,
              v_body, ''/horario'');
    END IF;
    -- Reemplazo confirmado: avisar a la coordinación de la escuela
    IF NEW.status = ''aceptada'' THEN
      INSERT INTO public.notifications (user_id, school_id, kind, title, body, link)
      SELECT p.id, NEW.school_id, ''substitution_confirmed'',
             ''Reemplazo confirmado: '' || COALESCE(sub_name, ''?'') || '' cubre a '' || COALESCE(req_name, ''?''),
             v_body, ''/horario''
        FROM public.profiles p
       WHERE p.school_id = NEW.school_id
         AND p.role IN (''director'', ''admin'')
         AND COALESCE(p.active, FALSE)
         AND p.id NOT IN (NEW.requester_id, COALESCE(NEW.substitute_id, NEW.requester_id));
    END IF;
    IF NEW.status = ''cancelada'' AND OLD.status IN (''pendiente'', ''aceptada'') AND NEW.substitute_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, school_id, kind, title, body, link)
      VALUES (NEW.substitute_id, NEW.school_id, ''substitution_cancelled'',
              COALESCE(req_name, ''El docente'') || '' canceló el reemplazo'', v_body, ''/horario'');
    END IF;
  END IF;
  RETURN NEW;
END;
';

DROP TRIGGER IF EXISTS trg_notify_substitution ON substitution_requests;
CREATE TRIGGER trg_notify_substitution
  AFTER INSERT OR UPDATE ON substitution_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_substitution();

-- Compañeros que pueden reemplazar (comparten escuela conmigo) con su horario de ese día
-- p_day: 0 = lunes … 4 = viernes
CREATE OR REPLACE FUNCTION public.substitution_candidates(p_day INT)
RETURNS TABLE (user_id UUID, full_name TEXT, day_schedule JSONB, has_schedule BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS '
  SELECT p.id, COALESCE(p.full_name, p.email), ts.schedule -> p_day::text, ts.teacher_id IS NOT NULL
    FROM public.profiles p
    LEFT JOIN public.teacher_schedules ts ON ts.teacher_id = p.id
   WHERE p.id <> auth.uid()
     AND COALESCE(p.active, FALSE)
     AND EXISTS (SELECT 1 FROM public.user_school_ids(p.id) AS s(id)
                  WHERE s.id IN (SELECT public.get_my_school_ids()))
   ORDER BY 2
';

REVOKE ALL ON FUNCTION public.substitution_candidates(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.substitution_candidates(INT) TO authenticated;

-- Vigilancias cubiertas (reemplazos aceptados): las ve toda la escuela en "Vigilancias del día"
CREATE OR REPLACE FUNCTION public.vigilancia_replacements(p_from DATE, p_to DATE)
RETURNS TABLE (date DATE, vig_section TEXT, vig_spot TEXT, vig_slot TEXT, requester_name TEXT, substitute_name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS '
  SELECT r.date, r.vig_section, r.vig_spot, r.vig_slot,
         COALESCE(rp.full_name, rp.email), COALESCE(sp.full_name, sp.email)
    FROM public.substitution_requests r
    JOIN public.profiles rp ON rp.id = r.requester_id
    LEFT JOIN public.profiles sp ON sp.id = r.substitute_id
   WHERE r.kind = ''vigilancia''
     AND r.status = ''aceptada''
     AND r.date BETWEEN p_from AND p_to
     AND (r.school_id IN (SELECT public.get_my_school_ids()) OR public.is_super_admin())
';

REVOKE ALL ON FUNCTION public.vigilancia_replacements(DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vigilancia_replacements(DATE, DATE) TO authenticated;

DO 'BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE substitution_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END';

-- Verificación: las 5 columnas deben salir en true
SELECT
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'birthday') AS cumpleanos,
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'academic_terms') AS trimestres,
  EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_require_rubric') AS rubrica,
  EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'rubricas') AS archivos,
  EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_notify_substitution') AS reemplazos;
