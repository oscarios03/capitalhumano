/**
 * Capital Humano MX — Telemetría de uso del producto (fase beta)
 *
 * REGLA DE ORO (la misma de tracking.js): todo esto es best-effort. Ningún
 * error de red, de RPC o de serialización puede romper una navegación, un
 * cálculo de nómina ni un guardado. Cada función atrapa lo suyo y, cuando
 * mucho, emite un console.warn.
 *
 * QUÉ MIDE Y POR QUÉ
 * Las tablas del dominio ya dejan rastro de los RESULTADOS (se creó un acta,
 * se cerró un período). Lo que no deja rastro en ningún lado —y es lo que
 * este módulo captura— son tres cosas:
 *   sesion   → quién entró y qué día (auth.users solo guarda el ÚLTIMO acceso)
 *   vista    → a qué pantallas entran y en cuáles se quedan
 *   friccion → dónde chocan: candado de plan, candado de rol, ruta inexistente,
 *              búsqueda sin resultados, error de JS
 * La fricción es la señal más valiosa del beta y la única imposible de
 * reconstruir después: quien topó con un candado y se fue no deja ni una fila.
 *
 * QUÉ NO SE MANDA NUNCA (frontera dura, no descuido)
 * Nada de datos personales de trabajadores: ni nombres, ni CURP/RFC/NSS, ni
 * salarios, ni el texto que teclea el usuario. Solo el nombre de la ruta, el
 * código del evento y un `detalle` estructurado y acotado (conteos, códigos de
 * feature, tipos de fricción). `_limpiarDetalle()` es quien hace cumplir esa
 * frontera: descarta cadenas largas y recorta las cortas. Si algún día se
 * empieza a mandar contenido, `uso_eventos` se convierte en un tratamiento de
 * datos personales con todo lo que eso implica bajo la LFPDPPP.
 *
 * CÓMO ENVÍA
 * Cola en memoria + vaciado cada 20 s, al ocultarse la pestaña y al cerrar.
 * Un RPC por evento sería una petición por clic de menú; en lote son ~3 por
 * sesión. Los eventos de tipo `error` se vacían de inmediato porque son
 * justamente los que se pierden si la pestaña se cae.
 *
 * Backend: migración 51 (`uso_eventos`, `registrar_uso_lote`, `v_uso_diario`,
 * `v_uso_beta`). Si la migración no está aplicada, el RPC devuelve error, se
 * atrapa y la app sigue igual.
 *
 * Depende de: config.js (APP_VERSION), app.js (CTX). No depende de db.js.
 *
 * API pública:
 *   initUso()                      → arranca la cola y registra la sesión
 *   usoVista(ruta)                 → el usuario entró a una pantalla
 *   usoAccion(nombre, detalle)     → hito de valor (cerró nómina, generó doc…)
 *   usoFriccion(tipo, ruta, detalle) → chocó con algo
 *   usoFlush()                     → vacía la cola ahora (no hace falta llamarla)
 */

// ─── Estado interno ─────────────────────────────────────────────────────────
const USO_MAX_COLA      = 60;      // tope de eventos en memoria; se tira lo más viejo
const USO_MAX_LOTE      = 200;     // el mismo tope que acepta registrar_uso_lote()
const USO_INTERVALO_MS  = 20000;   // vaciado periódico
const USO_DEDUP_MS      = 2000;    // ignora la misma vista repetida en <2 s

let _usoCola        = [];
let _usoTimer       = null;
let _usoIniciado    = false;
let _usoEnviando    = false;
let _usoUltimaVista = { ruta: null, t: 0 };

/** true si hay sesión utilizable; sin ella el RPC devolvería sin insertar. */
function _usoActivo() {
  try {
    return typeof CTX !== 'undefined' && !!CTX?.user && !!window.supabase;
  } catch (_e) {
    return false;
  }
}

/**
 * Deja pasar solo detalle chico y estructurado.
 *
 * El riesgo real no es el tamaño sino el contenido: es facilísimo pasar sin
 * querer `{ nombre: trabajador.nombre }` o el mensaje de un error que trae
 * datos dentro. Por eso las cadenas de más de 80 caracteres se descartan en
 * vez de recortarse — una cadena larga casi nunca es una etiqueta, casi
 * siempre es contenido. Los números y booleanos pasan tal cual.
 */
function _limpiarDetalle(detalle) {
  if (!detalle || typeof detalle !== 'object' || Array.isArray(detalle)) return null;
  const limpio = {};
  let campos = 0;
  for (const [k, v] of Object.entries(detalle)) {
    if (campos >= 12) break;
    if (v === null || v === undefined) continue;
    if (typeof v === 'number' && Number.isFinite(v)) { limpio[k] = v; campos++; continue; }
    if (typeof v === 'boolean') { limpio[k] = v; campos++; continue; }
    if (typeof v === 'string') {
      const s = v.trim();
      if (!s || s.length > 80) continue;   // ver comentario de arriba
      limpio[k] = s;
      campos++;
    }
  }
  return campos ? limpio : null;
}

