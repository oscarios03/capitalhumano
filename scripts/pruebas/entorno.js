// ─────────────────────────────────────────────────────────────────────────────
// Capital Humano MX — arnés para probar el código de app/js en Node
//
// La app son scripts clásicos de navegador: no hay módulos, no hay exports,
// todo vive en el global. Este arnés los carga en un contexto `vm` con lo
// mínimo del navegador simulado, y devuelve ese global para que las pruebas
// llamen a las funciones directamente.
//
// V8 comparte el ámbito léxico global entre scripts del mismo contexto, así que
// los `const` de nivel superior de un archivo (las tarifas de ISR, los tipos de
// cuota del IMSS) quedan visibles para los demás, igual que en el navegador.
// Por eso cada archivo se carga por separado y no concatenado: los rastros de
// pila conservan el nombre y la línea del archivo real.
//
// No necesita dependencias: se corre con el Node que ya tienes. Las comillas
// importan: es Node quien expande el patron, no el shell, y asi el comando
// funciona igual en PowerShell que en bash.
//     node --test "scripts/pruebas/**/*.test.js"
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');

// Orden de carga = el de las etiquetas <script> de app.html para estos cuatro.
// config y vigencias primero porque los demás leen sus constantes.
const ARCHIVOS = [
  'app/js/config.js',
  'app/js/festivos.js',
  'app/js/vigencias.js',
  'app/js/calculo.js',
  'app/js/nomina.js',
];

/**
 * Carga la app en un contexto nuevo y devuelve su global.
 *
 * Cada llamada crea un contexto limpio: una prueba no puede contaminar a otra
 * dejando estado en una variable de módulo.
 */
function cargarApp() {
  const global = {
    console,
    // La app se refiere a `window` para colgar cosas y para leer supabase.
    // Se apunta a sí mismo, igual que en el navegador.
    setTimeout, clearTimeout, setInterval, clearInterval,
    // Un DOM que siempre responde "no hay nada": las funciones de cálculo no
    // lo tocan, pero algunas comprobaciones `typeof document !== 'undefined'`
    // sí lo consultan.
    document: {
      getElementById: () => null,
      querySelector:  () => null,
      querySelectorAll: () => [],
      createElement:  () => ({ style: {}, classList: { add(){}, remove(){} }, appendChild(){} }),
    },
    localStorage: {
      _d: {},
      getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
      setItem(k, v) { this._d[k] = String(v); },
      removeItem(k) { delete this._d[k]; },
    },
    // Si algo intenta hablar con Supabase durante una prueba, que truene con un
    // mensaje claro en vez de fallar por `undefined`.
    supabase: new Proxy({}, {
      get() { throw new Error('Una prueba intentó consultar Supabase. Las funciones bajo prueba deben ser puras.'); },
    }),
  };
  global.window = global;
  global.globalThis = global;

  const ctx = vm.createContext(global);

  for (const rel of ARCHIVOS) {
    const abs = path.join(RAIZ, rel);
    vm.runInContext(fs.readFileSync(abs, 'utf8'), ctx, { filename: rel });
  }

  // Marca el caché de config_valores como "ya se intentó cargar y no hay nada".
  // Es el estado que hace que valorVigente() caiga a la tabla local por año de
  // vigencias.js (UMA 117.31, SMG 315.04 para 2026) en vez de bloquearse
  // pidiendo esperar a que cargue. Así las pruebas usan los MISMOS valores que
  // la app usaría sin conexión, sin inventar cifras aquí.
  vm.runInContext('_configValoresIntentado = true;', ctx, { filename: 'entorno-pruebas' });

  return global;
}

/** Empresa de referencia: sólo mínimos de ley, sin prestaciones superiores. */
function empresaMinima(extra = {}) {
  return {
    id: 'emp-prueba',
    nombre: 'Empresa de Prueba SA de CV',
    prima_riesgo_pct: 0.54355,
    isn_pct: 0.03,
    ...extra,
  };
}

/** Trabajador de referencia: lunes a viernes, 8 h, sin prestaciones extra. */
function trabajadorBase(extra = {}) {
  return {
    id: 'trab-0001',
    nombre: 'Trabajador de Prueba',
    fecha_ingreso: '2020-01-01',
    fecha_baja: null,
    salario_mensual: 15000,
    periodo_salario: 'mensual',
    dias_semana: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'],
    hora_inicio: '09:00',
    hora_fin: '18:00',
    hora_descanso_inicio: '14:00',
    hora_descanso_fin: '15:00',
    sbc: null,
    smg_zone: 'general',
    metodo_pago: 'transferencia',
    forma_pago: 'deposito',
    ...extra,
  };
}

/**
 * Contexto de período que espera _calcularReciboTrabajador.
 * Por omisión: la primera quincena de marzo de 2026, sin incidencias.
 */
function contextoPeriodo(app, opciones = {}) {
  const {
    fechaIni = '2026-03-01',
    fechaFin = '2026-03-15',
    empresa  = empresaMinima(),
    asistencia = [],
    incapacidades = [],
    vacaciones = [],
    prestaciones = [],
    descuentos = [],
    horasExtra = null,
    trabajadorId = 'trab-0001',
  } = opciones;

  const prest = app.prestacionesEmpresa(empresa);
  const uma = app._umaVigente();

  const porTrabajador = filas => (filas.length ? { [trabajadorId]: filas } : {});

  return {
    periodoId: 'per-0001',
    fechaIni, fechaFin,
    dIni: new Date(fechaIni + 'T00:00:00'),
    dFin: new Date(fechaFin + 'T00:00:00'),
    empresa,
    prest,
    asistMap: porTrabajador(asistencia),
    incapMap: porTrabajador(incapacidades),
    heMap:    horasExtra ? { [trabajadorId]: horasExtra } : {},
    vacMap:   porTrabajador(vacaciones),
    prestMap: porTrabajador(prestaciones),
    descMap:  porTrabajador(descuentos),
    UMA_DIARIA_2026: uma,
    SBC_TOPE_INFONAVIT: 25 * uma,
    smgDiarioVigente: app._smgVigente('general'),
    topeHEDoble: 9,          // Art. 68 LFT — 9 h semanales al doble en 2026-2027
    descuentosDisponibles: descuentos.length > 0,
  };
}

/** Genera registros de asistencia de un tipo para un rango de fechas ISO. */
function asistencias(fechas, tipo = 'asistencia', extra = {}) {
  return fechas.map(fecha => ({ fecha, tipo, ...extra }));
}

module.exports = { cargarApp, empresaMinima, trabajadorBase, contextoPeriodo, asistencias };
