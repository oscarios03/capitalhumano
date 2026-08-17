-- ═══════════════════════════════════════════════════════════════════════════
--  Capital Humano MX — Migración 51: Telemetría de uso del producto (fase beta)
--  Ejecutar en: Supabase Dashboard → SQL Editor → New Query
--
--  Idempotente: puede ejecutarse múltiples veces sin error.
--
--  PARA QUÉ EXISTE
--  El objetivo declarado del programa beta es saber cómo se usa el sistema a
--  diario. Hoy eso no se puede responder: `tracking.js` mide conversiones de
--  marketing (Google Ads, Meta), no uso del producto; `bitacora_auditoria`
--  (migración 39) solo tiene disparadores en `bajas`, `documentos_trabajador`
--  y `perfiles`; y `agente_ia_uso` / `documentos_generados` cubren dos
--  funciones de quince.
--
--  Lo que ya se puede derivar de las tablas del dominio son RESULTADOS (se
--  creó un acta, se cerró un período). Lo que falta —y es lo que esta
--  migración agrega— son las tres señales que no dejan rastro en el dominio:
--
--    1. sesión   — quién entró y qué día (auth.users solo guarda el ÚLTIMO acceso)
--    2. vista    — a qué pantallas entran y en cuáles se quedan
--    3. fricción — dónde chocan: gate de plan, gate de rol, ruta inexistente,
--                  búsqueda sin resultados, error de JS
--
--  La señal 3 es la más valiosa del beta y la única que no se puede
--  reconstruir después. Un usuario que topó con un candado de plan y se fue
--  no deja ninguna fila en ninguna tabla del dominio.
--
--  QUÉ NO SE GUARDA AQUÍ (decisión de diseño, no omisión)
--  Nada de datos personales de trabajadores: ni nombres, ni CURP/RFC/NSS, ni
--  salarios, ni el texto que escribe el usuario. Solo el nombre de la ruta, el
--  código del evento y un `detalle` estructurado y acotado (conteos, códigos
--  de feature). El módulo `app/js/uso.js` es el que respeta esa frontera; si
--  algún día se manda algo más, esta tabla se convierte en un tratamiento de
--  datos personales con todo lo que eso implica bajo la LFPDPPP.
--
--  RELACIÓN CON LA MIGRACIÓN 21 (planes)
--  `uso_eventos` NO se agrega al FOREACH de la 21 a propósito. Ese bloque
--  adjunta `zz_solo_lectura`, que bloquea escrituras cuando la suscripción
--  está vencida o en solo lectura. Si la telemetría llevara ese trigger,
--  dejaría de registrar exactamente en el momento que más interesa observar:
--  cuando el usuario topa con el muro de solo lectura. La escritura pasa por
--  una función SECURITY DEFINER, pero eso NO evita el trigger (SECURITY
--  DEFINER cambia el rol, no `auth.uid()`), así que la exclusión tiene que
--  ser explícita — que es esto.
--
--  DEPENDENCIAS
--  * `public.mi_empresa_id()` (migración 33) — requerida.
--  * `public.es_desarrollador()` (migración 37) — OPCIONAL: si no existe, la
--    política de lectura se omite con un NOTICE y la tabla queda sin lectura
--    para `authenticated`. El desarrollador la consulta igual desde el SQL
--    Editor, que corre como `postgres` y no pasa por RLS.
-- ═══════════════════════════════════════════════════════════════════════════


-- ── 0. Verificación previa (informativa, no aborta) ──────────────────────────
DO $$
BEGIN
  IF to_regprocedure('public.mi_empresa_id()') IS NULL THEN
    RAISE EXCEPTION 'Falta public.mi_empresa_id() (migración 33). Aplica la 33 antes de esta.';
  END IF;
  IF to_regprocedure('public.es_desarrollador()') IS NULL THEN
    RAISE NOTICE 'public.es_desarrollador() no existe (migración 37 sin aplicar): uso_eventos quedará sin política de SELECT para authenticated. Se puede leer desde el SQL Editor.';
  END IF;
END $$;


-- ── 1. Tabla de eventos ──────────────────────────────────────────────────────
-- BIGSERIAL y no UUID: es una tabla de alto volumen y append-only donde el id
-- solo sirve para ordenar y paginar, nunca se expone ni se referencia desde
-- el cliente. Un bigint pesa 8 bytes contra 16 y no fragmenta el índice.