/** Encola un evento. Nunca lanza. */
function _usoEncolar(evento, ruta, detalle) {
  try {
    if (!_usoActivo()) return;
    _usoCola.push({
      evento,
      ruta:    ruta ? String(ruta).slice(0, 64) : undefined,
      detalle: _limpiarDetalle(detalle) || undefined,
      ts:      new Date().toISOString(),
    });
    // Cola llena: se tira lo más viejo. Perder el evento antiguo es mejor que
    // crecer sin límite en una pestaña que lleva horas abierta.
    if (_usoCola.length > USO_MAX_COLA) _usoCola.splice(0, _usoCola.length - USO_MAX_COLA);
  } catch (_e) { /* best-effort */ }
}

/**
 * Vacía la cola contra el RPC en lote.
 *
 * `keepalive` no aplica aquí porque supabase-js usa su propio fetch; para el
 * cierre de pestaña el seguro real es el flush de `visibilitychange`, que
 * corre mientras la página todavía está viva.
 */
async function usoFlush() {
  if (_usoEnviando || !_usoCola.length || !_usoActivo()) return;

  const lote = _usoCola.splice(0, USO_MAX_LOTE);
  _usoEnviando = true;
  try {
    // OJO: los query builders de supabase-js v2 solo implementan .then() — no
    // .catch() ni .finally(). Nunca encadenar .catch() aquí; se lee el error
    // del objeto devuelto, que es lo que hace este bloque.
    const { error } = await window.supabase.rpc('registrar_uso_lote', {
      p_eventos:     lote,
      p_app_version: (typeof APP_VERSION !== 'undefined' ? APP_VERSION : null),
    });
    if (error) {
      // Se descarta el lote a propósito en vez de reintentar: si la migración
      // 51 no está aplicada, reencolar convertiría cada vaciado en un reintento
      // infinito que crece sin parar.
      console.warn('[uso] no se pudo registrar el lote:', error.message);
    }
  } catch (e) {
    console.warn('[uso] error al enviar telemetría:', e?.message || e);
  } finally {
    _usoEnviando = false;
  }
}

// ─── API pública ────────────────────────────────────────────────────────────

/** El usuario entró a una pantalla de la SPA. */
function usoVista(ruta, detalle) {
  if (!ruta) return;
  // `hashchange` + `navigate()` pueden disparar dos veces la misma vista.
  const ahora = Date.now();
  if (_usoUltimaVista.ruta === ruta && ahora - _usoUltimaVista.t < USO_DEDUP_MS) return;
  _usoUltimaVista = { ruta, t: ahora };
  _usoEncolar('vista', ruta, detalle);
}

/**
 * Hito de valor: cerró una nómina, generó un documento, dio de alta a alguien.
 * `nombre` es un código corto y estable ('nomina_cerrada'), no una frase.
 */
function usoAccion(nombre, detalle) {
  if (!nombre) return;
  _usoEncolar('accion', nombre, detalle);
}

/**
 * El usuario chocó con algo. `tipo` es la clase de choque
 * ('plan_bloqueado', 'rol_bloqueado', 'ruta_inexistente', 'busqueda_vacia'…)
 * y `ruta` dónde pasó.
 */
function usoFriccion(tipo, ruta, detalle) {
  if (!tipo) return;
  _usoEncolar('friccion', ruta, Object.assign({ tipo: String(tipo).slice(0, 40) }, detalle || {}));
}

/** Error de JS no atrapado. Se vacía de inmediato: si la pestaña muere, se pierde. */
function _usoError(msg, origen, linea) {
  _usoEncolar('error', (window.location.hash || '').replace('#', '').split('/')[0] || 'app', {
    // El mensaje se recorta fuerte: los errores de Postgres pueden traer
    // fragmentos de la fila que los provocó, y ahí sí puede haber datos de una
    // persona. 80 caracteres bastan para agrupar por causa.
    msg:    String(msg || '').slice(0, 80),
    origen: String(origen || '').split('/').pop().slice(0, 40),
    linea:  Number.isFinite(linea) ? linea : undefined,
  });
  usoFlush();
}

/** Arranca la telemetría. Idempotente: llamarla dos veces no duplica nada. */
function initUso() {
  if (_usoIniciado || !_usoActivo()) return;
  _usoIniciado = true;

  _usoEncolar('sesion', 'app', {
    ancho:  window.innerWidth,
    alto:   window.innerHeight,
    movil:  window.innerWidth < 768,
    // Zona horaria del cliente: sirve para saber si el "día" que ve el patrón
    // coincide con el que calcula la vista (que usa America/Mexico_City).
    tz:     (Intl.DateTimeFormat().resolvedOptions().timeZone || '').slice(0, 40),
  });

  _usoTimer = setInterval(usoFlush, USO_INTERVALO_MS);

  // El seguro real contra perder la cola: corre mientras la página vive.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') usoFlush();
  });
  window.addEventListener('pagehide', usoFlush);

  // Errores no atrapados. No existía ningún manejador global en la app: hasta
  // ahora, un error de JS en producción solo se enteraba quien tuviera la
  // consola abierta.
  window.addEventListener('error', ev => {
    _usoError(ev?.message, ev?.filename, ev?.lineno);
  });
  window.addEventListener('unhandledrejection', ev => {
    const r = ev?.reason;
    _usoError(r?.message || r, 'promise', null);
  });

  // Primer vaciado temprano: así una sesión que dura menos de 20 s igual queda
  // registrada, que es justo el caso de "entró, no encontró nada y se fue".
  setTimeout(usoFlush, 3000);
}
