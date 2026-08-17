-- ═══════════════════════════════════════════════════════════════════════════
-- 55 — Medidas disciplinarias: suspensiones y amonestaciones impuestas
--      mediante acta administrativa
--
-- (Se numeró 55 y no 49: el 49 lo ocupa `49_migration_horas_extra_y_base_gravable.sql`,
--  ya aplicada en producción.)
--
-- Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--
-- CONTEXTO
--
-- El sistema ya levanta actas administrativas (tabla `actas`, tipos
-- amonestacion / formal / rescisoria) y el Reglamento Interior de Trabajo que
-- genera pdfs_compliance.js ya declara la escala disciplinaria que exige el
-- art. 423 fr. X LFT: I) amonestación verbal, II) amonestación por escrito y
-- III) suspensión en el trabajo sin goce de salario.
--
-- Lo que faltaba era el eslabón entre ambos: el acta describe la falta y
-- apercibe, pero NO registra qué sanción se impuso. Por eso no había forma de
-- responder tres preguntas que el patrón necesita responder en juicio:
--
--   · ¿Qué castigo se le impuso a esta persona, cuándo y con qué fundamento?
--   · ¿Se respetó el tope de ocho días del art. 423 fr. X?
--   · ¿Se le oyó ANTES de aplicar la sanción, como exige ese mismo precepto?
--
-- FUNDAMENTO (verificado contra el texto oficial, DOF 14-05-2026)
--
--   · Art. 422 — el Reglamento Interior de Trabajo es el conjunto de
--     disposiciones obligatorias para el desarrollo de los trabajos.
--   · Art. 423 fr. X — el RIT debe contener las "disposiciones disciplinarias
--     y procedimientos para su aplicación", con DOS límites que casi siempre
--     se omiten: la suspensión como medida disciplinaria NO PODRÁ EXCEDER DE
--     OCHO DÍAS, y la persona trabajadora TIENE DERECHO A SER OÍDA ANTES de
--     que se aplique la sanción.
--   · Art. 425 — el reglamento "surtirá efectos a partir de la fecha de su
--     depósito" ante el Centro Federal de Conciliación y Registro Laboral. Una
--     sanción que se funda en un RIT sin depositar se queda sin norma que
--     invocar; por eso `fundamento` distingue si la medida se apoya en el RIT
--     o directamente en la Ley.
--   · Art. 517 fr. I — un mes, desde el día siguiente al conocimiento de la
--     causa, para disciplinar las faltas. Es el mismo plazo que ya vigila el
--     acta rescisoria (disciplinario.js), y también corre para la suspensión.
--   · Arts. 82-84 — la suspensión disciplinaria es sin goce de salario porque
--     no se prestó el servicio, NO porque se "descuente" el salario. La
--     distinción importa: un descuento estaría sujeto a los topes del art. 110
--     fr. I; la falta de devengo, no.
--
-- LO QUE ESTA TABLA NO ES
--
-- No es la suspensión de la relación de trabajo de los arts. 42, 43 y 45 LFT
-- (enfermedad contagiosa, prisión preventiva, falta de documentos…). Esa ya
-- vive en `generateAvisoSuspension` (pdfs_operativos.js) y no es un castigo:
-- es una causa legal que suspende las obligaciones sin responsabilidad para
-- nadie. Confundirlas es un error caro, así que la UI las mantiene separadas.
--
-- Idempotente.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Tabla de medidas disciplinarias ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.medidas_disciplinarias (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          UUID NOT NULL REFERENCES public.empresas(id)      ON DELETE CASCADE,
  trabajador_id       UUID NOT NULL REFERENCES public.trabajadores(id)  ON DELETE CASCADE,

  -- NOT NULL a propósito: este módulo registra ÚNICAMENTE las sanciones
  -- impuestas mediante acta administrativa. Un castigo sin acta que lo
  -- sostenga no tiene con qué acreditarse, y admitirlo aquí invitaría a
  -- capturarlo sin el documento que le da valor probatorio.
  acta_id             UUID NOT NULL REFERENCES public.actas(id)         ON DELETE CASCADE,

  -- Escala del art. 423 fr. X, en el mismo orden que la declara el RIT que
  -- genera el sistema. La rescisión NO está aquí: no es una medida
  -- disciplinaria correctiva sino la terminación de la relación, y tiene su
  -- propio módulo (tabla `rescisiones`, migración 40).
  tipo                TEXT NOT NULL CHECK (tipo IN (
                        'amonestacion_verbal','amonestacion_escrita','suspension')),

  -- Norma en la que se apoya la sanción. Si es 'rit', el art. 425 exige que
  -- el reglamento esté depositado para que surta efectos.
  fundamento          TEXT NOT NULL DEFAULT 'rit' CHECK (fundamento IN ('rit','lft')),
  fundamento_detalle  TEXT,   -- 'Cláusula 32 del RIT' / 'Art. 423 fr. X LFT'

  -- Sólo para suspensión. `dias` son días efectivamente suspendidos (los que
  -- la persona habría laborado), no días naturales del rango.
  dias                INTEGER,
  fecha_inicio        DATE,
  fecha_fin           DATE,
  -- Fechas exactas suspendidas, en ISO. Se guardan porque el rango
  -- inicio–fin salta descansos y la nómina necesita saber qué días concretos
  -- no se devengan.
  dias_detalle        JSONB,

  -- Derecho de audiencia PREVIA (art. 423 fr. X, segunda parte). Si el acta
  -- recogió la manifestación del trabajador, esa diligencia es la audiencia.
  oido_previamente    BOOLEAN NOT NULL DEFAULT false,
  fecha_audiencia     DATE,

  -- 'vigente' | 'cancelada'. El avance de una suspensión (programada → en
  -- curso → cumplida) NO se guarda: se deriva de las fechas contra la fecha
  -- actual. Guardarlo obligaría a un cron que lo fuera moviendo, y una
  -- suspensión "en curso" que en realidad terminó hace tres semanas es peor
  -- que no tener el dato.
  estado              TEXT NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','cancelada')),
  motivo_cancelacion  TEXT,
  cancelada_en        TIMESTAMPTZ,

  notificada_en       DATE,
  observaciones       TEXT,

  creado_por          UUID REFERENCES auth.users(id),
  creado_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Tope del art. 423 fr. X. Se aplica en la base y no sólo en el formulario
  -- porque es una prohibición legal expresa, no un criterio discutible: una
  -- suspensión de nueve días no es una sanción severa, es una sanción
  -- ilegal, y el sistema no debe poder emitir el documento que la respalde.
  CONSTRAINT medidas_tope_ocho_dias CHECK (
    dias IS NULL OR (dias >= 1 AND dias <= 8)
  ),
  -- Una suspensión sin días ni fechas no se puede ejecutar ni notificar
  CONSTRAINT medidas_suspension_completa CHECK (
    tipo <> 'suspension'
    OR (dias IS NOT NULL AND fecha_inicio IS NOT NULL AND fecha_fin IS NOT NULL)
  ),
  -- …y una amonestación no suspende nada
  CONSTRAINT medidas_amonestacion_sin_dias CHECK (
    tipo = 'suspension'
    OR (dias IS NULL AND fecha_inicio IS NULL AND fecha_fin IS NULL)
  ),
  CONSTRAINT medidas_rango_coherente CHECK (
    fecha_inicio IS NULL OR fecha_fin IS NULL OR fecha_fin >= fecha_inicio
  ),
  CONSTRAINT medidas_cancelacion_con_motivo CHECK (
    estado <> 'cancelada' OR motivo_cancelacion IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_medidas_empresa
  ON public.medidas_disciplinarias(empresa_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_medidas_trabajador
  ON public.medidas_disciplinarias(trabajador_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_medidas_acta
  ON public.medidas_disciplinarias(acta_id);
-- Suspensiones que aún no terminan: las que el módulo muestra arriba
CREATE INDEX IF NOT EXISTS idx_medidas_suspensiones_vigentes
  ON public.medidas_disciplinarias(empresa_id, fecha_fin)
  WHERE tipo = 'suspension' AND estado = 'vigente';

-- Una misma acta no puede sostener dos castigos vigentes por los mismos
-- hechos (nadie puede ser sancionado dos veces por la misma falta). Se
-- excluyen las canceladas para poder corregir una medida mal capturada:
-- se cancela la anterior y se registra la correcta.
DROP INDEX IF EXISTS public.medidas_acta_unica_idx;
CREATE UNIQUE INDEX medidas_acta_unica_idx
  ON public.medidas_disciplinarias(acta_id)
  WHERE estado = 'vigente';

-- ── 2. RLS por empresa y por rol ───────────────────────────────────────────
-- Mismo patrón que `actas`, `bajas` y `rescisiones` (migración 33): lectura
-- para cualquier miembro de la empresa; escritura sólo para quien puede
-- gestionar. Imponer un castigo no es captura operativa.
ALTER TABLE public.medidas_disciplinarias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "medidas_select" ON public.medidas_disciplinarias;
CREATE POLICY "medidas_select" ON public.medidas_disciplinarias FOR SELECT
  TO authenticated
  USING (empresa_id = (SELECT public.mi_empresa_id()));

DROP POLICY IF EXISTS "medidas_insert" ON public.medidas_disciplinarias;
CREATE POLICY "medidas_insert" ON public.medidas_disciplinarias FOR INSERT
  TO authenticated
  WITH CHECK (empresa_id = (SELECT public.mi_empresa_id())
              AND (SELECT public.puede_gestionar()));

DROP POLICY IF EXISTS "medidas_update" ON public.medidas_disciplinarias;
CREATE POLICY "medidas_update" ON public.medidas_disciplinarias FOR UPDATE
  TO authenticated
  USING (empresa_id = (SELECT public.mi_empresa_id())
         AND (SELECT public.puede_gestionar()))
  WITH CHECK (empresa_id = (SELECT public.mi_empresa_id())
              AND (SELECT public.puede_gestionar()));

DROP POLICY IF EXISTS "medidas_delete" ON public.medidas_disciplinarias;
CREATE POLICY "medidas_delete" ON public.medidas_disciplinarias FOR DELETE
  TO authenticated
  USING (empresa_id = (SELECT public.mi_empresa_id())
         AND (SELECT public.puede_gestionar()));

-- ── 3. actualizado_en ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.medidas_disciplinarias_touch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

-- Postgres concede EXECUTE a PUBLIC por defecto; una función de trigger no
-- debe poder invocarse desde el cliente (endurecimiento de la migración 39b).
REVOKE ALL ON FUNCTION public.medidas_disciplinarias_touch() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.medidas_disciplinarias_touch() FROM anon;
REVOKE ALL ON FUNCTION public.medidas_disciplinarias_touch() FROM authenticated;

DROP TRIGGER IF EXISTS trg_medidas_touch ON public.medidas_disciplinarias;
CREATE TRIGGER trg_medidas_touch
  BEFORE UPDATE ON public.medidas_disciplinarias
  FOR EACH ROW EXECUTE FUNCTION public.medidas_disciplinarias_touch();

-- ── 4. La medida y el acta deben ser de la misma empresa y trabajador ──────
-- El FK garantiza que el acta existe, no que sea del mismo trabajador. Sin
-- esta validación se podría colgar una suspensión de Juan del acta de Pedro,
-- y el PDF citaría un acta que no habla de quien se sanciona.
CREATE OR REPLACE FUNCTION public.trg_medida_coincide_con_acta()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_trab UUID; v_emp UUID;
BEGIN
  SELECT trabajador_id, empresa_id INTO v_trab, v_emp
    FROM public.actas WHERE id = NEW.acta_id;
  IF v_trab IS NULL THEN
    RAISE EXCEPTION 'El acta administrativa referida no existe.';
  END IF;
  IF v_trab <> NEW.trabajador_id THEN
    RAISE EXCEPTION 'El acta administrativa es de otro trabajador: la sanción debe imponerse en el acta que documenta la falta.';
  END IF;
  IF v_emp <> NEW.empresa_id THEN
    RAISE EXCEPTION 'El acta administrativa pertenece a otra empresa.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_medida_coincide_con_acta() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.trg_medida_coincide_con_acta() FROM anon;
REVOKE ALL ON FUNCTION public.trg_medida_coincide_con_acta() FROM authenticated;

DROP TRIGGER IF EXISTS trg_medida_coincide_con_acta ON public.medidas_disciplinarias;
CREATE TRIGGER trg_medida_coincide_con_acta
  BEFORE INSERT OR UPDATE OF acta_id, trabajador_id ON public.medidas_disciplinarias
  FOR EACH ROW EXECUTE FUNCTION public.trg_medida_coincide_con_acta();

-- ── 5. Asistencia: nuevo tipo 'suspension' ─────────────────────────────────
-- Un día de suspensión disciplinaria NO es un "permiso sin goce": el permiso
-- lo pide el trabajador, la suspensión se la impone el patrón. Si el control
-- de asistencia dice "permiso" donde hubo un castigo, el propio registro del
-- patrón contradice el acta que exhibe. Por eso lleva tipo propio.
ALTER TABLE public.asistencia
  DROP CONSTRAINT IF EXISTS asistencia_tipo_check;

ALTER TABLE public.asistencia
  ADD CONSTRAINT asistencia_tipo_check CHECK (tipo IN (
    'asistencia','falta','falta_justif','retardo','retardo_grave',
    'incapacidad','vacaciones','permiso_goce','permiso_sin','descanso','festivo',
    'suspension'
  ));

-- ── 6. Nómina: línea propia para los días suspendidos ──────────────────────
-- Mismo patrón que dias_permiso_sin/monto_permiso_sin (migración 04) y
-- dias_falta_justif/monto_falta_justif (migración 36). El recibo debe decir
-- "Suspensión disciplinaria — N días", no esconderlos en otra línea: el
-- recibo es la prueba de que la sanción se ejecutó tal como se notificó.
ALTER TABLE public.recibos_nomina
  ADD COLUMN IF NOT EXISTS dias_suspension  INTEGER       DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monto_suspension NUMERIC(12,2) DEFAULT 0;

-- ── 7. Solo lectura por plan (migración 21, si ya está aplicada) ───────────
-- La 21 sigue pendiente a propósito; el trigger se adjunta sólo si su función
-- ya existe, para que la tabla quede cubierta cuando se aplique.
DO $$
BEGIN
  IF to_regprocedure('public.trg_bloquear_solo_lectura()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS zz_solo_lectura ON public.medidas_disciplinarias;
    CREATE TRIGGER zz_solo_lectura BEFORE INSERT OR UPDATE OR DELETE
      ON public.medidas_disciplinarias
      FOR EACH ROW EXECUTE FUNCTION public.trg_bloquear_solo_lectura();
  END IF;
END $$;

-- ── 8. Comentarios ─────────────────────────────────────────────────────────
COMMENT ON TABLE public.medidas_disciplinarias IS
  'Sanciones disciplinarias (amonestación verbal/escrita y suspensión sin goce de salario) impuestas mediante acta administrativa, conforme al art. 423 fr. X LFT y al Reglamento Interior de Trabajo. No es la suspensión de la relación de los arts. 42-45 LFT.';
COMMENT ON COLUMN public.medidas_disciplinarias.acta_id IS
  'Acta administrativa que documenta la falta sancionada. Obligatoria: sin acta la sanción no tiene con qué acreditarse.';
COMMENT ON COLUMN public.medidas_disciplinarias.dias IS
  'Días efectivamente suspendidos. Tope de OCHO días por el art. 423 fr. X LFT, aplicado por CHECK.';
COMMENT ON COLUMN public.medidas_disciplinarias.dias_detalle IS
  'Arreglo JSON de fechas ISO efectivamente suspendidas. El rango inicio-fin salta descansos, así que estas son las fechas que se escriben en asistencia y las que la nómina no devenga.';
COMMENT ON COLUMN public.medidas_disciplinarias.oido_previamente IS
  'Derecho de audiencia previa del art. 423 fr. X LFT: la persona trabajadora debe ser oída ANTES de que se aplique la sanción.';
COMMENT ON COLUMN public.medidas_disciplinarias.estado IS
  'vigente | cancelada. El avance de la suspensión (programada/en curso/cumplida) se deriva de las fechas, no se almacena.';
COMMENT ON COLUMN public.asistencia.tipo IS
  'asistencia | falta | falta_justif | retardo | retardo_grave | incapacidad | vacaciones | permiso_goce | permiso_sin | descanso | festivo | suspension. "suspension" = día de suspensión disciplinaria (art. 423 fr. X LFT); no se devenga salario y no es un permiso.';