CREATE TABLE IF NOT EXISTS public.uso_eventos (
  id          BIGSERIAL PRIMARY KEY,

  -- Nullable a propósito: si `mi_empresa_id()` todavía no resuelve (sesión
  -- recién iniciada, perfil incompleto) preferimos guardar el evento sin
  -- empresa que perderlo. Un evento huérfano sigue sirviendo para contar
  -- sesiones; uno que no se guardó no sirve para nada.
  empresa_id  UUID REFERENCES public.empresas(id)  ON DELETE CASCADE,
  usuario_id  UUID REFERENCES auth.users(id)       ON DELETE SET NULL,

  -- Taxonomía cerrada, al revés que `documentos_generados.tipo_documento`.
  -- Ahí la etiqueta es libre porque es un log de auditoría que solo se lee;
  -- aquí se agrega y se compara entre empresas, y una taxonomía que crece
  -- sola vuelve incomparables los cortes de un mes contra los del siguiente.
  evento      TEXT NOT NULL,

  -- Ruta de la SPA ('nomina', 'expediente', …) o etiqueta de la acción.
  ruta        TEXT,

  -- Estructurado y acotado. Nunca datos personales — ver encabezado.
  detalle     JSONB,

  -- De `APP_VERSION` en config.js: permite separar "esto falla" de "esto
  -- fallaba en el build de julio".
  app_version TEXT,

  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uso_eventos_evento_valido
    CHECK (evento IN ('sesion','vista','accion','friccion','error')),
  CONSTRAINT uso_eventos_ruta_largo
    CHECK (ruta IS NULL OR length(ruta) <= 64),
  CONSTRAINT uso_eventos_version_largo
    CHECK (app_version IS NULL OR length(app_version) <= 20)
);

-- Corte diario por empresa (la consulta del tablero semanal)
CREATE INDEX IF NOT EXISTS idx_uso_eventos_empresa_fecha
  ON public.uso_eventos (empresa_id, creado_en DESC);
-- Corte global por tipo de evento (qué módulos se usan, dónde hay fricción)
CREATE INDEX IF NOT EXISTS idx_uso_eventos_evento_fecha
  ON public.uso_eventos (evento, creado_en DESC);
-- Purga por antigüedad (sección 5)
CREATE INDEX IF NOT EXISTS idx_uso_eventos_fecha
  ON public.uso_eventos (creado_en);

COMMENT ON TABLE public.uso_eventos IS
  'Telemetría de uso del producto para la fase beta: sesiones, vistas, acciones de valor, fricción y errores de JS. No contiene datos personales de trabajadores. Se escribe únicamente vía registrar_uso()/registrar_uso_lote(); se lee solo por el desarrollador.';
COMMENT ON COLUMN public.uso_eventos.evento IS
  'sesion | vista | accion | friccion | error. Taxonomía cerrada a propósito: si crece sin control, los cortes dejan de ser comparables entre meses.';
COMMENT ON COLUMN public.uso_eventos.detalle IS
  'JSONB estructurado y acotado (máx. ~2 KB). Prohibido meter nombres, CURP/RFC/NSS, salarios o texto libre del usuario.';


-- ── 2. RLS ───────────────────────────────────────────────────────────────────
-- Es telemetría transversal del producto, no datos del inquilino: un cliente
-- no tiene por qué leerla y el desarrollador la necesita entre empresas.
-- Sin políticas de INSERT/UPDATE/DELETE para `authenticated`: escriben solo
-- las funciones SECURITY DEFINER de la sección 3, el SQL Editor y
-- `service_role` (que bypassa RLS por diseño de Supabase). Así nadie puede
-- falsear ni borrar su propio rastro desde la consola del navegador.

ALTER TABLE public.uso_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "uso_eventos_select_dev" ON public.uso_eventos;
DO $$
BEGIN
  IF to_regprocedure('public.es_desarrollador()') IS NOT NULL THEN
    EXECUTE $pol$
      CREATE POLICY "uso_eventos_select_dev" ON public.uso_eventos FOR SELECT
        TO authenticated
        USING ((SELECT public.es_desarrollador()))
    $pol$;
  END IF;
END $$;


