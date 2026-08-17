-- ═══════════════════════════════════════════════════════════════════════════
--  Capital Humano MX — Migración 34b: tipos de documento del expediente
--
--  ⚠️ YA APLICADA EN PRODUCCIÓN. Este archivo es el respaldo del SQL que se
--  corrió vía MCP el 2026-07-17; se recuperó de
--  `supabase_migrations.schema_migrations` (version 20260717053654,
--  name `migration_tipos_documento_expediente`) porque nunca se versionó aquí.
--  Se aplicó tres minutos después de `34_migration_trabajadores_v4.sql`, de
--  ahí el `34b`.
--
--  Idempotente: `ADD VALUE IF NOT EXISTS` no falla si el valor ya existe.
-- ═══════════════════════════════════════════════════════════════════════════

-- Parte de la migración 34: tipos de documento del expediente.
-- Corrige que expediente.js ofrecía 'resguardo' sin que existiera en el enum.
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'resguardo';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'comprobante_domicilio';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'acta_nacimiento';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'csf';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'curp_doc';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'nss_doc';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'titulo_cedula';
ALTER TYPE tipo_documento_enum ADD VALUE IF NOT EXISTS 'examen_medico';
