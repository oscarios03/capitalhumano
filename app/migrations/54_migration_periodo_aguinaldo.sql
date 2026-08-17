-- ============================================================================
-- Migración 54 — El período de aguinaldo deja de confundirse con nómina ordinaria
-- ============================================================================
-- Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--
-- Contexto (auditoría de eventos e imprimibles, 16-ago-2026):
--
-- aguinaldo.js creaba el período "Aguinaldo <año>" del 1 al 20 de diciembre
-- SIN tipo. Eso tenía dos consecuencias, ambas caras:
--
--  1. generarNominaPeriodo() sólo filtra por frecuencia de pago cuando recibe
--     opts.tipoPeriodo. Con tipo NULL, generar la nómina de ese período creaba
--     recibos ordinarios de 20 días para TODA la plantilla —incluidos semanales
--     y mensuales— duplicando salario que las quincenas de diciembre ya cubren.
--
--  2. "Recalcular todo" sobre ese período sobrescribía total_percepciones,
--     total_deducciones y neto_pagar con los de una nómina ordinaria. Como el
--     payload de recibos no incluye aguinaldo_prop, esa columna conservaba su
--     valor pero quedaba FUERA del neto: el trabajador cobraba salario
--     duplicado y perdía el aguinaldo.
--
-- Se amplía el CHECK de periodos_nomina.tipo para admitir 'aguinaldo'. El
-- cliente (aguinaldo.js) ya marca el período con ese tipo y recalcularTodo()
-- (nomina.js) se niega a recalcularlo.
--
-- Idempotente.
-- ============================================================================

ALTER TABLE public.periodos_nomina
  DROP CONSTRAINT IF EXISTS periodos_nomina_tipo_check;

ALTER TABLE public.periodos_nomina
  ADD CONSTRAINT periodos_nomina_tipo_check
  CHECK (tipo IS NULL OR tipo IN ('semanal','quincenal','mensual','aguinaldo'));

COMMENT ON COLUMN public.periodos_nomina.tipo IS
  'Frecuencia de pago del período (semanal/quincenal/mensual) o ''aguinaldo'' para el período extraordinario del Art. 87 LFT, que sólo paga aguinaldo_prop y no cubre salario ordinario.';

-- Reclasificar los períodos de aguinaldo ya creados sin tipo, para que dejen de
-- ser recalculables como nómina ordinaria. Se identifican por sus recibos: sólo
-- traen aguinaldo_prop y ningún día de salario.
UPDATE public.periodos_nomina p
   SET tipo = 'aguinaldo'
 WHERE p.tipo IS NULL
   AND EXISTS (
     SELECT 1 FROM public.recibos_nomina r
      WHERE r.periodo_id = p.id
        AND COALESCE(r.aguinaldo_prop, 0) > 0)
   AND NOT EXISTS (
     SELECT 1 FROM public.recibos_nomina r
      WHERE r.periodo_id = p.id
        AND COALESCE(r.dias_laborados, 0) > 0);