-- ── 3. Escritura ─────────────────────────────────────────────────────────────
-- REGLA: estas funciones NUNCA levantan una excepción. Si la telemetría
-- falla, el usuario no se puede enterar y mucho menos quedarse trabado — el
-- valor de medir jamás justifica romper la operación de una nómina.
--
-- No reciben `p_empresa_id`: la empresa se deriva de `mi_empresa_id()` del
-- lado del servidor. Por eso no necesitan la compuerta de "no autorizado para
-- esta empresa" del patrón de `generar_alertas` — no hay parámetro que
-- falsear.

CREATE OR REPLACE FUNCTION public.registrar_uso_lote(
  p_eventos     JSONB,
  p_app_version TEXT DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     UUID;
  v_empresa UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN RETURN; END IF;                    -- anónimo: no se registra

  IF p_eventos IS NULL
     OR jsonb_typeof(p_eventos) <> 'array'
     OR jsonb_array_length(p_eventos) = 0
     OR jsonb_array_length(p_eventos) > 200 THEN           -- tope antiabuso
    RETURN;
  END IF;

  BEGIN
    v_empresa := public.mi_empresa_id();
  EXCEPTION WHEN OTHERS THEN
    v_empresa := NULL;                                     -- perfil aún sin empresa
  END;

  INSERT INTO public.uso_eventos
    (empresa_id, usuario_id, evento, ruta, detalle, app_version, creado_en)
  SELECT
    v_empresa,
    v_uid,
    e->>'evento',
    left(NULLIF(e->>'ruta', ''), 64),
    -- Se descarta el detalle si viene demasiado grande en vez de rechazar el
    -- evento completo: el evento vale aunque su contexto no quepa.
    CASE
      WHEN e->'detalle' IS NULL OR jsonb_typeof(e->'detalle') <> 'object' THEN NULL
      WHEN pg_column_size(e->'detalle') > 2000                            THEN NULL
      ELSE e->'detalle'
    END,
    left(NULLIF(p_app_version, ''), 20),
    -- El reloj del cliente no es confiable (y con lotes diferidos puede venir
    -- desfasado a propósito). Se acepta la marca del cliente solo si cae
    -- dentro de ±1 día de la hora del servidor; si no, se usa now().
    COALESCE(
      (SELECT ts FROM (SELECT (e->>'ts')::timestamptz AS ts) s
        WHERE s.ts BETWEEN now() - interval '1 day' AND now() + interval '1 day'),
      now()
    )
  FROM (
    SELECT value AS e
    FROM jsonb_array_elements(p_eventos)
    LIMIT 200
  ) src
  WHERE e->>'evento' IN ('sesion','vista','accion','friccion','error');

EXCEPTION WHEN OTHERS THEN
  -- Incluye el caso de una marca de tiempo malformada en el lote: se pierde
  -- ese lote, no la sesión del usuario.
  RETURN;
END $$;

REVOKE EXECUTE ON FUNCTION public.registrar_uso_lote(JSONB, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.registrar_uso_lote(JSONB, TEXT) TO authenticated;

COMMENT ON FUNCTION public.registrar_uso_lote(JSONB, TEXT) IS
  'Inserta un lote de eventos de uso (máx. 200). Deriva empresa y usuario del servidor; nunca levanta excepción. La llama app/js/uso.js al vaciar su cola.';


-- Conveniencia para un solo evento, desde cualquier módulo del frontend.
CREATE OR REPLACE FUNCTION public.registrar_uso(
  p_evento      TEXT,
  p_ruta        TEXT  DEFAULT NULL,
  p_detalle     JSONB DEFAULT NULL,
  p_app_version TEXT  DEFAULT NULL
) RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT public.registrar_uso_lote(
    jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object('evento', p_evento, 'ruta', p_ruta, 'detalle', p_detalle))
    ),
    p_app_version
  );
$$;

