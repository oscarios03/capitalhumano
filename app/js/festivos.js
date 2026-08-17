/**
 * Capital Humano MX — Días festivos oficiales (Art. 74 LFT) y
 * configuración editable de UMA / salarios mínimos.
 * Depende de: config.js (constantes de respaldo), db.js (CTX.empresa)
 */

// ── Caché en memoria ──────────────────────────────────────────────────────
let _festivosCache      = null;  // Map fecha(YYYY-MM-DD) -> registro dias_festivos
let _configValoresCache = null;  // { clave: {valor, vigencia_desde} }
let _configValoresIntentado = false;  // ¿hubo ya al menos un intento de carga?

// ═══════════════════════════════════════════════════════════════════════════
//  CONFIG_VALORES (UMA / salarios mínimos — nunca hardcodear)
// ═══════════════════════════════════════════════════════════════════════════
async function cargarConfigValores(forzar = false) {
  if (_configValoresCache && !forzar) return _configValoresCache;

  // Salir por donde se salga, ya hubo intento. vigencias.js sólo debe decir
  // "todavía se están cargando" mientras NO se haya intentado nunca; si no,
  // un fallo deja la app pidiendo recargar la página indefinidamente.
  _configValoresIntentado = true;

  let data = null, error = null;
  try {
    ({ data, error } = await window.supabase
      .from('config_valores')
      .select('clave, valor, vigencia_desde')
      .lte('vigencia_desde', new Date().toISOString().slice(0, 10))
      .order('vigencia_desde', { ascending: false }));
  } catch (e) {
    // Fallo de red, no de esquema: NO se cachea {} para que la siguiente
    // llamada reintente. Mientras tanto vigencias.js usa su tabla local
    // indexada por año, que es un respaldo seguro.
    console.warn('config_valores: no se pudo consultar:', e.message);
    return {};
  }

  if (error) {
    console.warn('config_valores no disponible (¿falta la migración 15?):', error.message);
    _configValoresCache = {};
    return _configValoresCache;
  }

  // Toma el valor de vigencia más reciente para cada clave. Se conserva
  // `vigencia_desde`: sin esa fecha no hay forma de saber si el valor caducó,
  // porque la consulta devuelve para siempre la última fila publicada aunque
  // sea de un ejercicio anterior. Lo usa vigencias.js.
  const map = {};
  for (const row of (data || [])) {
    if (!(row.clave in map)) {
      map[row.clave] = { valor: parseFloat(row.valor), vigencia_desde: row.vigencia_desde };
    }
  }
  _configValoresCache = map;
  return map;
}

/**
 * Obtiene un valor de config_valores ya cacheado (llamar a
 * cargarConfigValores() antes). Si no está disponible, usa el respaldo.
 *
 * Para salario mínimo y UMA usa _smgVigente()/_umaVigente() de vigencias.js:
 * validan la caducidad, esta función no.
 */
