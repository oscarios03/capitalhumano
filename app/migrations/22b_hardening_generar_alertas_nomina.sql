-- ═══════════════════════════════════════════════════════════════════════════
--  Capital Humano MX — Migración 22b: endurecimiento de generar_alertas_nomina
--
--  ⚠️ YA APLICADA EN PRODUCCIÓN. Este archivo es el respaldo del SQL que se
--  corrió vía MCP el 2026-07-09; se recuperó de
--  `supabase_migrations.schema_migrations` (version 20260709165334,
--  name `22b_hardening_generar_alertas_nomina`) porque nunca se versionó aquí.
--  No hay que volver a ejecutarla; existe para que la BD se pueda reconstruir
--  desde cero con solo los archivos de esta carpeta.
--
--  Idempotente: puede ejecutarse múltiples veces sin error.
-- ═══════════════════════════════════════════════════════════════════════════

-- Migración 22b: endurecer generar_alertas_nomina
-- · search_path fijo (evita inyección por search_path en SECURITY DEFINER)
-- · quitar EXECUTE al rol anon (solo usuarios autenticados corren alertas)
ALTER FUNCTION public.generar_alertas_nomina(uuid) SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.generar_alertas_nomina(uuid) FROM anon;
GRANT  EXECUTE ON FUNCTION public.generar_alertas_nomina(uuid) TO authenticated;