REVOKE EXECUTE ON FUNCTION public.registrar_uso(TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.registrar_uso(TEXT, TEXT, JSONB, TEXT) TO authenticated;

COMMENT ON FUNCTION public.registrar_uso(TEXT, TEXT, JSONB, TEXT) IS
  'Atajo de un solo evento sobre registrar_uso_lote(). SECURITY INVOKER a propósito: no toca tablas, solo delega en la función que sí es DEFINER.';


-- ── 4. Vista de actividad diaria ─────────────────────────────────────────────
-- Une el rastro que dejan las tablas del dominio (resultados) con
-- `uso_eventos` (intención y fricción), a un renglón por empresa/día/acción.
--
-- Se construye con SQL dinámico porque las columnas de fecha NO son uniformes
-- —hay `creado_en`, `created_at`, `generado_en`, `fecha_generacion` y
-- `fecha_aplicacion`— y porque varias tablas pueden no existir todavía según
-- qué migraciones se hayan aplicado (37 reportes_bug, 39 agente_ia_uso, 40
-- rescisiones, 44 acuses, 47 documentos_generados). Una vista que nombra una
-- tabla inexistente no se crea, y con ella se caería toda la migración.

DO $$
DECLARE
  -- (tabla, columna de fecha, etiqueta de acción)
  fuentes  TEXT[][] := ARRAY[
    ['trabajadores',          'creado_en',        'alta_trabajador'],
    ['asistencia',            'creado_en',        'asistencia'],
    ['checadas',              'creado_en',        'checada'],
    ['periodos_nomina',       'created_at',       'periodo_nomina'],
    ['recibos_nomina',        'created_at',       'recibo_nomina'],
    ['contratos',             'fecha_generacion', 'contrato'],
    ['actas',                 'creado_en',        'acta'],
    ['bajas',                 'creado_en',        'baja'],
    ['rescisiones',           'creado_en',        'rescision'],
    ['propuestas_baja',       'creado_en',        'propuesta_baja'],
    ['vacaciones',            'creado_en',        'vacaciones'],
    ['incapacidades',         'creado_en',        'incapacidad'],
    ['resguardos',            'created_at',       'resguardo'],
    ['movimientos_imss',      'created_at',       'movimiento_imss'],
    ['descuentos_aplicados',  'fecha_aplicacion', 'descuento'],
    ['prestaciones_trabajador','created_at',      'prestacion'],
    ['ptu_ejercicios',        'creado_en',        'ptu'],
    ['puestos',               'created_at',       'puesto'],
    ['sucursales',            'created_at',       'sucursal'],
    ['documentos_trabajador', 'created_at',       'expediente'],
    ['documentos_generados',  'generado_en',      'documento_generado'],
    ['acuses_documentos',     'creado_en',        'acuse'],
    ['agente_ia_uso',         'creado_en',        'agente_ia'],
    ['reportes_bug',          'creado_en',        'reporte_bug']
  ];
  i        INT;
  partes   TEXT[] := ARRAY[]::TEXT[];
  sql_view TEXT;
  invoker  BOOLEAN := current_setting('server_version_num')::INT >= 150000;
BEGIN
  FOR i IN 1 .. array_length(fuentes, 1) LOOP
    -- Se exige que existan la tabla Y la columna: una tabla creada por una
    -- migración incompleta puede no tener todavía su columna de fecha.
    IF to_regclass('public.' || fuentes[i][1]) IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name   = fuentes[i][1]
            AND column_name  = fuentes[i][2]
       )
    THEN
      partes := partes || format(
        'SELECT empresa_id, (%I AT TIME ZONE ''America/Mexico_City'')::date AS dia, %L::text AS accion FROM public.%I',
        fuentes[i][2], fuentes[i][3], fuentes[i][1]
      );
    END IF;
  END LOOP;

  -- uso_eventos aporta su propia etiqueta (sesion/vista/accion/friccion/error)
  -- El `::text` NO es decorativo: sin él el literal llega sin tipo, Postgres
  -- resuelve `||` como array||array en vez de array||elemento e intenta parsear
  -- la cadena como literal de arreglo ("malformed array literal"). Los appends
  -- del bucle de arriba se salvan porque format() ya devuelve text.
  partes := partes ||
    'SELECT empresa_id, (creado_en AT TIME ZONE ''America/Mexico_City'')::date AS dia, evento AS accion FROM public.uso_eventos'::text;

  sql_view := format(
    'CREATE OR REPLACE VIEW public.v_uso_diario %s AS
     WITH eventos AS (%s)
     SELECT empresa_id, dia, accion, count(*)::bigint AS n
     FROM eventos
     WHERE empresa_id IS NOT NULL
     GROUP BY 1, 2, 3',
    CASE WHEN invoker THEN 'WITH (security_invoker = on)' ELSE '' END,
    array_to_string(partes, E'\n       UNION ALL ')
  );

  EXECUTE sql_view;

  -- Sin `security_invoker` (PostgreSQL < 15) la vista corre con los permisos
  -- de su dueño y se saltaría RLS, exponiendo los datos de TODAS las empresas
  -- a cualquier autenticado. En ese caso no se le concede a nadie: se consulta
  -- desde el SQL Editor y punto.
  IF NOT invoker THEN
    EXECUTE 'REVOKE ALL ON public.v_uso_diario FROM authenticated, anon';
    RAISE NOTICE 'PostgreSQL < 15: v_uso_diario creada SIN security_invoker y sin permisos para authenticated. Consúltala desde el SQL Editor.';
  ELSE
    EXECUTE 'REVOKE ALL ON public.v_uso_diario FROM anon';
    EXECUTE 'GRANT SELECT ON public.v_uso_diario TO authenticated';
  END IF;
