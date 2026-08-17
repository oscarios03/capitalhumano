-- ============================================================
--  Capital Humano MX — Migración 56: Prima Vacacional (pagos)
--
--  ⚠️ RESCATADA — NO APLICAR TODAVÍA: NO TIENE CLIENTE.
--
--  Se recuperó el 2026-08-17 del worktree `app-improvements-observations-74b291`,
--  cuya base es el commit inicial: sus archivos JS son del 12-jul y pesan la
--  mitad que los de main (pdfs.js 96 KB contra 202 KB), así que esa rama no se
--  puede mergear sin revertir meses de trabajo. Se rescató sólo este SQL, que
--  es autocontenido.
--
--  El código de cliente que la acompañaba —el aviso de prima vacacional en
--  vacaciones.js, `primaVacacionalAviso` en calculo.js y
--  `generateReciboPrimaVacacional` en pdfs.js— NO está en main y hay que
--  reimplementarlo contra la versión actual. Aplicarla antes de eso sólo
--  crearía una tabla que nadie escribe ni lee.
--
--  Se numeró 56 porque el 29 lo ocupa `29_fix_expedientes_bucket_mime.sql`.
--  ------------------------------------------------------------
--  Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--  Agrega: registro de pagos de prima vacacional por periodo aniversario.
--
--  Regla de negocio:
--   - La prima vacacional (Art. 80 LFT) se paga al TÉRMINO de cada año de
--     servicio (aniversario de ingreso del trabajador).
--   - Se calcula sobre los días de vacaciones del PERIODO ANIVERSARIO en foco
--     ÚNICAMENTE (no arrastra días no gozados de periodos anteriores).
--   - Cada fila = una prima vacacional ya PAGADA/registrada. La ausencia de fila
--     para un (trabajador, periodo_num) significa que está pendiente de pago.
--   - El aviso en la app aparece 15 días antes del aniversario y permanece
--     hasta que se registra el pago (se inserta la fila correspondiente).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.prima_vacacional_pagos (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id        UUID NOT NULL REFERENCES public.empresas(id)     ON DELETE CASCADE,
  trabajador_id     UUID NOT NULL REFERENCES public.trabajadores(id) ON DELETE CASCADE,
  periodo_num       INTEGER NOT NULL,               -- año de servicio (1,2,3…) al que corresponde la prima
  fecha_aniversario DATE    NOT NULL,               -- fecha en que se cumplió el año de servicio
  dias              NUMERIC(8,4)  NOT NULL DEFAULT 0,   -- días de vacaciones del periodo
  salario_diario    NUMERIC(12,2) NOT NULL DEFAULT 0,
  prima_pct         NUMERIC(6,4)  NOT NULL DEFAULT 0.25,
  monto             NUMERIC(12,2) NOT NULL DEFAULT 0,
  fecha_pago        DATE    NOT NULL DEFAULT CURRENT_DATE,
  folio             TEXT,
  notas             TEXT,
  creado_en         TIMESTAMPTZ DEFAULT now(),
  UNIQUE(trabajador_id, periodo_num)
);

CREATE INDEX IF NOT EXISTS idx_prima_vac_pagos_empresa
  ON public.prima_vacacional_pagos(empresa_id);
CREATE INDEX IF NOT EXISTS idx_prima_vac_pagos_trab
  ON public.prima_vacacional_pagos(trabajador_id);

-- ── RLS ───────────────────────────────────────────────────
ALTER TABLE public.prima_vacacional_pagos ENABLE ROW LEVEL SECURITY;

-- Acceso solo a registros de la empresa del usuario (mismo patrón que vacaciones).
DO $$ BEGIN
  CREATE POLICY prima_vacacional_pagos_empresa ON public.prima_vacacional_pagos
    USING (empresa_id = (SELECT empresa_id FROM public.perfiles WHERE id = auth.uid()))
    WITH CHECK (empresa_id = (SELECT empresa_id FROM public.perfiles WHERE id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

REVOKE ALL ON public.prima_vacacional_pagos FROM anon;
