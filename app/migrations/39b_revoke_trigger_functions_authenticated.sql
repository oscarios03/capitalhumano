-- ═══════════════════════════════════════════════════════════════════════════
--  Capital Humano MX — Migración 39b: revocar EXECUTE en funciones de trigger
--
--  ⚠️ YA APLICADA EN PRODUCCIÓN. Este archivo es el respaldo del SQL que se
--  corrió vía MCP el 2026-07-26; se recuperó de
--  `supabase_migrations.schema_migrations` (version 20260726075338,
--  name `39b_revoke_trigger_functions_authenticated`) porque nunca se versionó
--  aquí. Complementa a `39_fix_auditoria_prelanzamiento.sql`.
--
--  Idempotente: puede ejecutarse múltiples veces sin error.
-- ═══════════════════════════════════════════════════════════════════════════

-- Complemento de la migración 39: revocar EXECUTE de `authenticated` en las dos
-- funciones de TRIGGER. No hay razón para que un usuario de la app las tenga:
-- Postgres verifica EXECUTE al CREAR el trigger, no al dispararlo, así que los
-- triggers siguen funcionando igual (verificado con SET LOCAL ROLE authenticated
-- + claims de JWT reales dentro de una transacción revertida: la bitácora escribió
-- y la validación de fecha siguió rechazando).
REVOKE ALL ON FUNCTION public.zz_bitacora_registrar() FROM authenticated;
REVOKE ALL ON FUNCTION public.zz_validar_fecha_baja() FROM authenticated;