END $$;

COMMENT ON VIEW public.v_uso_diario IS
  'Un renglón por empresa/día/acción: actividad derivada de las tablas del dominio más los eventos de uso_eventos. Fechas convertidas a America/Mexico_City para que "el día" coincida con el día laboral del cliente. Se construye dinámicamente: solo incluye las tablas que existen al momento de correr la migración 51 — si después se aplican otras migraciones, hay que volver a ejecutar esta sección.';


-- ── 5. Vista de resumen del beta ─────────────────────────────────────────────
-- Es la consulta que se mira una vez por semana durante el programa: una
-- empresa por renglón, con las métricas del funnel (activación, hábito,
-- valor) ya calculadas. `v_uso_diario` es la primitiva; ésta es la respuesta.

DO $$
DECLARE
  invoker BOOLEAN := current_setting('server_version_num')::INT >= 150000;
BEGIN
  EXECUTE format($v$
    CREATE OR REPLACE VIEW public.v_uso_beta %s AS
    SELECT
      e.id                                   AS empresa_id,
      e.nombre                               AS empresa,
      min(u.dia)                             AS primer_uso,
      max(u.dia)                             AS ultimo_uso,
      current_date - max(u.dia)              AS dias_sin_usar,
      count(DISTINCT u.dia) FILTER (WHERE u.dia > current_date - 7)  AS dias_activos_7,
      count(DISTINCT u.dia) FILTER (WHERE u.dia > current_date - 30) AS dias_activos_30,
      count(DISTINCT u.accion)                                       AS modulos_distintos,
      coalesce(sum(u.n) FILTER (WHERE u.accion = 'alta_trabajador'),    0) AS trabajadores,
      coalesce(sum(u.n) FILTER (WHERE u.accion = 'periodo_nomina'),     0) AS periodos_nomina,
      coalesce(sum(u.n) FILTER (WHERE u.accion = 'documento_generado'), 0) AS documentos,
      coalesce(sum(u.n) FILTER (WHERE u.accion = 'friccion'),           0) AS fricciones,
      coalesce(sum(u.n) FILTER (WHERE u.accion = 'error'),              0) AS errores,
      -- Etapa del funnel, con los mismos cortes del plan de beta.
      CASE
        WHEN coalesce(sum(u.n) FILTER (WHERE u.accion = 'periodo_nomina'), 0) >= 2
             AND count(DISTINCT u.dia) FILTER (WHERE u.dia > current_date - 7) >= 3
          THEN '5-valor'
        WHEN count(DISTINCT u.dia) FILTER (WHERE u.dia > current_date - 7) >= 3
          THEN '4-habito'
        WHEN coalesce(sum(u.n) FILTER (WHERE u.accion = 'alta_trabajador'), 0) >= 10
          THEN '3-activada'
        WHEN max(u.dia) IS NOT NULL
          THEN '2-exploro'
        ELSE '1-sin-uso'
      END                                    AS etapa
    FROM public.empresas e
    LEFT JOIN public.v_uso_diario u ON u.empresa_id = e.id
    GROUP BY e.id, e.nombre
  $v$, CASE WHEN invoker THEN 'WITH (security_invoker = on)' ELSE '' END);

  IF NOT invoker THEN
    EXECUTE 'REVOKE ALL ON public.v_uso_beta FROM authenticated, anon';
  ELSE
    EXECUTE 'REVOKE ALL ON public.v_uso_beta FROM anon';
    EXECUTE 'GRANT SELECT ON public.v_uso_beta TO authenticated';
  END IF;
END $$;

COMMENT ON VIEW public.v_uso_beta IS
  'Tablero semanal del programa beta: una empresa por renglón con días activos, módulos distintos, hitos de valor y su etapa del funnel. Los cortes de `etapa` replican los del plan (10 trabajadores = activada, 3 días/semana = hábito, 2 períodos = valor).';


