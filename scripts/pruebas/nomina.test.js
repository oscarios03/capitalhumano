// ─────────────────────────────────────────────────────────────────────────────
// Pruebas del cálculo de un recibo de nómina.
//
//     node --test "scripts/pruebas/**/*.test.js"
//
// Estas pruebas existen porque _calcularReciboTrabajador dejó de ser el cuerpo
// de un bucle dentro de una función de 776 líneas que abría veinte queries.
// Ahora entra por parámetro todo lo que necesita, así que se puede ejecutar sin
// base de datos y comprobar el resultado peso por peso.
//
// Los importes esperados salen de docs/casos-prueba-fiscal.md (calculados a
// mano contra el Anexo 8 de la RMF y la Ley del Seguro Social) o se derivan de
// los mínimos de la LFT que el propio código cita. Cuando cambie la UMA
// (febrero) o el Anexo 8 (enero), varias de estas cifras cambian: recalcularlas
// con la fuente oficial antes de dar por rota una prueba.
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

const { test, describe, before } = require('node:test');
const assert = require('node:assert');
const E = require('./entorno.js');

let app;
before(() => { app = E.cargarApp(); });

// El trabajador de referencia gana $15,000 mensuales = $500 diarios exactos,
// para que los importes esperados se puedan verificar de cabeza.
const SALARIO_DIARIO = 500;

/** Atajo: calcula el recibo del trabajador base con las opciones dadas. */
function recibo(opciones = {}, cambiosTrabajador = {}) {
  const t = E.trabajadorBase(cambiosTrabajador);
  const ctx = E.contextoPeriodo(app, opciones);
  return app._calcularReciboTrabajador(t, ctx);
}