function getConfigValor(clave, fallback) {
  const v = _configValoresCache ? _configValoresCache[clave]?.valor : undefined;
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Registro completo de una clave, con su fecha de vigencia.
 * @returns {{valor:number, vigencia_desde:string}|null|undefined}
 *   el registro; `null` si la clave no está configurada;
 *   `undefined` si el caché todavía no se ha cargado.
 */
function getConfigValorVigencia(clave) {
  // Un intento fallido cuenta como "no configurado", no como "cargando": así
  // el cálculo cae al respaldo local por año en vez de bloquearse pidiendo
  // recargar la página, que no arreglaba nada.
  if (!_configValoresCache) return _configValoresIntentado ? null : undefined;
  return _configValoresCache[clave] || null;
}

// ═══════════════════════════════════════════════════════════════════════════
//  DÍAS FESTIVOS
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Carga y cachea en memoria los festivos oficiales (empresa_id NULL) y los
 * propios de la empresa actual. Se indexan por fecha ISO (YYYY-MM-DD).
 */
async function cargarFestivos(forzar = false) {
  if (_festivosCache && !forzar) return _festivosCache;

  const empresaId = (typeof CTX !== 'undefined' && CTX?.empresa?.id) || null;

  let query = window.supabase
    .from('dias_festivos')
    .select('id, empresa_id, fecha, descripcion, oficial')
    .order('fecha', { ascending: true });

  query = empresaId
    ? query.or(`empresa_id.is.null,empresa_id.eq.${empresaId}`)
    : query.is('empresa_id', null);

  const { data, error } = await query;

  if (error) {
    console.warn('dias_festivos no disponible (¿falta la migración 15?):', error.message);
    _festivosCache = new Map();
    return _festivosCache;
  }

  const map = new Map();
  for (const f of (data || [])) map.set(f.fecha, f); // el último (empresa) gana sobre el oficial si coinciden
  _festivosCache = map;
  return map;
}

/**
 * ¿La fecha ISO (YYYY-MM-DD) es un día festivo (oficial o propio de la
 * empresa)? Regresa el registro de dias_festivos o null.
 * Requiere haber llamado antes a cargarFestivos().
 */
function esFestivo(fechaISO) {
  if (!_festivosCache) return null;
  const clave = String(fechaISO || '').slice(0, 10);
  return _festivosCache.get(clave) || null;
}

/**
 * Días hábiles transcurridos entre dos fechas, sin contar el día inicial.
 * Espejo en JS de dias_habiles_transcurridos() (migración 41), para la cuenta
 * regresiva en vivo de la UI; la fuente de verdad para las alertas es la SQL.
 *
 * Calendario conservador a propósito: sábados, domingos y festivos OFICIALES
 * del art. 74 LFT. NO se descuentan los días de descanso propios de la empresa,
 * porque el plazo de cinco días hábiles del art. 47 corre ante el Tribunal y su
 * calendario no es el del patrón. Descontar de más alargaría el plazo aparente
 * y llevaría a perderlo.
 *
 * @param {string} desdeISO  YYYY-MM-DD (exclusivo)
 * @param {string} hastaISO  YYYY-MM-DD (inclusivo)
 */
function diasHabiles(desdeISO, hastaISO) {
  const desde = new Date(String(desdeISO).slice(0,10) + 'T00:00:00');
  const hasta = new Date(String(hastaISO).slice(0,10) + 'T00:00:00');
  if (isNaN(desde.getTime()) || isNaN(hasta.getTime()) || hasta <= desde) return 0;

  let n = 0;
  const cur = new Date(desde);
  cur.setDate(cur.getDate() + 1);
  while (cur <= hasta) {
    const dow = cur.getDay();               // 0 domingo, 6 sábado
    if (dow !== 0 && dow !== 6) {
      const iso = cur.toISOString().slice(0,10);
      const f = _festivosCache ? _festivosCache.get(iso) : null;
      if (!f || !f.oficial || f.empresa_id) n++;   // sólo descuenta el oficial
    }
    cur.setDate(cur.getDate() + 1);
  }
  return n;
}

/** Fecha límite tras N días hábiles contados desde la fecha dada. */
function fechaLimiteHabil(desdeISO, dias) {
  const cur = new Date(String(desdeISO).slice(0,10) + 'T00:00:00');
  if (isNaN(cur.getTime())) return null;
  let n = 0;
  while (n < dias) {
    cur.setDate(cur.getDate() + 1);
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) {
      const iso = cur.toISOString().slice(0,10);
      const f = _festivosCache ? _festivosCache.get(iso) : null;
      if (!f || !f.oficial || f.empresa_id) n++;
    }
  }
  return cur.toISOString().slice(0,10);
}

/** ¿La fecha ISO cae en domingo? */
function esDomingo(fechaISO) {
  const d = new Date(String(fechaISO || '').slice(0, 10) + 'T00:00:00');
  return !isNaN(d.getTime()) && d.getDay() === 0;
}

/** Festivos del año en curso (u otro), para pintar en la UI de administración. */
function festivosDelAnio(anio = new Date().getFullYear()) {
  if (!_festivosCache) return [];
  return [..._festivosCache.values()]
    .filter(f => f.fecha.startsWith(String(anio)))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Agrega un festivo propio de la empresa actual (nunca oficial). */
async function agregarFestivoEmpresa(fecha, descripcion) {
  const empresaId = CTX?.empresa?.id;
  if (!empresaId) throw new Error('No hay empresa en contexto.');
  const { error } = await window.supabase
    .from('dias_festivos')
    .insert({ empresa_id: empresaId, fecha, descripcion, oficial: false });
  if (error) throw error;
  await cargarFestivos(true);
}

/** Elimina un festivo propio de la empresa (las políticas RLS ya impiden borrar los oficiales). */
async function eliminarFestivoEmpresa(id) {
  const { error } = await window.supabase.from('dias_festivos').delete().eq('id', id);
  if (error) throw error;
  await cargarFestivos(true);
}