-- ── 6. Purga ─────────────────────────────────────────────────────────────────
-- La telemetría crece rápido y envejece mal: a los seis meses ya no informa
-- nada que no se haya usado. Guardar menos también es la postura correcta
-- frente al principio de proporcionalidad de la LFPDPPP.

CREATE OR REPLACE FUNCTION public.limpiar_uso_eventos(p_dias INT DEFAULT 180)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_borrados INT;
BEGIN
  IF p_dias IS NULL OR p_dias < 7 THEN
    RAISE EXCEPTION 'p_dias debe ser >= 7 (recibido: %)', p_dias;
  END IF;
  DELETE FROM public.uso_eventos WHERE creado_en < now() - make_interval(days => p_dias);
  GET DIAGNOSTICS v_borrados = ROW_COUNT;
  RETURN v_borrados;
END $$;

-- Mantenimiento: nunca desde el navegador. Solo SQL Editor, service_role o cron.
REVOKE EXECUTE ON FUNCTION public.limpiar_uso_eventos(INT) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.limpiar_uso_eventos(INT) IS
  'Borra eventos de uso más viejos que p_dias (mínimo 7, por omisión 180) y devuelve cuántos borró. Sin EXECUTE para authenticated: es mantenimiento, no una operación de la app.';

-- Opcional, si pg_cron está habilitado — cada domingo a las 04:00:
--   SELECT cron.schedule('limpiar-uso-eventos', '0 4 * * 0',
--                        $$SELECT public.limpiar_uso_eventos(180)$$);


-- ═══════════════════════════════════════════════════════════════════════════
--  CONSULTAS DEL BETA (copiar al SQL Editor)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Tablero semanal — una empresa por renglón, ordenadas por riesgo de abandono:
--   SELECT empresa, etapa, dias_activos_7, dias_activos_30, dias_sin_usar,
--          trabajadores, periodos_nomina, documentos, fricciones, errores
--     FROM public.v_uso_beta
--    ORDER BY etapa, dias_sin_usar DESC NULLS FIRST;
--
-- Empresas activas por día (últimos 30 días):
--   SELECT dia, count(DISTINCT empresa_id) AS empresas_activas
--     FROM public.v_uso_diario
--    WHERE dia > current_date - 30
--    GROUP BY 1 ORDER BY 1;
--
-- LA CONSULTA MÁS VALIOSA DEL BETA — qué módulos no abrió nadie.
-- Lo que no aparezca en este resultado es una función construida que nadie usó:
--   SELECT accion, count(DISTINCT empresa_id) AS empresas, sum(n) AS veces
--     FROM public.v_uso_diario
--    WHERE dia > current_date - 30
--    GROUP BY 1 ORDER BY 2 DESC, 3 DESC;
--
-- Dónde chocan (fricción por tipo y ruta):
--   SELECT ruta, detalle->>'tipo' AS tipo, count(*) AS veces,
--          count(DISTINCT empresa_id) AS empresas
--     FROM public.uso_eventos
--    WHERE evento = 'friccion' AND creado_en > now() - interval '30 days'
--    GROUP BY 1, 2 ORDER BY 3 DESC;
--
-- Errores de JS agrupados por mensaje y versión:
--   SELECT app_version, detalle->>'msg' AS mensaje, ruta,
--          count(*) AS veces, max(creado_en) AS ultimo
--     FROM public.uso_eventos
--    WHERE evento = 'error' AND creado_en > now() - interval '30 days'
--    GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 50;
--
-- Embudo de pantallas — a cuáles entran y desde dónde no pasan:
--   SELECT ruta, count(*) AS vistas, count(DISTINCT usuario_id) AS usuarios,
--          count(DISTINCT empresa_id) AS empresas
--     FROM public.uso_eventos
--    WHERE evento = 'vista' AND creado_en > now() - interval '30 days'
--    GROUP BY 1 ORDER BY 2 DESC;
--
-- Tiempo hasta el primer valor (alta de cuenta → primer documento generado):
--   SELECT e.nombre,
--          min(d.generado_en)::date - min(t.creado_en)::date AS dias_al_primer_documento
--     FROM public.empresas e
--     LEFT JOIN public.trabajadores t        ON t.empresa_id = e.id
--     LEFT JOIN public.documentos_generados d ON d.empresa_id = e.id
--    GROUP BY e.id, e.nombre
--    ORDER BY 2 NULLS LAST;
-- ═══════════════════════════════════════════════════════════════════════════