// ═══════════════════════════════════════════════════════════════════════════
describe('ISR — casos de docs/casos-prueba-fiscal.md', () => {

  test('1.1 base mensual de $10,000 retiene $193.37', () => {
    const r = app.calcISR(10000, 'mensual');
    assert.strictEqual(r.isr, 729.02);
    assert.strictEqual(r.subsidio, 535.65);
    assert.strictEqual(r.isrNeto, 193.37);
  });

  test('1.2 el subsidio se topa al ISR, nunca se entrega en efectivo', () => {
    const r = app.calcISR(8000, 'mensual');
    assert.strictEqual(r.subsidio, r.isr, 'el subsidio no puede exceder al ISR');
    assert.strictEqual(r.isrNeto, 0);
  });

  test('1.3 la tarifa quincenal equivale a la mensual dentro de $1', () => {
    const quincenal = app.calcISR(5000, 'quincenal').isrNeto * 2.0267;
    const mensual   = app.calcISR(10133, 'mensual').isrNeto;
    assert.ok(Math.abs(quincenal - mensual) < 1,
      `quincenal ${quincenal.toFixed(2)} vs mensual ${mensual.toFixed(2)}`);
  });

  test('1.4 base cero no retiene nada', () => {
    // Campo por campo y no deepStrictEqual: el objeto viene del contexto `vm`,
    // así que su prototipo es el de OTRO realm y la comparación estricta
    // fallaría por eso aunque los valores sean idénticos.
    const r = app.calcISR(0, 'mensual');
    assert.strictEqual(r.isr, 0);
    assert.strictEqual(r.subsidio, 0);
    assert.strictEqual(r.isrNeto, 0);
  });

  test('1.5 por encima del límite del subsidio, el subsidio es cero', () => {
    const r = app.calcISR(15000, 'mensual');
    assert.strictEqual(r.subsidio, 0);
    assert.strictEqual(r.isrNeto, r.isr);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Días que cubre el salario base', () => {

  test('una quincena completa sin incidencias paga los 15 días naturales', () => {
    const { recibo: c } = recibo();
    assert.strictEqual(c.dias_laborados, 15);
    assert.strictEqual(c.salario_base, SALARIO_DIARIO * 15);
  });

  test('el descanso semanal se paga aunque no haya registro de asistencia', () => {
    // Arts. 69-72 LFT. Sólo se capturan los días trabajados de lunes a viernes;
    // los sábados y domingos no aparecen en `asistencia`. Aun así el salario
    // cubre los 15 días naturales: contar sólo los días registrados dejaba el
    // séptimo día sin pagar.
    const habiles = ['2026-03-02','2026-03-03','2026-03-04','2026-03-05','2026-03-06',
                     '2026-03-09','2026-03-10','2026-03-11','2026-03-12','2026-03-13'];
    const { recibo: c } = recibo({ asistencia: E.asistencias(habiles) });
    assert.strictEqual(c.dias_laborados, 15);
    assert.strictEqual(c.salario_base, SALARIO_DIARIO * 15);
  });

  test('quien ingresa a media quincena sólo cobra sus días de vigencia', () => {
    // Arts. 82 y 83 LFT: el salario se debe por el tiempo puesto a disposición.
    const { recibo: c } = recibo({}, { fecha_ingreso: '2026-03-11' });
    assert.strictEqual(c.dias_laborados, 5);   // del 11 al 15, ambos inclusive
    assert.strictEqual(c.salario_base, SALARIO_DIARIO * 5);
  });

  test('sin traslape con el período no se genera recibo', () => {
    assert.strictEqual(recibo({}, { fecha_ingreso: '2026-04-01' }), null);
    assert.strictEqual(recibo({}, { fecha_baja:    '2026-02-01' }), null);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Ausencias', () => {

  test('la falta injustificada se descuenta como deducción, no del salario base', () => {
    // El recibo imprime "N días × salario diario", así que salario_base debe
    // seguir cuadrando con dias_laborados; la falta va aparte y visible.
    const { recibo: c } = recibo({ asistencia: E.asistencias(['2026-03-04'], 'falta') });
    assert.strictEqual(c.dias_laborados, 15);
    assert.strictEqual(c.salario_base, SALARIO_DIARIO * 15);
    assert.strictEqual(c.dias_falta, 1);
    assert.strictEqual(c.monto_faltas, SALARIO_DIARIO);
    assert.strictEqual(c.neto_pagar, parseFloat((c.total_percepciones - c.total_deducciones).toFixed(2)));
  });

  test('la falta JUSTIFICADA tampoco se paga', () => {
    // Regla de negocio explícita: justificar una falta evita la sanción del
    // Art. 47 fr. X, no convierte el día en tiempo trabajado.
    const { recibo: c } = recibo({ asistencia: E.asistencias(['2026-03-04'], 'falta_justif') });
    assert.strictEqual(c.dias_falta_justif, 1);
    assert.strictEqual(c.monto_falta_justif, SALARIO_DIARIO);
  });

  test('la suspensión disciplinaria sale en línea propia y no devenga salario', () => {
    // Art. 423 fr. X LFT. No es un "descuento" del Art. 110 (no está sujeta a
    // sus topes): simplemente no se prestó el servicio.
    const { recibo: c } = recibo({ asistencia: E.asistencias(['2026-03-04','2026-03-05'], 'suspension') });
    assert.strictEqual(c.dias_suspension, 2);
    assert.strictEqual(c.monto_suspension, SALARIO_DIARIO * 2);
  });

  test('las ausencias sin goce reducen la base de ISR y de IMSS', () => {
    // Retener sobre un bruto que el trabajador no cobra le quita de más:
    // el ISR es progresivo y la cuota obrera saldría de un ingreso inexistente.
    const sinFalta = recibo().recibo;
    const conFalta = recibo({ asistencia: E.asistencias(['2026-03-04'], 'falta') }).recibo;
    assert.ok(conFalta.percepciones_gravadas < sinFalta.percepciones_gravadas,
      'la base gravable debe bajar al faltar un día');
    assert.ok(conFalta.cuota_imss < sinFalta.cuota_imss,
      'la cuota obrera del IMSS debe bajar al faltar un día');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Tiempo extraordinario (Arts. 66-68 LFT)', () => {

  // La jornada del trabajador base es de 8 h (09:00-18:00 con 1 h de comida),
  // así que la hora ordinaria es 500/8 = $62.50.
  const HORA_ORDINARIA = 62.5;

  test('las primeras 9 horas de la semana van al doble', () => {
    const { recibo: c } = recibo({
      asistencia: [{ fecha: '2026-03-03', tipo: 'asistencia', horas_extra: 6 }],
    });
    assert.strictEqual(c.horas_extra, 6);
    assert.strictEqual(c.horas_extra_dobles, 6);
    assert.strictEqual(c.horas_extra_triples, 0);
    assert.strictEqual(c.monto_horas_extra, 6 * HORA_ORDINARIA * 2);
  });

  test('lo que pasa de 9 horas en la SEMANA va al triple', () => {
    // El tope del Art. 68 es semanal. Repartir 12 h en dos días de la misma
    // semana debe dar 9 al doble y 3 al triple, no 12 al doble.
    const { recibo: c } = recibo({
      asistencia: [
        { fecha: '2026-03-03', tipo: 'asistencia', horas_extra: 6 },
        { fecha: '2026-03-04', tipo: 'asistencia', horas_extra: 6 },
      ],
    });
    assert.strictEqual(c.horas_extra_dobles, 9);
    assert.strictEqual(c.horas_extra_triples, 3);
    assert.strictEqual(c.monto_horas_extra,
      parseFloat((9 * HORA_ORDINARIA * 2 + 3 * HORA_ORDINARIA * 3).toFixed(2)));
  });

  test('el tiempo extra dentro del límite legal está exento de ISR', () => {
    // Art. 93 fr. I LISR. Gravarlo completo era una sobre-retención.
    const { recibo: c } = recibo({
      asistencia: [{ fecha: '2026-03-03', tipo: 'asistencia', horas_extra: 6 }],
    });
    assert.ok(c.percepciones_exentas > 0, 'debe haber percepción exenta');
    assert.ok(c.percepciones_gravadas < c.total_percepciones,
      'la base gravable no puede ser el bruto completo');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Primas por trabajar en descanso', () => {

  test('el domingo trabajado paga la prima dominical del 25%', () => {
    // Art. 71 LFT. 2026-03-01 y 2026-03-08 son domingos.
    const { recibo: c } = recibo({ asistencia: E.asistencias(['2026-03-08']) });
    assert.strictEqual(c.prima_dominical, parseFloat((SALARIO_DIARIO * 0.25).toFixed(2)));
  });

  test('el día de descanso trabajado paga salario doble además del día', () => {
    // Art. 73 LFT — es distinto de la prima dominical del Art. 71 y no lo
    // sustituye: un domingo trabajado genera los dos conceptos.
    const { recibo: c } = recibo({ asistencia: E.asistencias(['2026-03-08']) });
    assert.ok(c.pago_descanso > 0, 'falta el pago del Art. 73');
    assert.strictEqual(c.dias_descanso_trab, 1);
    assert.ok(c.prima_dominical > 0, 'el Art. 73 no absorbe la prima del Art. 71');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Coherencia del recibo', () => {

  test('el neto siempre es percepciones menos deducciones', () => {
    const casos = [
      {},
      { asistencia: E.asistencias(['2026-03-04'], 'falta') },
      { asistencia: [{ fecha: '2026-03-03', tipo: 'asistencia', horas_extra: 11 }] },
      { asistencia: E.asistencias(['2026-03-08']) },
    ];
    for (const opciones of casos) {
      const c = recibo(opciones).recibo;
      assert.strictEqual(
        c.neto_pagar,
        parseFloat((c.total_percepciones - c.total_deducciones).toFixed(2)),
        'descuadre con ' + JSON.stringify(opciones));
    }
  });

  test('la base gravable nunca es negativa ni excede lo devengado', () => {
    const c = recibo({ asistencia: E.asistencias(['2026-03-08']) }).recibo;
    assert.ok(c.percepciones_gravadas >= 0);
    assert.ok(c.percepciones_gravadas <= c.total_percepciones);
  });

  test('el costo patronal es informativo y no toca el neto del trabajador', () => {
    const c = recibo().recibo;
    assert.ok(c.imss_patronal > 0);
    assert.ok(c.isn > 0);
    assert.strictEqual(c.neto_pagar,
      parseFloat((c.total_percepciones - c.total_deducciones).toFixed(2)),
      'las cuotas patronales no deben restarse al trabajador');
  });

  test('regenerar el período deja el ajuste anual en cero', () => {
    // El módulo del Art. 97 debe volver a aplicarse sobre el recibo nuevo.
    assert.strictEqual(recibo().recibo.ajuste_anual_isr, 0);
  });

  test('el recibo nace en borrador', () => {
    assert.strictEqual(recibo().recibo.estado, 'borrador');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Descuentos y préstamos (Art. 110 LFT)', () => {

  const credito = extra => ({
    id: 'desc-1', tipo: 'infonavit', modalidad: 'cuota_fija', valor: 500,
    saldo_restante: 20000, prioridad: 2, descripcion: 'Crédito INFONAVIT',
    numero_credito: '1234567890', ...extra,
  });

  test('el crédito INFONAVIT se descuenta y reporta el saldo que queda', () => {
    const r = recibo({ descuentos: [credito()] });
    assert.strictEqual(r.recibo.infonavit_descuento, 500);
    assert.strictEqual(r.aplicaciones.length, 1, 'debe registrarse para abonar al crédito');
    assert.strictEqual(r.aplicaciones[0].monto_aplicado, 500);
    assert.strictEqual(r.aplicaciones[0].saldo_despues, 19500);
  });

  test('el préstamo de empresa se recorta al 30% del excedente sobre el mínimo', () => {
    // Art. 110 fr. I LFT. Con salario de $7,500 la quincena y un mínimo de
    // $315.04 × 15 = $4,725.60, el tope es (7500 − 4725.60) × 30% = $832.32.
    const r = recibo({ descuentos: [credito({ id: 'desc-2', tipo: 'prestamo_empresa', valor: 5000, prioridad: 9 })] });
    const tope = parseFloat(((SALARIO_DIARIO * 15 - 315.04 * 15) * 0.30).toFixed(2));
    assert.strictEqual(r.recibo.prestamo_empresa, tope);
    assert.ok(r.recibo.prestamo_empresa < 5000, 'no puede descontarse la cuota completa');
  });

  test('sin la migración 17 sigue funcionando el mecanismo plano anterior', () => {
    // Respaldo para configuraciones que nunca se migraron: si se perdiera,
    // esos trabajadores dejarían de tener descuento sin que nadie lo note.
    const r = recibo({}, { infonavit_activo: true, infonavit_tipo: 'cuota_fija', infonavit_valor: 300 });
    assert.strictEqual(r.recibo.infonavit_descuento, 300);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('Previsión social', () => {

  test('los vales de despensa están exentos hasta el 40% de la UMA diaria', () => {
    // Art. 93 LISR. Con UMA de $117.31 y 15 días: 117.31 × 0.40 × 15 = $703.86.
    const r = recibo({}, { vales_despensa: 1000 });
    assert.strictEqual(r.recibo.prestaciones_exento, 703.86);
    assert.strictEqual(r.recibo.prestaciones_gravado, parseFloat((1000 - 703.86).toFixed(2)));
    // join y no deepStrictEqual: el arreglo viene del contexto `vm` y su
    // prototipo es de otro realm (ver la nota del caso 1.4).
    assert.strictEqual(r.recibo.prestaciones_detalle.map(d => d.tipo).join(','), 'vales_despensa');
  });

  test('la parte exenta sale de la base gravable, no sólo del recibo', () => {
    // Vivía después del cálculo del ISR: se guardaba el desglose pero se
    // retenía sobre el bruto completo.
    const sinVales = recibo().recibo;
    const conVales = recibo({}, { vales_despensa: 1000 }).recibo;
    const subeBruto   = conVales.total_percepciones - sinVales.total_percepciones;
    const subeGravado = conVales.percepciones_gravadas - sinVales.percepciones_gravadas;
    assert.strictEqual(subeBruto, 1000);
    assert.ok(subeGravado < subeBruto, 'la base gravable no puede subir los $1,000 completos');
  });
});
