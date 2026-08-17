-- ═══════════════════════════════════════════════════════════════════════════
--  Capital Humano MX — Migración 57: documenta por qué checador_intentos_fallidos
--                                     no tiene políticas RLS
--
--  Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--  Idempotente: sólo escribe COMMENT.
--
--  POR QUÉ EXISTE ESTA MIGRACIÓN
--
--  El linter de Supabase reporta `rls_enabled_no_policy` sobre esta tabla
--  (nivel INFO) y eso invita a "arreglarlo" añadiéndole una política. Sería un
--  error grave: la tabla guarda `credencial_hash` e `ip` de los intentos
--  FALLIDOS de PIN en el kiosco, y cualquier política para `authenticated`
--  expondría esos datos a los usuarios de la app.
--
--  El diseño es deliberado y ya estaba documentado en la migración 26 y en
--  AUDITORIA_SEGURIDAD.md, pero sólo en archivos: quien mire la base o el
--  linter no lo ve. Este COMMENT deja la intención donde sí se consulta.
--
--  Quien la usa es el Edge Function `checador-kiosco` con `service_role`, que
--  bypassa RLS por diseño de Supabase. RLS activa + cero políticas = negar todo
--  acceso directo desde el cliente, que es exactamente lo que se busca. Es el
--  mismo criterio que se aplicó a `config_valores` para las escrituras.
-- ═══════════════════════════════════════════════════════════════════════════

COMMENT ON TABLE public.checador_intentos_fallidos IS
  'Intentos fallidos de PIN en el kiosco, para el rate-limit del Edge Function checador-kiosco. NO LLEVA POLÍTICAS RLS A PROPÓSITO: guarda credencial_hash e ip, y sólo debe leerla/escribirla el Edge Function con service_role, que bypassa RLS. RLS activa sin políticas = acceso denegado a anon y authenticated, que es el comportamiento buscado. El linter la reporta como rls_enabled_no_policy (INFO); NO se corrige añadiendo una política: eso expondría hashes de credenciales e IPs a los usuarios de la app.';

COMMENT ON COLUMN public.checador_intentos_fallidos.credencial_hash IS
  'Hash de la credencial intentada. Nunca debe exponerse al cliente: sirve para detectar ataques dirigidos a un mismo trabajador.';
COMMENT ON COLUMN public.checador_intentos_fallidos.ip IS
  'IP del intento, para rate-limit por origen. Dato personal: no debe salir del Edge Function.';
