-- ============================================================================
-- Migración 52 — Día de descanso semanal trabajado (Art. 73 LFT) y desglose
--                de previsión social en el recibo
-- ============================================================================
-- Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--
-- Contexto (auditoría de eventos e imprimibles, 16-ago-2026):
--
--  1. Art. 73 LFT no estaba modelado. Quien trabajaba en su día de descanso
--     semanal sólo cobraba el día ordinario y, si era domingo, la prima del 25%
--     del Art. 71 — que es un concepto distinto y no lo sustituye. Falta el
--     salario DOBLE por el servicio prestado. El caso gemelo del Art. 75
--     (descanso obligatorio) sí estaba resuelto vía prima_festivo.
--
--  2. La previsión social del período (premios de puntualidad y asistencia,
--     ayuda de transporte — migración 18) se sumaba a total_percepciones pero
--     no tenía columna propia, así que el recibo impreso no podía desglosarla:
--     sus tablas no cuadraban contra el subtotal.
--
-- Idempotente (ADD COLUMN IF NOT EXISTS).
-- ============================================================================

ALTER TABLE public.recibos_nomina
  -- Art. 73 LFT — salario doble por el servicio en día de descanso semanal.
  -- Sólo la parte ADICIONAL: el salario ordinario del día ya viaja en
  -- salario_base, porque los días de descanso se pagan íntegros (Arts. 69-72).
  ADD COLUMN IF NOT EXISTS pago_descanso      NUMERIC(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dias_descanso_trab INTEGER       DEFAULT 0,
  -- Días festivos del Art. 74 efectivamente laborados que sustentan
  -- prima_festivo. Se guarda el conteo para que el recibo pueda imprimir
  -- "N días × salario diario × 2" y el importe sea verificable.
  ADD COLUMN IF NOT EXISTS dias_festivo_trab  INTEGER       DEFAULT 0,
  -- Previsión social del período (migración 18). El detalle fino sigue en
  -- prestaciones_detalle (JSONB); esta columna es el total para cuadrar.
  ADD COLUMN IF NOT EXISTS otras_prestaciones NUMERIC(12,2) DEFAULT 0;

-- Ningún concepto de percepción puede ser negativo.
ALTER TABLE public.recibos_nomina
  DROP CONSTRAINT IF EXISTS recibos_pago_descanso_no_neg;
ALTER TABLE public.recibos_nomina
  ADD CONSTRAINT recibos_pago_descanso_no_neg
  CHECK (pago_descanso >= 0 AND otras_prestaciones >= 0
         AND dias_descanso_trab >= 0 AND dias_festivo_trab >= 0);

COMMENT ON COLUMN public.recibos_nomina.pago_descanso IS
  'Art. 73 LFT — salario doble adicional por laborar en día de descanso semanal. No incluye el salario ordinario del día (va en salario_base) ni la prima dominical (prima_dominical).';
COMMENT ON COLUMN public.recibos_nomina.dias_festivo_trab IS
  'Días del Art. 74 LFT efectivamente laborados que sustentan prima_festivo.';
COMMENT ON COLUMN public.recibos_nomina.otras_prestaciones IS
  'Total de previsión social del período (premios, ayuda de transporte) — migración 18. El desglose por concepto vive en prestaciones_detalle.';
