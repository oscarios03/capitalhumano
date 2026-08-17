/**
 * Capital Humano MX — Generadores de PDF
 * Funciones puras: reciben datos como parámetros (sin leer el DOM)
 * Requiere: jsPDF, jsPDF-AutoTable, calculo.js
 */

// ─── RECIBO DE NÓMINA ─────────────────────────────────────────────────────────
//
// El formato es el del CFDI de nómina que el trabajador ya reconoce de otros
// empleos: banda azul marino, folio en rojo, tabla única de percepciones y
// deducciones con las claves del SAT, y caja de totales abajo a la derecha.
//
// Lo que NO se reproduce del CFDI es todo lo que sólo existe una vez timbrado
// —folio fiscal (UUID), sellos digitales, cadena original y QR de verificación—.
// El timbrado lo hace el PAC de la empresa (Art. 99 fr. III LISR); imprimir esos
// campos con datos inventados convertiría el recibo en un comprobante fiscal
// falso, así que se imprimen como pendientes y el pie lo dice con todas sus
// letras. El documento vale como comprobante interno de pago (Arts. 101 y 132
// fr. VII LFT), que es lo que es.
const _RN_NAVY  = [23, 54, 93];
const _RN_AZUL  = [12, 71, 138];
const _RN_ROJO  = [178, 24, 24];
const _RN_LINEA = [125, 130, 140];
const _RN_TENUE = [140, 142, 150];

// Claves de los catálogos c_TipoPercepcion y c_TipoDeduccion del SAT (Anexo 20,
// complemento de nómina 1.2). Se imprimen como referencia para el contador: son
// las mismas con las que después se timbra el concepto.
const _RN_CLAVE_PRESTACION = {
  premio_puntualidad: '010',
  premio_asistencia:  '049',
  ayuda_transporte:   '036',
  fondo_ahorro:       '005',
  vales_despensa:     '029',
};

/** Importe sin símbolo de moneda: en el cuerpo del recibo el "$" va aparte. */
const _rnImp = (v) => new Intl.NumberFormat('es-MX',
  { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parseFloat(v) || 0);

// Claves de c_TipoPercepcion para los conceptos de una baja. Se resuelven por
// el fundamento del concepto, que es lo estable: los nombres cambian de
// redacción (calculo.js los usa también en pantalla), los artículos no.
const _RN_CLAVE_BAJA = {
  'Art. 50 fracc. I LFT':  '025',   // Indemnización constitucional
  'Art. 50 fracc. II LFT': '025',   // 20 días por año
  'Art. 162 LFT':          '022',   // Prima de antigüedad
  'Art. 76 LFT':           '001',   // Vacaciones — se pagan como salario
  'Art. 80 LFT':           '021',   // Prima vacacional
  'Art. 87 LFT':           '002',   // Gratificación anual (aguinaldo)
  'Arts. 82 y 88 LFT':     '001',   // Salarios pendientes de pago
};

/** Baja el tamaño de fuente hasta que el texto quepa en `maxW` milímetros. */
function _rnAjustarFuente(doc, texto, maxW, fsIni, fsMin) {
  let fs = fsIni;
  doc.setFontSize(fs);
  while (fs > fsMin && doc.getTextWidth(texto) > maxW) { fs -= 0.5; doc.setFontSize(fs); }
  return fs;
}

/**
 * Encabezado común de los recibos: banda azul marino con el título, razón
 * social y datos fiscales del emisor a la izquierda, e identificadores del
 * comprobante a la derecha. Devuelve la Y en la que cierra el bloque.
 *
 * `opts.timbrado:false` quita los renglones de folio fiscal y CSD. Los lleva el
 * recibo que algún día se timbra —los de pago—; un resguardo de herramienta o
 * la lista de la raya no generan CFDI y anunciarles un timbre que nunca va a
 * llegar sólo confunde a quien los lee.
 */
function _rnEncabezado(doc, ml, mr, titulo, empresa, folio, fEmision, opts = {}) {
  const pw = doc.internal.pageSize.getWidth();

  doc.setFillColor(..._RN_NAVY);
  doc.rect(ml, 10, pw - ml - mr, 9, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(13); doc.setTextColor(255,255,255);
  doc.text(titulo, pw/2, 16.3, { align:'center' });

  const nombreEmp = (empresa.nombre || '').toUpperCase();
  doc.setFont('Roboto','bold'); doc.setTextColor(20,20,20);
  _rnAjustarFuente(doc, nombreEmp, 105, 14, 8.5);
  doc.text(nombreEmp, ml, 27);

  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(55,55,60);
  let yIzq = 33;
  if (empresa.rfc) { doc.text(`RFC: ${empresa.rfc}`, ml, yIzq); yIzq += 4.2; }
  if (empresa.domicilio) {
    const dl = doc.splitTextToSize(String(empresa.domicilio), 100);
    doc.text(dl, ml, yIzq); yIzq += dl.length * 4.2;
  }
  if (empresa.registro_patronal) {
    doc.text(`Registro patronal IMSS: ${empresa.registro_patronal}`, ml, yIzq); yIzq += 4.2;
  }

  // Columna derecha — los identificadores del comprobante. Los dos que sólo
  // nacen con el timbre se rotulan como pendientes: ver la nota de arriba.
  const xDer = pw - mr;
  let yDer = 26;
  const etq = (txt) => {
    doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
    doc.text(txt, xDer, yDer, { align:'right' }); yDer += 3.7;
  };
  const val = (txt, size, color) => {
    doc.setFont('Roboto','normal'); doc.setFontSize(size || 8);
    doc.setTextColor(...(color || [30,30,30]));
    doc.text(txt, xDer, yDer, { align:'right' }); yDer += 4.8;
  };
  etq(opts.rotuloFolio || 'RECIBO:');
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(..._RN_ROJO);
  doc.text(folio, xDer, yDer, { align:'right' }); yDer += 5.2;
  if (opts.timbrado !== false) {
    etq('Folio fiscal (UUID)');
    val('PENDIENTE DE TIMBRADO', 7.5, _RN_TENUE);
    etq('No. de serie del CSD');
    val('PENDIENTE DE TIMBRADO', 7.5, _RN_TENUE);
  }
  (opts.extra || []).forEach(f => { etq(f[0]); val(f[1], 8); });
  etq('Fecha y hora de emisión:');
  val(fEmision, 8);

  return Math.max(yIzq, yDer - 1.5, 58);
}

/** Franja de dos rótulos entre reglas (lugar de expedición, período…). */
function _rnFranja(doc, ml, mr, y, izq, der) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.3);
  doc.line(ml, y, pw - mr, y);
  doc.setFont('Roboto','bold'); doc.setFontSize(7.2); doc.setTextColor(60,60,65);
  doc.text(izq, ml, y + 4.6);
  doc.text(der, pw - mr, y + 4.6, { align:'right' });
  doc.line(ml, y + 7, pw - mr, y + 7);
  return y + 7;
}

/**
 * Bloque de datos a dos columnas, rótulo tenue y valor en negritas. Cada
 * columna es [[rótulo, valor], …]. Devuelve la Y en que termina el bloque.
 */
function _rnBloqueDatos(doc, ml, mr, y, colIzq, colDer) {
  const pw = doc.internal.pageSize.getWidth();
  const celda = (x, wLab, yF, lab, valor, maxW) => {
    doc.setFont('Roboto','normal'); doc.setFontSize(7); doc.setTextColor(95,95,100);
    doc.text(lab, x, yF);
    const txt = (valor == null || valor === '') ? '—' : String(valor);
    doc.setFont('Roboto','bold'); doc.setTextColor(20,20,20);
    _rnAjustarFuente(doc, txt, maxW, 8.2, 5.5);
    doc.text(txt, x + wLab, yF);
  };
  colIzq.forEach((f, i) => celda(ml + 1,   27, y + i * 4.7, f[0], f[1], 68));
  colDer.forEach((f, i) => celda(pw/2 + 6, 34, y + i * 4.7, f[0], f[1], 55));
  return y + Math.max(colIzq.length, colDer.length) * 4.7;
}

/**
 * Caja de totales de abajo a la derecha. `filas` son [rótulo, importe] y
 * `resaltar` es el rótulo del renglón que lleva fondo (el importe que se
 * declara recibido). Devuelve la Y en que termina.
 *
 * Un tercer elemento 'texto' en la fila la saca del formato de moneda, para
 * los renglones que no son dinero (un conteo, por ejemplo). Es explícito y no
 * deducido del tipo: los NUMERIC de Supabase llegan como cadena, así que
 * adivinarlo por typeof dejaría sin "$" a importes de verdad.
 */
function _rnCajaTotales(doc, mr, y, filas, resaltar) {
  const pw = doc.internal.pageSize.getWidth();
  const wTot = 80, xTot = pw - mr - wTot, hFila = 6;
  filas.forEach((f, i) => {
    const yF = y + i * hFila;
    if (f[0] === resaltar) { doc.setFillColor(240,242,247); doc.rect(xTot, yF, wTot, hFila, 'F'); }
    doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.25);
    doc.rect(xTot, yF, wTot, hFila);
    doc.line(xTot + 44, yF, xTot + 44, yF + hFila);
    doc.setFont('Roboto','bold'); doc.setTextColor(30,30,30);
    // El rótulo se encoge si no cabe: hay cajas con rótulos más largos que
    // "NETO RECIBIDO" y se montaban sobre la línea del importe.
    _rnAjustarFuente(doc, f[0], 40, 8, 5.5);
    doc.text(f[0], xTot + 2.5, yF + 4);
    doc.setFontSize(8);
    if (f[2] === 'texto') {
      doc.text(String(f[1]), xTot + wTot - 2.5, yF + 4, { align:'right' });
    } else {
      doc.text('$', xTot + 47, yF + 4);
      doc.text(_rnImp(f[1]), xTot + wTot - 2.5, yF + 4, { align:'right' });
    }
  });
  return y + filas.length * hFila;
}

/**
 * Genera y descarga el PDF del recibo de nómina.
 * @param {string} reciboId  UUID del registro en recibos_nomina
 */
async function generateReciboNomina(reciboId) {
  const blob = await generarReciboNominaBlob(reciboId);
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a   = document.createElement('a');
  a.href = url;
  a.download = `recibo-nomina-${reciboId.slice(-6)}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Genera el PDF como Blob (para descarga individual o empaquetado en ZIP).
 */
async function generarReciboNominaBlob(reciboId) {
  const { recibo, empresa } = await window._getNominaData(reciboId);
  if (!recibo) return null;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml  = 12, mr = 12;
  const pw  = doc.internal.pageSize.getWidth();
  const ph  = doc.internal.pageSize.getHeight();
  const tw  = pw - ml - mr;
  const t   = recibo.trabajadores   || {};
  const p   = recibo.periodos_nomina || {};

  const folio = recibo.folio || `NOM-${reciboId.slice(-6)}`;

  // El salario diario sale del propio recibo: recalcularlo con el salario
  // vigente hacía que "N días × salario" dejara de multiplicar al salario_base
  // guardado tras un aumento.
  const daily = salarioDiarioDelRecibo(recibo, calcSalarioDiario(t.salario_mensual||0, t.periodo_salario||'mensual'));

  // Fecha y hora de emisión: la de generación del recibo, no la de hoy.
  const _p2  = (n) => String(n).padStart(2, '0');
  const _emi = recibo.created_at ? new Date(recibo.created_at) : new Date();
  const fEmision = isNaN(_emi.getTime()) ? '—'
    : `${_p2(_emi.getDate())}/${_p2(_emi.getMonth()+1)}/${_emi.getFullYear()} ${_p2(_emi.getHours())}:${_p2(_emi.getMinutes())}`;

  // El RFC de 12 posiciones es de persona moral y el de 13 de persona física
  // (Art. 27 CFF): la tabla `empresas` no guarda el régimen fiscal.
  const rfcEmp  = (empresa.rfc || '').replace(/[\s-]/g, '');
  const regimen = rfcEmp.length === 12 ? 'PERSONA MORAL'
                : rfcEmp.length === 13 ? 'PERSONA FÍSICA'
                : 'NO ESPECIFICADO';

  // ── 1 a 4. ENCABEZADO, FRANJA Y DATOS DEL TRABAJADOR ─────────────────────
  const yReg = _rnEncabezado(doc, ml, mr, 'RECIBO DE NÓMINA', empresa, folio, fEmision);
  _rnFranja(doc, ml, mr, yReg,
    `LUGAR DE EXPEDICIÓN : ${(empresa.ciudad || '—').toUpperCase()}`,
    `PERÍODO : ${(p.nombre || '—').toUpperCase()}`);
  const yDat = yReg + 12;
  _rnBloqueDatos(doc, ml, mr, yDat, [
    ['TRABAJADOR :',    t.nombre],
    ['RFC :',           t.rfc],
    ['CURP :',          t.curp],
    ['DEPARTAMENTO :',  t.departamento],
    ['PUESTO :',        t.puesto],
  ], [
    ['NSS :',                t.nss],
    ['DÍAS TRABAJADOS :',    recibo.dias_laborados],
    ['SALARIO DIARIO :',     fmt(daily)],
    ['FEC. DE PAGO :',       formatDateShort(p.fecha_pago || recibo.fecha_pago)],
    ['FEC. INICIAL PAGO :',  formatDateShort(p.fecha_inicio)],
    ['FEC. FINAL DE PAGO :', formatDateShort(p.fecha_fin)],
  ]);

  // ── 5. TABLA ÚNICA DE CONCEPTOS ──────────────────────────────────────────
  // Percepciones y deducciones en la misma caja, cada importe en su columna,
  // con la clave del catálogo del SAT al frente. Las claves son informativas
  // —el recibo no está timbrado— pero son las mismas con las que se timbra.
  const filas = [];
  const _perc = (clave, concepto, detalle, monto) =>
    filas.push([clave, clave, detalle ? `${concepto}  ·  ${detalle}` : concepto, _rnImp(monto), '']);
  const _ded = (clave, concepto, detalle, monto) =>
    filas.push([clave, clave, detalle ? `${concepto}  ·  ${detalle}` : concepto, '', _rnImp(monto)]);

  _perc('001', 'SUELDOS, SALARIOS, RAYAS Y JORNALES',
    `${recibo.dias_laborados} días × ${fmt(daily)}`, recibo.salario_base);
  if (parseFloat(recibo.monto_horas_extra||0) > 0)
    _perc('019', 'HORAS EXTRA', `${recibo.horas_extra} hrs — Arts. 67 y 68 LFT`, recibo.monto_horas_extra);
  if (parseFloat(recibo.prima_dominical||0) > 0)
    _perc('020', 'PRIMA DOMINICAL', 'Art. 71 LFT', recibo.prima_dominical);
  if (parseFloat(recibo.prima_festivo||0) > 0)
    _perc('038', 'PRIMA POR DÍA FESTIVO TRABAJADO',
      recibo.dias_festivo_trab ? `${recibo.dias_festivo_trab} días × ${fmt(daily)} × 2 — Art. 75 LFT` : 'Art. 75 LFT',
      recibo.prima_festivo);
  // Art. 73 LFT — salario doble por laborar en el día de descanso semanal
  if (parseFloat(recibo.pago_descanso||0) > 0)
    _perc('038', 'DESCANSO SEMANAL TRABAJADO',
      recibo.dias_descanso_trab ? `${recibo.dias_descanso_trab} días × ${fmt(daily)} × 2 — Art. 73 LFT` : 'Art. 73 LFT',
      recibo.pago_descanso);
  // Prima vacacional y aguinaldo entraban al subtotal pero no tenían renglón:
  // la tabla no sumaba lo que declaraba abajo.
  if (parseFloat(recibo.prima_vacacional||0) > 0)
    _perc('021', 'PRIMA VACACIONAL', 'Art. 80 LFT', recibo.prima_vacacional);
  if (parseFloat(recibo.aguinaldo_prop||0) > 0)
    _perc('002', 'GRATIFICACIÓN ANUAL (AGUINALDO)', 'Art. 87 LFT', recibo.aguinaldo_prop);
  if (parseFloat(recibo.vales_despensa||0) > 0)
    _perc('029', 'VALES DE DESPENSA', 'Previsión social — Art. 93 fr. VIII LISR', recibo.vales_despensa);
  if (parseFloat(recibo.bonos||0) > 0)
    _perc('038', 'BONO / COMISIÓN', 'Período', recibo.bonos);
  // Previsión social: un renglón por prestación (premio de puntualidad, ayuda
  // de transporte…). Se excluyen vales y fondo de ahorro, que ya tienen su
  // propio renglón —el fondo como deducción— y se duplicarían.
  let psSuma = 0;
  (Array.isArray(recibo.prestaciones_detalle) ? recibo.prestaciones_detalle : [])
    .filter(ps => !['vales_despensa','fondo_ahorro'].includes(ps.tipo))
    .forEach(ps => {
      const monto = parseFloat(ps.montoAplicado ?? ps.montoPeriodo ?? 0);
      if (monto > 0) {
        psSuma += monto;
        _perc(_RN_CLAVE_PRESTACION[ps.tipo] || '038',
          String(_labelPrestacion(ps.tipo)).toUpperCase(),
          'Previsión social — Art. 93 fr. VIII LISR', monto);
      }
    });
  // Respaldo si el recibo se generó sin el detalle (migración 18 sin aplicar):
  // se imprime el total para que la tabla siga cuadrando.
  const psTotal = parseFloat(recibo.otras_prestaciones||0);
  if (psTotal > 0 && psSuma <= 0)
    _perc('038', 'PREVISIÓN SOCIAL', 'Art. 93 fr. VIII LISR', psTotal);
  if (parseFloat(recibo.otros_ingresos||0) > 0) {
    const esIncap = parseFloat(recibo.dias_incapacidad||0) > 0;
    _perc(esIncap ? '014' : '038',
      esIncap ? 'SUBSIDIO POR INCAPACIDAD A CARGO DEL PATRÓN' : 'OTROS INGRESOS POR SALARIOS',
      esIncap ? 'Primeros 3 días — Art. 42 fr. II LFT / 96 LSS' : '',
      recibo.otros_ingresos);
  }

  if (parseFloat(recibo.monto_faltas||0) > 0)
    _ded('020', 'AUSENCIA (FALTAS INJUSTIFICADAS)',
      `${recibo.dias_falta} días × ${fmt(daily)}`, recibo.monto_faltas);
  if (parseFloat(recibo.monto_falta_justif||0) > 0)
    _ded('020', 'AUSENCIA (FALTAS JUSTIFICADAS)',
      `${recibo.dias_falta_justif} días × ${fmt(daily)}`, recibo.monto_falta_justif);
  if (parseFloat(recibo.monto_permiso_sin||0) > 0)
    _ded('020', 'AUSENCIA (PERMISO SIN GOCE DE SUELDO)',
      `${recibo.dias_permiso_sin} días`, recibo.monto_permiso_sin);
  // Suspensión disciplinaria (art. 423 fr. X LFT) en renglón propio: no se
  // devengó salario porque no se prestó el servicio (arts. 82-84), NO es un
  // descuento —que estaría sujeto a los topes del art. 110 fr. I—. El renglón
  // es la prueba de que la sanción se ejecutó tal como se notificó.
  if (parseFloat(recibo.monto_suspension||0) > 0)
    _ded('020', 'SUSPENSIÓN DISCIPLINARIA',
      `${recibo.dias_suspension} días × ${fmt(daily)} — Art. 423 fr. X LFT`, recibo.monto_suspension);
  if (parseFloat(recibo.cuota_imss||0) > 0)
    _ded('001', 'SEGURIDAD SOCIAL (CUOTA OBRERA IMSS)', _detalleIMSSObrero(recibo), recibo.cuota_imss);
  if (parseFloat(recibo.isr_retenido||0) > 0)
    _ded('002', 'ISR RETENIDO', 'Art. 96 LISR 2026', recibo.isr_retenido);
  // Ajuste anual del Art. 97 LISR: entra a total_deducciones desde
  // ajuste_anual.js, así que sin este renglón el recibo de diciembre no cuadra.
  // Puede ser a cargo (positivo) o a favor del trabajador (negativo).
  const ajuste = parseFloat(recibo.ajuste_anual_isr||0);
  if (ajuste !== 0)
    filas.push(['002', '002',
      `AJUSTE ANUAL DE ISR (${ajuste > 0 ? 'A CARGO' : 'A FAVOR DEL TRABAJADOR'})  ·  Art. 97 LISR`,
      '', `${ajuste < 0 ? '-' : ''}${_rnImp(Math.abs(ajuste))}`]);
  if (parseFloat(recibo.fondo_ahorro_obrero||0) > 0)
    _ded('004', 'FONDO DE AHORRO (APORTACIÓN DEL TRABAJADOR)', 'Art. 110 fr. IV LFT', recibo.fondo_ahorro_obrero);
  if (parseFloat(recibo.prestamo_empresa||0) > 0)
    _ded('017', 'ADEUDOS ADQUIRIDOS CON EL PATRÓN', 'Art. 110 fr. I LFT', recibo.prestamo_empresa);
  if (parseFloat(recibo.infonavit_descuento||0) > 0)
    _ded('010', 'PAGO POR CRÉDITO DE VIVIENDA (INFONAVIT)', 'Art. 97 Ley INFONAVIT', recibo.infonavit_descuento);
  if (parseFloat(recibo.pension_alimenticia||0) > 0)
    _ded('007', 'PENSIÓN ALIMENTICIA', 'Art. 110 fr. V LFT', recibo.pension_alimenticia);
  (Array.isArray(recibo.descuentos_detalle) ? recibo.descuentos_detalle : []).forEach(d => {
    if (parseFloat(d.monto||0) > 0)
      _ded(/infonacot/i.test(String(d.tipo||'')) ? '011' : '004',
        String(d.descripcion || d.tipo || 'DESCUENTO').toUpperCase(),
        d.numero_credito ? `Núm. ${d.numero_credito}` : 'Art. 110 LFT', d.monto);
  });
  if (parseFloat(recibo.otras_deducciones||0) > 0)
    _ded('004', 'OTRAS DEDUCCIONES', recibo.notas || '', recibo.otras_deducciones);

  const yCaja = 187;                       // fondo fijo de la caja de conceptos
  const wTipo = 15, wClave = 15, wImp = 29;
  const wDesc = tw - wTipo - wClave - wImp * 2;
  doc.autoTable({
    startY: yDat + 6 * 4.7 + 3,
    // `bottom` corta la tabla justo en el fondo de la caja: así los renglones
    // que no caben se van a otra hoja en vez de invadir la banda de totales.
    margin: { left:ml, right:mr, top:22, bottom: ph - yCaja },
    head: [['TIPO','CLAVE','DESCRIPCIÓN','PERCEPCIONES','DEDUCCIONES']],
    body: filas,
    // El renglón va apretado a propósito: con más aire, un recibo con varias
    // prestaciones y varios descuentos —que los hay— se partía en dos hojas y
    // la segunda salía casi vacía.
    styles: { font:'Roboto', fontSize:7.1, cellPadding:1.5, textColor:[30,30,30],
              lineColor:_RN_LINEA, lineWidth:0.2, valign:'middle' },
    headStyles: { font:'Roboto', fillColor:[255,255,255], textColor:[20,20,20],
                  fontStyle:'bold', fontSize:7, halign:'center',
                  lineColor:_RN_LINEA, lineWidth:0.2 },
    columnStyles: {
      0:{ cellWidth:wTipo,  halign:'center', textColor:[90,90,95] },
      1:{ cellWidth:wClave, halign:'center', textColor:[90,90,95] },
      2:{ cellWidth:wDesc },
      3:{ cellWidth:wImp, halign:'right', fontStyle:'bold' },
      4:{ cellWidth:wImp, halign:'right', fontStyle:'bold' },
    },
    didDrawPage: (data) => {
      // Si los conceptos se van a una segunda hoja, ésta abre identificada: una
      // hoja suelta con puros importes y sin folio ni nombre no prueba nada.
      if (data.pageNumber > 1) {
        doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(..._RN_AZUL);
        doc.text(`RECIBO ${folio} — CONTINUACIÓN`, ml, 15);
        const ref = `${t.nombre || ''}  ·  ${p.nombre || ''}`;
        doc.setFont('Roboto','normal'); doc.setTextColor(60,60,65);
        _rnAjustarFuente(doc, ref, 120, 7.5, 5.5);
        doc.text(ref, pw - mr, 15, { align:'right' });
        doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.3);
        doc.line(ml, 17.5, pw - mr, 17.5);
      }
      // La caja llega siempre al mismo alto —en todas las hojas, no sólo en la
      // última—: si sobran renglones se prolongan las líneas de las columnas
      // hasta el fondo, como en el formato CFDI impreso. Sin esto, la hoja que
      // no lleva totales cerraba con la tabla al aire.
      const yFin = data.cursor.y;
      if (yFin < yCaja) {
        doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.2);
        [ml, ml+wTipo, ml+wTipo+wClave, ml+wTipo+wClave+wDesc, pw-mr-wImp, pw-mr]
          .forEach(x => doc.line(x, yFin, x, yCaja));
        doc.line(ml, yCaja, pw - mr, yCaja);
      }
    },
    theme:'grid',
  });

  // ── 6. IMPORTE CON LETRA ─────────────────────────────────────────────────
  const yBanda = 194;
  const letras = `( ${montoEnLetras(recibo.neto_pagar)} )`;
  doc.setFont('Roboto','bold'); doc.setTextColor(35,35,35);
  _rnAjustarFuente(doc, letras, 104, 8, 5.8);
  doc.text(letras, pw - mr - 82, yBanda - 2.5, { align:'right' });

  // ── 7. CAJA DE TOTALES ───────────────────────────────────────────────────
  // El ISR va en su propio renglón, como en el CFDI: "DEDUCCIONES" son las
  // demás. El ajuste anual es ISR, así que suma con la retención y no con
  // ellas; de otro modo los cuatro renglones no darían el neto.
  const retISR   = parseFloat(recibo.isr_retenido||0) + ajuste;
  const otrasDed = parseFloat(recibo.total_deducciones||0) - retISR;
  _rnCajaTotales(doc, mr, yBanda, [
    ['PERCEPCIONES :',  recibo.total_percepciones],
    ['DEDUCCIONES :',   otrasDed],
    ['- RET ISR :',     retISR],
    ['NETO RECIBIDO :', recibo.neto_pagar],
  ], 'NETO RECIBIDO :');

  // ── 8. QR Y DATOS DE PAGO ────────────────────────────────────────────────
  // El QR de un CFDI apunta al servicio de verificación del SAT y necesita el
  // UUID; sin timbre no hay nada que verificar, así que el recuadro queda
  // reservado en vez de imprimir un código que no lleva a ninguna parte.
  doc.setDrawColor(170,173,182); doc.setLineWidth(0.3); doc.setLineDash([1.2,1.2]);
  doc.rect(ml, yBanda, 26, 26);
  doc.setLineDash([]);
  doc.setFont('Roboto','normal'); doc.setFontSize(5.8); doc.setTextColor(125,128,138);
  doc.text(['CÓDIGO QR DE', 'VERIFICACIÓN SAT', '(al timbrar el CFDI)'], ml + 13, yBanda + 11.5, { align:'center' });

  const xPago = ml + 31;
  const pagos = [
    ['MÉTODO DE PAGO :',    String(recibo.forma_pago || 'Depósito').toUpperCase()],
    ['CTA. BANCARIA :',     recibo.cuenta_bancaria || 'NO IDENTIFICADA'],
    ['RÉGIMEN :',           regimen],
    ['ESTADO DEL RECIBO :', String(recibo.estado || 'borrador').toUpperCase()],
  ];
  pagos.forEach((f, i) => {
    const yF = yBanda + 4.5 + i * 5;
    doc.setFont('Roboto','normal'); doc.setFontSize(7); doc.setTextColor(95,95,100);
    doc.text(f[0], xPago, yF);
    doc.setFont('Roboto','bold'); doc.setTextColor(25,25,25);
    _rnAjustarFuente(doc, f[1], 48, 7.6, 5.5);
    doc.text(f[1], xPago + 30, yF);
  });

  // ── 9. ACUMULADO DEL EJERCICIO ───────────────────────────────────────────
  // Las columnas acum_* sólo traen dato cuando _getNominaData suma los recibos
  // anteriores del trabajador. Si vienen en cero se rotula lo que realmente es
  // —el importe de este período— en vez de llamarle acumulado del año.
  const hayAcum  = parseFloat(recibo.acum_percepciones || 0) > 0;
  const anioAcum = recibo.acum_anio || (p.fecha_fin ? String(p.fecha_fin).slice(0,4) : new Date().getFullYear());
  const acumTxt  = hayAcum
    ? `ACUMULADO DEL EJERCICIO ${anioAcum} :  percibido ${fmt(recibo.acum_percepciones)}  ·  ISR retenido ${fmt(recibo.acum_isr||0)}  ·  IMSS obrero ${fmt(recibo.acum_imss||0)}`
    : `IMPORTES DE ESTE PERÍODO (${formatDateShort(p.fecha_inicio)} – ${formatDateShort(p.fecha_fin)}) :  percibido ${fmt(recibo.total_percepciones)}  ·  ISR retenido ${fmt(recibo.isr_retenido||0)}  ·  IMSS obrero ${fmt(recibo.cuota_imss||0)}`;
  doc.setFont('Roboto','normal'); doc.setTextColor(85,85,90);
  _rnAjustarFuente(doc, acumTxt, tw, 7, 5.5);
  doc.text(acumTxt, ml, yBanda + 31);

  // ── 10. DECLARACIÓN DEL TRABAJADOR ───────────────────────────────────────
  let yDecl = yBanda + 37;
  doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
  doc.text('DECLARACIÓN DEL TRABAJADOR', ml, yDecl); yDecl += 3.6;
  doc.setFont('Roboto','normal'); doc.setFontSize(6.8); doc.setTextColor(75,75,80);
  const decl = `El trabajador declara haber recibido la cantidad señalada como neto recibido, en conformidad con los conceptos detallados en el presente recibo, conforme a los Artículos 82, 88 y 132 fracción VII de la Ley Federal del Trabajo. Este documento es el comprobante interno del pago (Arts. 101 y 132 fr. VII LFT): no es un CFDI de nómina ni su representación impresa, y el timbrado ante el SAT (Art. 99 fr. III LISR) lo realiza el proveedor autorizado de certificación de la empresa.`;
  doc.text(doc.splitTextToSize(decl, tw), ml, yDecl);

  // ── 11. FIRMAS ───────────────────────────────────────────────────────────
  const yFir = 251;
  const colW = tw / 2 - 14;
  const xf1  = ml + 6, xf2 = pw - mr - 6 - colW;
  doc.setDrawColor(120,120,125); doc.setLineWidth(0.3);
  doc.line(xf1, yFir, xf1 + colW, yFir);
  doc.line(xf2, yFir, xf2 + colW, yFir);
  doc.setFont('Roboto','bold'); doc.setFontSize(7.2); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE', xf1 + colW/2, yFir + 4, { align:'center' });
  doc.text('EL TRABAJADOR',             xf2 + colW/2, yFir + 4, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setTextColor(85,85,90);
  _rnAjustarFuente(doc, empresa.nombre || '', colW, 7, 5.5);
  doc.text(empresa.nombre || '', xf1 + colW/2, yFir + 8, { align:'center' });
  if (empresa.representante) {
    _rnAjustarFuente(doc, empresa.representante, colW, 7, 5.5);
    doc.text(empresa.representante, xf1 + colW/2, yFir + 11.6, { align:'center' });
  }
  _rnAjustarFuente(doc, t.nombre || '', colW, 7, 5.5);
  doc.text(t.nombre || '', xf2 + colW/2, yFir + 8, { align:'center' });

  _rnPieRecibo(doc, ml, mr, folio, empresa.nombre, { yNotaContinua: 195 });

  return doc.output('blob');
}

/**
 * Pie del recibo, en todas las páginas: la franja de leyendas del formato CFDI
 * más el folio y la numeración. La del centro dice lo que el documento es hoy
 * —comprobante interno— y no "representación impresa de un CFDI", que es lo
 * que diría un recibo ya timbrado.
 *
 * `opts.yNotaContinua` sólo aplica al recibo de nómina, cuya caja de conceptos
 * termina a un alto fijo y deja el hueco de la banda de totales vacío en las
 * hojas que no la llevan. En un documento que fluye no hay hueco que rotular
 * y la nota caería encima del texto, así que se omite.
 */
function _rnPieRecibo(doc, ml, mr, folio, razonSocial, opts = {}) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  const yNotaContinua = opts.yNotaContinua;
  const leyenda = opts.leyenda || 'Comprobante interno de pago de nómina — pendiente de timbrado CFDI';
  // Las de los extremos también se ajustan: "efectos fiscales al timbrar" no
  // dice nada en un documento que nunca se timbra, como la lista de la raya o
  // un resguardo de herramienta.
  const leyendaIzq = opts.leyendaIzq || 'Pago en una sola exhibición';
  const leyendaDer = opts.leyendaDer || 'Efectos fiscales al timbrar';
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    // Las hojas anteriores a la de las firmas se rubrican, para que no puedan
    // sustituirse sin que se note (Arts. 804 y 805 LFT).
    if (i < total) {
      const mid = ml + (pw - ml - mr) / 2;
      if (yNotaContinua) {
        doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
        doc.text('LOS TOTALES Y LAS FIRMAS CONTINÚAN EN LA HOJA SIGUIENTE', pw/2, yNotaContinua, { align:'center' });
      }
      doc.setDrawColor(190,190,195); doc.setLineWidth(0.25);
      doc.line(ml, ph - 19, ml + 36, ph - 19);
      doc.line(mid + 6, ph - 19, mid + 42, ph - 19);
      doc.setFont('Roboto','normal'); doc.setFontSize(6); doc.setTextColor(150,150,155);
      doc.text('Rúbrica PATRÓN', ml, ph - 16.5);
      doc.text('Rúbrica TRABAJADOR', mid + 6, ph - 16.5);
    }
    doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.3);
    doc.line(ml, ph - 13, pw - mr, ph - 13);
    doc.setFont('Roboto','normal'); doc.setFontSize(6.8);
    doc.setTextColor(..._RN_AZUL);
    doc.text(leyendaIzq, ml, ph - 9.2);
    doc.text(leyendaDer, pw - mr, ph - 9.2, { align:'right' });
    doc.setTextColor(45,45,50);
    doc.text(leyenda, pw/2, ph - 9.2, { align:'center' });
    doc.setFontSize(6); doc.setTextColor(150,150,155);
    doc.text(`Folio ${folio}  |  Página ${i} de ${total}  |  ${razonSocial || ''}`, pw/2, ph - 4.8, { align:'center' });
  }
}

// ─── HELPERS PDF ──────────────────────────────────────────────────────────────

/**
 * Resuelve la ubicación a usar en documentos:
 * si el trabajador tiene sucursal asignada, usa el domicilio de ésta;
 * si no, usa los datos fiscales de la empresa (matriz).
 * El nombre y RFC siempre son de la empresa.
 */
function resolveUbicacion(empresa, sucursal) {
  if (!sucursal) return empresa;
  return {
    ...empresa,
    domicilio:     sucursal.domicilio     || empresa.domicilio,
    ciudad:        sucursal.ciudad        || empresa.ciudad,
    representante: sucursal.responsable_nombre || empresa.representante,
  };
}

function npDate(d) { return formatDateLong(d); }

function pdfLine(doc, y, ml, mr) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setDrawColor(200,200,200); doc.setLineWidth(0.3);
  doc.line(ml, y, pw - mr, y);
  return y + 3;
}

function pdfHeader(doc, title, subtitle, ml, mr) {
  const pw = doc.internal.pageSize.getWidth();
  doc.setFillColor(15,20,40);
  doc.rect(0, 0, pw, 32, 'F');
  doc.setTextColor(21,128,61); doc.setFont('Roboto','bold'); doc.setFontSize(13);
  doc.text(title, pw/2, 13, { align:'center' });
  doc.setFontSize(8); doc.setTextColor(180,185,200); doc.setFont('Roboto','normal');
  doc.text(subtitle, pw/2, 21, { align:'center' });
  return 40;
}

function pdfSignatures(doc, patronStr, trabajadorStr, y, ml, mr) {
  const pw = doc.internal.pageSize.getWidth();
  const mid = pw / 2;
  const sigY = y + 20;
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, sigY, mid - 12, sigY);
  doc.line(mid + 12, sigY, pw - mr, sigY);
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE', (ml + mid - 12)/2, sigY + 5, { align:'center' });
  doc.text('EL TRABAJADOR', (mid + 12 + pw - mr)/2, sigY + 5, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(100,100,100);
  const pLines = doc.splitTextToSize(patronStr, mid - ml - 20);
  doc.text(pLines, (ml + mid - 12)/2, sigY + 11, { align:'center' });
  const wLines = doc.splitTextToSize(trabajadorStr, pw - mr - mid - 20);
  doc.text(wLines, (mid + 12 + pw - mr)/2, sigY + 11, { align:'center' });
  return sigY + 30;
}

// ═══════════════════════════════════════════════════════════════════════════
//  CONTRATOS LABORALES — 5 tipos LFT 2026
//  Entrada: generateContrato(trabajadorId, tipoContrato)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Punto de entrada asíncrono: carga datos de Supabase y genera el PDF.
 *
 * Es la ÚNICA vía para emitir un contrato individual de trabajo. La versión
 * anterior (`generateContratoPDF`) se retiró: imprimía diez cláusulas contra
 * las veinte de ésta y omitía la designación de beneficiarios que el Art. 25
 * fracc. X LFT exige que el contrato contenga, de modo que el alta de
 * trabajador y el kit de defensa archivaban un contrato materialmente más
 * pobre que el que emitía el tab Contratos para el mismo trabajador.
 *
 * Propaga siempre los errores de validación (ciudad, jornada, jornada máxima)
 * en vez de mostrarlos con alert(): cada punto de entrada necesita decidir qué
 * hacer con ellos. El kit de defensa los anota en su lista de faltantes; el
 * alta de trabajador continúa con el movimiento IMSS y avisa al final; el tab
 * Contratos sí los muestra. Los cinco llamadores tienen su propio catch.
 *
 * @param {Object}  [opts]
 * @param {boolean} [opts.asBlob]  Devuelve el PDF como Blob en vez de
 *   descargarlo, para empaquetarlo en un ZIP.
 */
async function generateContrato(trabajadorId, tipoContrato, opts = {}) {
  try {
    const _sb = window.supabase;
    const { data: { user } } = await _sb.auth.getUser();
    const [{ data: trab }, { data: perfil }] = await Promise.all([
      _sb.from('trabajadores').select('*, sucursales(*)').eq('id', trabajadorId).single(),
      _sb.from('perfiles').select('empresa_id').eq('id', user.id).single(),
    ]);
    const { data: empresa } = await _sb.from('empresas').select('*').eq('id', perfil.empresa_id).single();
    const data = _buildContratoData(trab, empresa, trab.sucursales);
    data.empresaId = empresa.id;
    data.trabajadorId = trab.id;
    data.generadoPor = user.id;
    const generators = {
      indeterminado: generateContratoIndeterminado,
      indefinido:    generateContratoIndeterminado,
      determinado:   generateContratoDeterminado,
      obra:          generateContratoObra,
      temporada:     generateContratoTemporada,
      comision:      generateContratoComision,
    };
    return await (generators[tipoContrato] || generateContratoIndeterminado)(data, opts);
  } catch(err) {
    console.error('generateContrato:', err);
    throw err;
  }
}

function _buildContratoData(trab, empresa, sucursal) {
  return {
    razonSocial:         empresa.nombre        || '',
    rfcPatron:           empresa.rfc           || '',
    domicilioFiscal:     empresa.domicilio     || '',
    // La ciudad de celebración sigue al ESTABLECIMIENTO al que está adscrito el
    // trabajador (su sucursal), no a la matriz/fiscal de la empresa: el lugar de
    // prestación del servicio es uno de los puntos de conexión de competencia
    // del art. 700 fr. II LFT, y para un trabajador de sucursal ese lugar es la
    // sucursal, no donde esté domiciliada fiscalmente la empresa. Sin fallback
    // a una ciudad ajena a ninguna de las dos: falsearla es peor que fallar.
    ciudadFirma:         sucursal?.ciudad      || empresa.ciudad    || '',
    representanteLegal:  empresa.representante || '',
    cargoRepresentante:  'Representante Legal',
    domicilioSucursal:   sucursal?.domicilio   || empresa.domicilio || '',
    nombreSucursal:      sucursal?.nombre      || 'Matriz',
    ciudadSucursal:      sucursal?.ciudad      || empresa.ciudad    || '',
    nombre:              trab.nombre           || '',
    rfc:                 trab.rfc              || '',
    curp:                trab.curp             || '',
    nss:                 trab.nss              || '',
    edad:                trab.edad             || '',
    estadoCivil:         trab.estado_civil     || '',
    nacionalidad:        trab.nacionalidad     || 'Mexicana',
    domicilio:           trab.domicilio        || '',
    tipoIdentificacion:  trab.tipo_identificacion || 'INE/IFE',
    numIdentificacion:   trab.num_identificacion  || '',
    puesto:              trab.puesto           || '',
    departamento:        trab.departamento     || '',
    fechaIngreso:        trab.fecha_ingreso    || '',
    fechaIngresoReconocida: trab.fecha_ingreso_reconocida || trab.fecha_ingreso || '',
    salario:             trab.salario_mensual  || 0,
    periodoSalario:      trab.periodo_salario  || 'mensual',
    formaPago:           trab.forma_pago === 'efectivo' ? 'efectivo' : 'depósito bancario',
    diasPago:            trab.dias_pago        || '',
    tipoPruebaDias:      trab.periodo_prueba_dias || 30,
    funciones:           trab.funciones        || `Las inherentes al puesto de ${trab.puesto || '[PUESTO]'}`,
    // Sin horario genérico de respaldo: la jornada debe ser la que realmente se
    // capturó al dar de alta al trabajador (copiada del puesto o ajustada a
    // mano). _exigirJornadaCapturada bloquea la generación si falta — imprimir
    // "09:00 a 18:00, lunes a viernes" cuando nadie pactó eso es fabricar el
    // contenido de un documento que se firma.
    horaInicio:          trab.hora_inicio      || '',
    horaFin:             trab.hora_fin         || '',
    horaDescansoInicio:  trab.hora_descanso_inicio || '',
    horaDescansoFin:     trab.hora_descanso_fin    || '',
    diasSemana:          trab.dias_semana      || [],
    diaDescanso:         trab.dia_descanso     || '',
    fechaVencimiento:    trab.fecha_vencimiento_contrato || '',
    nombreProyecto:      trab.nombre_proyecto  || '',
    fechaFinProyecto:    trab.fecha_fin_proyecto || '',
    temporadas:          trab.temporadas       || [],
    zonaAsignada:        trab.zona_asignada    || '',
    diasPresentacion:    trab.dias_presentacion || [],
    horarioPresentacion: trab.horario_presentacion || '',
    tablaComisiones:     trab.tabla_comisiones || [],
    beneficiario1Nombre:     trab.beneficiario1_nombre     || '',
    beneficiario1Parentesco: trab.beneficiario1_parentesco || '',
    beneficiario1Telefono:   trab.beneficiario1_telefono   || '',
    beneficiario2Nombre:     trab.beneficiario2_nombre     || '',
    beneficiario2Parentesco: trab.beneficiario2_parentesco || '',
    beneficiario2Telefono:   trab.beneficiario2_telefono   || '',
    // Prestaciones particulares de la empresa + config individual del trabajador
    prestaciones:        prestacionesEmpresa(empresa),
    fondoAhorroActivo:   !!trab.fondo_ahorro_activo,
    fondoAhorroPct:      parseFloat(trab.fondo_ahorro_pct || 0.13),
    valesDespensaTrab:   parseFloat(trab.vales_despensa || 0),
  };
}

// ── Infraestructura interna del PDF ─────────────────────────────────────────

/**
 * Falla de forma visible si falta la ciudad del patrón. El lugar en que se
 * suscribe el documento es punto de conexión de competencia (art. 700 fr. II
 * LFT) y consta al calce: no puede inventarse ni dejarse en blanco.
 */
function _exigirCiudad(ciudad) {
  if (String(ciudad || '').trim()) return;
  throw new Error(
    'No está configurada la ciudad de la empresa. El lugar en que se suscribe el ' +
    'documento es uno de los puntos que determinan la autoridad laboral competente ' +
    '(Art. 700 LFT), por lo que no puede omitirse. Captúrala en Empresa → Datos ' +
    'fiscales antes de generar el documento.'
  );
}

/**
 * Falla de forma visible si la jornada no viene de datos realmente capturados
 * (puesto asignado o alta del trabajador). El Art. 25 fr. V LFT exige que el
 * contrato señale la duración de la jornada; un horario genérico impreso por
 * omisión no es la jornada pactada, es una invención que además el propio
 * patrón podría no estar cumpliendo.
 */
function _exigirJornadaCapturada(data) {
  const faltantes = [];
  if (!data.horaInicio) faltantes.push('la hora de inicio');
  if (!data.horaFin) faltantes.push('la hora de fin');
  if (!Array.isArray(data.diasSemana) || !data.diasSemana.length) faltantes.push('los días laborales');
  if (!data.diaDescanso) faltantes.push('el día de descanso semanal');
  if (!faltantes.length) return;
  throw new Error(
    `Falta capturar ${faltantes.join(', ')} de la jornada de este trabajador. ` +
    `El contrato debe imprimir el horario realmente pactado (Art. 25 fr. V LFT), ` +
    `no un horario genérico. Captúralo en la pestaña Jornada del trabajador, o ` +
    `asígnale un puesto que ya tenga su jornada estándar configurada, antes de ` +
    `generar el contrato.`
  );
}

/**
 * Redacción del lugar de trabajo. El Art. 25 fracc. IV LFT exige señalar "el
 * lugar o los lugares donde deba prestarse el trabajo": una cláusula que deja
 * el lugar a la designación futura y unilateral del patrón, sin límite
 * geográfico, sin aviso previo y sin compensación de gastos, no lo señala
 * realmente — lo deja indeterminado, que es justo lo que el artículo exige
 * evitar. Se acota a reubicaciones dentro del mismo municipio o zona
 * metropolitana, con aviso previo y gastos de traslado a cargo del patrón;
 * cualquier cambio fuera de esa zona requiere el consentimiento expreso del
 * trabajador (una reubicación más amplia sin consentimiento sería, en los
 * hechos, una rescisión disfrazada de traslado).
 */
function _textoLugarTrabajo(domicilioBase) {
  return _sustituir(CLAUSULAS.lugarTrabajo, { DOMICILIO: domicilioBase || '' });
}

/**
 * Redacción de la jornada: se imprime la efectivamente pactada y el máximo legal
 * queda sólo como referencia. Pactar la meta legislativa (40 h) antes de que sea
 * exigible la convierte en condición adquirida por irreversibilidad (arts. 31,
 * 56 y 57 LFT) y regala como tiempo extraordinario la diferencia con el máximo
 * vigente.
 */
function _textoJornada(data, anio = new Date().getFullYear()) {
  const max = jornadaMaximaVigente(anio);
  const hrs = horasSemanalesPactadas(data);
  const ref = `conforme al artículo 59 de la Ley Federal del Trabajo y al régimen de transición previsto en la reforma publicada en el Diario Oficial de la Federación el 1 de mayo de 2026`;
  if (hrs === null) {
    return `La jornada semanal pactada no excederá el máximo legal de ${max} horas aplicable en ${anio} ${ref}.`;
  }
  return `La jornada semanal pactada es de ${hrs} horas, sin exceder el máximo legal de ${max} horas semanales aplicable en ${anio} ${ref}.`;
}

/**
 * Impide emitir un contrato cuyo horario capturado rebase el máximo del
 * ejercicio. Firmarlo obligaría a pagar el excedente como tiempo
 * extraordinario desde el primer día.
 */
function _exigirJornadaLegal(data, anio = new Date().getFullYear()) {
  const hrs = horasSemanalesPactadas(data);
  if (hrs === null) return;
  const max = jornadaMaximaVigente(anio);
  if (hrs <= max) return;
  throw new Error(
    `El horario capturado suma ${hrs} horas semanales y excede el máximo legal ` +
    `de ${max} horas vigente en ${anio} (Art. 59 LFT y Transitorio Segundo del ` +
    `decreto DOF 01-05-2026). Ajusta el horario o los días laborables antes de ` +
    `generar el contrato: todo excedente se considera tiempo extraordinario.`
  );
}

function _initContratoDoc(titulo, subtitulo, data) {
  _exigirCiudad(data.ciudadFirma);
  _exigirJornadaCapturada(data);
  _exigirJornadaLegal(data);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;
  const folio = `${titulo.replace(/\s+/g,'').substring(0,4).toUpperCase()}-${Date.now().toString().slice(-7)}`;
  const state = { doc, ml, mr, pw, ph, tw, y: 0, folio };
  state.y = _cHeader(state, titulo, subtitulo, data);
  return state;
}

function _cHeader(state, titulo, subtitulo, data) {
  const { doc, ml, mr, pw } = state;
  // Banda oscura superior
  doc.setFillColor(15, 20, 40);
  doc.rect(0, 0, pw, 30, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(11); doc.setTextColor(255,255,255);
  doc.text(data.razonSocial, pw/2, 10, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(180,185,200);
  const sub = [data.rfcPatron, data.domicilioSucursal || data.domicilioFiscal].filter(Boolean).join('  |  ');
  doc.text(sub, pw/2, 18, { align:'center' });
  // Barra dorada con título
  doc.setFillColor(21,128,61);
  doc.rect(ml - 2, 24, pw - ml - mr + 4, 12, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(15, 20, 40);
  doc.text(titulo.toUpperCase(), pw/2, 31.5, { align:'center' });
  return 44;
}

/** Pie estándar de los documentos que se firman: folio, página y razón
 * social de la empresa — sin la nota de "carácter referencial". Esa
 * advertencia sigue viva antes de firmar (modal de descarga, ToS), pero no
 * pertenece al documento que el trabajador firma y que puede acabar ante una
 * Junta: ahí sólo debe leerse lo que las partes están reconociendo.
 *
 * En documentos de más de una página, cada página que NO es la última lleva
 * además una rúbrica marginal (línea en blanco para PATRON y TRABAJADOR):
 * una hoja intermedia sin rúbrica es la más fácil de impugnar como
 * sustituida después de firmado el documento. La última página no la repite
 * porque ahí ya va el bloque de firma completo.
 * `notaExtra` es para una nota puntual que no cabe en razonSocial (p. ej.
 * "Generado con IA" en los documentos del agente). `hash8` son los primeros
 * 8 caracteres del SHA-256 del documento (ver _hashDocumento) — quien lo
 * imprime debe haberlo calculado ANTES de llamar a esta función, sobre el
 * documento sin este pie, porque un hash no puede incluirse a sí mismo. */
function _footerFolio(doc, ml, mr, folio, razonSocial, notaExtra, hash8) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    if (i < total) {
      const mid = ml + (pw - ml - mr) / 2;
      doc.setDrawColor(190,190,190); doc.setLineWidth(0.25);
      doc.line(ml, ph - 17, ml + 36, ph - 17);
      doc.line(mid + 6, ph - 17, mid + 42, ph - 17);
      doc.setFontSize(6); doc.setFont('Roboto','normal'); doc.setTextColor(150,150,150);
      doc.text('Rúbrica PATRÓN', ml, ph - 14.5);
      doc.text('Rúbrica TRABAJADOR', mid + 6, ph - 14.5);
    }
    doc.setDrawColor(220,220,220); doc.setLineWidth(0.2);
    doc.line(ml, ph - 11, pw - mr, ph - 11);
    doc.setFontSize(6.5); doc.setFont('Roboto','normal'); doc.setTextColor(160,160,160);
    doc.text(`Folio ${folio}${hash8 ? '  |  Hash ' + hash8 : ''}  |  Página ${i} de ${total}  |  ${razonSocial || ''}${notaExtra ? '  |  ' + notaExtra : ''}`, pw/2, ph - 7, { align:'center' });
  }
}

function _addFooters(state, data) {
  _footerFolio(state.doc, state.ml, state.mr, state.folio, data.razonSocial);
}

/** SHA-256 del PDF ya renderizado, en hexadecimal. No es un sello de tiempo
 * NOM-151-SCFI-2016 (eso exige que lo emita un Prestador de Servicios de
 * Certificación acreditado, no la propia aplicación) — ver el comentario de
 * la migración 47. Sirve para detectar si el documento cambió después de
 * generado y para armar la trazabilidad de documentos_generados. */
async function _hashDocumento(doc) {
  const bytes = doc.output('arraybuffer');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Inserta el registro de trazabilidad (migración 47). Nunca debe tronar la
 * descarga del documento: si falla el registro, se reporta en consola y se
 * continúa — el documento ya existe y el usuario lo necesita igual. */
async function _registrarDocumentoGenerado({ empresaId, trabajadorId, tipoDocumento, folio, hash, generadoPor, parametros }) {
  try {
    const { error } = await window.supabase.from('documentos_generados').insert({
      empresa_id: empresaId,
      trabajador_id: trabajadorId || null,
      tipo_documento: tipoDocumento,
      folio,
      hash_sha256: hash,
      generado_por: generadoPor || null,
      parametros: parametros ? JSON.parse(JSON.stringify(parametros)) : null,
    });
    if (error) console.error('_registrarDocumentoGenerado:', error);
  } catch (e) {
    console.error('_registrarDocumentoGenerado:', e);
  }
}

/** Cierra un contrato: calcula el hash del documento tal cual quedó
 * renderizado (todavía sin pie), estampa el pie con folio + hash + rúbrica,
 * registra la trazabilidad y dispara la descarga.
 *
 * Con `opts.asBlob` devuelve el Blob en vez de descargarlo. La trazabilidad se
 * registra igual: el kit de defensa emite un ejemplar real del contrato, con
 * su propio folio y su propio hash, y conviene que quede constancia de cuándo
 * se generó. */
async function _cerrarContrato(state, data, tipoDocumento, nombreArchivo, opts = {}) {
  const hash = await _hashDocumento(state.doc);
  _footerFolio(state.doc, state.ml, state.mr, state.folio, data.razonSocial, undefined, hash.slice(0, 8));
  await _registrarDocumentoGenerado({
    empresaId: data.empresaId,
    trabajadorId: data.trabajadorId,
    tipoDocumento,
    folio: state.folio,
    hash,
    generadoPor: data.generadoPor,
    parametros: data,
  });
  if (opts.asBlob) return state.doc.output('blob');
  state.doc.save(nombreArchivo);
  return state.doc;
}

function _newPage(state) {
  state.doc.addPage();
  state.y = 22;
}

// Reserva 20mm de margen inferior (no 16) para que quepa, sin encimarse con
// el cuerpo, la rúbrica marginal que _footerFolio() dibuja en cada página
// que no es la última — ver esa función para el porqué.
function _checkY(state, needed = 22) {
  if (state.y + needed > state.ph - 20) _newPage(state);
}

/** Convierte 1..30 al ordinal femenino que exige "CLÁUSULA" (PRIMERA, SEGUNDA…
 * DÉCIMA, DÉCIMA PRIMERA… VIGÉSIMA…), como ya usan plantillas.js y los
 * documentos que llaman a _hOrdinal() con el ordinal escrito a mano. */
function _ordinalFemenino(n) {
  const UNIDADES = ['', 'PRIMERA', 'SEGUNDA', 'TERCERA', 'CUARTA', 'QUINTA',
    'SEXTA', 'SÉPTIMA', 'OCTAVA', 'NOVENA'];
  const DECENAS = ['', 'DÉCIMA', 'VIGÉSIMA', 'TRIGÉSIMA'];
  if (n < 1 || n > 39) return `${n}ª`;
  if (n <= 9) return UNIDADES[n];
  const d = Math.floor(n / 10), u = n % 10;
  return u === 0 ? DECENAS[d] : `${DECENAS[d]} ${UNIDADES[u]}`;
}

function _h(state, num, titulo) {
  _checkY(state, 18);
  const { doc, ml } = state;
  doc.setFillColor(21,128,61);
  doc.rect(ml, state.y, 2.5, 7, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  doc.text(`CLÁUSULA ${_ordinalFemenino(num)} — ${titulo.toUpperCase()}`, ml + 5, state.y + 5);
  state.y += 11;
}

/** Encabezado de cláusula con ordinal en palabras (PRIMERA, SEGUNDA…), para
 * convenios donde así lo exige el uso — a diferencia de _h(), que numera. */
function _hOrdinal(state, ordinal, titulo) {
  _checkY(state, 18);
  const { doc, ml } = state;
  doc.setFillColor(21,128,61);
  doc.rect(ml, state.y, 2.5, 7, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  doc.text(`CLÁUSULA ${ordinal} — ${titulo.toUpperCase()}`, ml + 5, state.y + 5);
  state.y += 11;
}

/** Subtítulo simple para hojas informativas (anexos), sin la barra verde de cláusula. */
function _hSeccion(state, titulo) {
  _checkY(state, 14);
  const { doc, ml } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
  doc.text(titulo, ml, state.y);
  state.y += 8;
}

function _p(state, texto, opts = {}) {
  if (!texto) return;
  const { bold = false, indent = 0, fontSize = 9.5, color = [50,50,50] } = opts;
  const { doc, ml, tw } = state;
  doc.setFont('Roboto', bold ? 'bold' : 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...color);
  const lines = doc.splitTextToSize(texto, tw - indent);
  _checkY(state, lines.length * 5.4 + 3);
  doc.text(lines, ml + indent, state.y, { lineHeightFactor: 1.45 });
  state.y += lines.length * 5.4 + 4;
}

function _gap(state, mm = 5) { state.y += mm; }

function _line(state) {
  _checkY(state, 5);
  const { doc, ml, mr, pw } = state;
  doc.setDrawColor(220,220,220); doc.setLineWidth(0.3);
  doc.line(ml, state.y, pw - mr, state.y);
  state.y += 6;
}

function _table(state, head, body, extra = {}) {
  _checkY(state, 34);
  const { doc, ml, mr } = state;
  doc.autoTable({
    startY: state.y, margin: { left: ml, right: mr },
    head, body,
    styles: { fontSize: 8.5, cellPadding: 3, textColor: [40,40,40] },
    headStyles: { fillColor: [15,36,56], textColor: [21,128,61], fontStyle:'bold', fontSize: 8 },
    alternateRowStyles: { fillColor: [248,248,252] },
    theme: 'grid', ...extra,
  });
  state.y = doc.lastAutoTable.finalY + 8;
}

function _recuadro(state, texto, tipo = 'info') {
  _checkY(state, 28);
  const { doc, ml, mr, pw } = state;
  const tw = pw - ml - mr;
  const bg = tipo === 'warn' ? [255,248,225] : [230,240,255];
  const br = tipo === 'warn' ? [21,128,61]  : [74,144,226];
  const lines = doc.splitTextToSize(texto, tw - 10);
  const h = lines.length * 5 + 10;
  doc.setFillColor(...bg); doc.setDrawColor(...br); doc.setLineWidth(0.5);
  doc.roundedRect(ml, state.y, tw, h, 2, 2, 'FD');
  doc.setFont('Roboto','normal'); doc.setFontSize(8.2); doc.setTextColor(50,50,50);
  doc.text(lines, ml + 5, state.y + 7);
  state.y += h + 6;
}

// ── Cláusulas comunes 7ª–18ª ────────────────────────────────────────────────
function _clausulasComunes(state, data, start) {
  let n = start;

  const prC = data.prestaciones || prestacionesEmpresa();
  const vacTxt = prC.vacDiasExtra > 0
    ? `Vacaciones conforme al Art. 76 LFT MÁS ${prC.vacDiasExtra} día(s) adicionales otorgados por EL PATRÓN (superior al mínimo de ley)`
    : `Vacaciones conforme al Art. 76 LFT (12 días el primer año, con incrementos bienales)`;
  const pvTxt = prC.primaVacPct > 0.25
    ? `Prima vacacional del ${(prC.primaVacPct*100).toFixed(0)}% (superior al mínimo del 25%, Art. 80 LFT)`
    : `Prima vacacional del 25% (Art. 80 LFT)`;
  const agTxt = prC.aguinaldoDias > 15
    ? `Aguinaldo de ${prC.aguinaldoDias} días de salario, superior al mínimo legal de 15 días, pagadero antes del 20 de diciembre (Art. 87 LFT)`
    : `Aguinaldo mínimo de 15 días de salario antes del 20 de diciembre (Art. 87 LFT)`;

  _h(state, n++, 'Prestaciones de Ley');
  _p(state, `EL TRABAJADOR tendrá derecho a todas las prestaciones mínimas de la Ley Federal del Trabajo: a) ${vacTxt}; b) ${pvTxt}; c) ${agTxt}; d) Participación de Utilidades (Art. 117 LFT); e) Afiliación al IMSS; f) Aportaciones al INFONAVIT (Art. 29 Ley INFONAVIT); g) Prima de antigüedad (Art. 162 LFT).`);

  // ── Prestaciones adicionales (solo si aplican al trabajador/empresa) ──────
  const adics = [];
  if (data.fondoAhorroActivo || prC.fondoAhorro.activo) {
    const pctT = data.fondoAhorroActivo ? data.fondoAhorroPct : prC.fondoAhorro.pctTrabajador;
    const pctP = data.fondoAhorroActivo ? data.fondoAhorroPct : prC.fondoAhorro.pctPatron;
    adics.push(`Fondo de ahorro con aportación del ${(pctT*100).toFixed(1)}% a cargo de EL TRABAJADOR y ${(pctP*100).toFixed(1)}% a cargo de EL PATRÓN, en términos del Art. 110 fracción IV LFT`);
  }
  if ((data.valesDespensaTrab || 0) > 0) {
    adics.push(`Vales de despensa por $${Number(data.valesDespensaTrab).toFixed(2)} M.N. por periodo de pago`);
  } else if (prC.vales.activo && prC.vales.valor > 0) {
    adics.push(prC.vales.tipo === 'pct'
      ? `Vales de despensa equivalentes al ${(prC.vales.valor*100).toFixed(1)}% del salario del periodo`
      : `Vales de despensa por $${Number(prC.vales.valor).toFixed(2)} M.N. por periodo de pago`);
  }
  if (prC.primaDomPct > 0.25) {
    adics.push(`Prima dominical del ${(prC.primaDomPct*100).toFixed(0)}%, superior al mínimo del 25% (Art. 71 LFT)`);
  }
  if (prC.factorHE > 2) {
    adics.push(`Pago de horas extraordinarias a razón de ${prC.factorHE} veces el salario por hora, superior al mínimo legal (Arts. 67-68 LFT)`);
  }
  if (prC.festivos.length > 0) {
    const listaFest = prC.festivos.map(f =>
      `${f.valor}${f.descripcion ? ' (' + f.descripcion + ')' : ''}${f.tipo === 'recurrente' ? ' de cada año' : ''}`).join('; ');
    adics.push(`Días de descanso con goce de sueldo adicionales a los festivos oficiales del Art. 74 LFT: ${listaFest}`);
  }
  if (adics.length > 0) {
    _h(state, n++, 'Prestaciones Adicionales');
    _p(state, `Además de las prestaciones mínimas de ley, EL PATRÓN otorga a EL TRABAJADOR las siguientes prestaciones adicionales: ${adics.map((a,i) => String.fromCharCode(97+i) + ') ' + a).join('; ')}. Estas prestaciones se otorgan en beneficio de EL TRABAJADOR y no podrán ser inferiores a los mínimos establecidos en la Ley Federal del Trabajo.`);
  }

  _h(state, n++, 'Instrumentos y Herramientas de Trabajo');
  _p(state, CLAUSULAS.herramientas);

  _h(state, n++, 'Capacitación y Adiestramiento (Arts. 153-A al 153-X LFT)');
  _p(state, CLAUSULAS.capacitacion);

  _h(state, n++, 'Obligaciones del Trabajador (Art. 134 LFT)');
  _p(state, CLAUSULAS.obligacionesTrabajador);

  _h(state, n++, 'Deducciones de Ley (Art. 110 LFT)');
  _p(state, CLAUSULAS.deducciones);

  // Confidencialidad: el deber de guardar los secretos técnicos y comerciales
  // ya lo impone el Art. 134 fracc. III LFT. Lo que no puede hacer el contrato
  // es imponer un deber de silencio perpetuo sobre CUALQUIER información: sólo
  // el secreto industrial —el que reúne los requisitos del art. 163 fr. I
  // LFPPI— justifica protección indefinida; el resto se acota temporalmente.
  // Texto y fundamento viven en cláusulas.js — ver CLÁUSULAS.confidencialidad.
  _h(state, n++, 'Confidencialidad y Secretos Industriales');
  CLAUSULAS.confidencialidad.forEach(p => _p(state, p));

  // Propiedad intelectual: la versión anterior hacía que el trabajador
  // "cediera en este acto todos los derechos patrimoniales de autor". Una
  // cesión global y anticipada de obra futura e indeterminada no es exigible;
  // el Art. 163 LFT (invenciones) reserva al trabajador derechos
  // irrenunciables que esa cláusula pretendía borrar. Texto en cláusulas.js.
  _h(state, n++, 'Propiedad Intelectual e Invenciones (Art. 163 LFT)');
  CLAUSULAS.propiedadIntelectual.forEach(p => _p(state, p));

  // Art. 110 LFT es limitativo: sólo admite las deducciones que enumera. La LFT no
  // impone al trabajador obligación de preaviso ni autoriza descuento por omitirlo;
  // el preaviso se conserva como buena práctica, sin consecuencia económica.
  _h(state, n++, 'Causas de Rescisión y Aviso de Renuncia');
  _p(state, CLAUSULAS.rescisionAviso);

  _h(state, n++, 'Beneficiarios (Art. 25 fracc. X LFT)');
  _p(state, CLAUSULAS.beneficiariosIntro);
  // Cuando el beneficiario no está capturado se dejan renglones en blanco para
  // llenarlos al firmar, no corchetes con el nombre del campo: el trabajador
  // designa a sus beneficiarios de su puño y letra, y "[NOMBRE BENEFICIARIO 1]"
  // hace ver el contrato como una plantilla a medio llenar. El segundo renglón
  // se rotula como opcional en la propia línea, sin corchetes.
  // Los renglones sin capturar se dejan VACÍOS, no con "[NOMBRE BENEFICIARIO 1]"
  // ni con una línea de guiones bajos: el borde de la celda ya delimita el
  // espacio donde el trabajador escribe, los corchetes hacen ver el contrato
  // como plantilla a medio llenar, y los guiones bajos no se pueden partir, así
  // que desbordan la tabla fuera del margen.
  const bRows = [];
  bRows.push(data.beneficiario1Nombre
    ? [data.beneficiario1Nombre, data.beneficiario1Parentesco || '', data.beneficiario1Telefono || '']
    : ['', '', '']);
  bRows.push(data.beneficiario2Nombre
    ? [data.beneficiario2Nombre, data.beneficiario2Parentesco || '', data.beneficiario2Telefono || '']
    : ['', '', '']);
  _table(state, [['Nombre Completo','Parentesco','Teléfono']], bRows,
    { bodyStyles: { minCellHeight: 9 } });
  if (!data.beneficiario1Nombre || !data.beneficiario2Nombre) {
    _p(state, 'Los renglones en blanco los llena EL TRABAJADOR de su puño y letra al firmar. La designación de un segundo beneficiario es opcional.',
      { fontSize: 8, color: [110,110,110] });
  }
  // La designación del Art. 25 fr. X no autoriza al patrón a pagar directamente:
  // el Art. 503 LFT somete el pago a un procedimiento especial ante el Tribunal,
  // y sólo el pago hecho en cumplimiento de su resolución libera al patrón
  // (Art. 503 fr. VII). Pagar "al beneficiario designado" sin resolución deja al
  // patrón expuesto a volver a pagar a quien el Tribunal reconozca después.
  _p(state, CLAUSULAS.beneficiariosAdvertencia);

  _h(state, n++, 'Reconocimiento de Antigüedad');
  _p(state, _sustituir(CLAUSULAS.antiguedad, {
    FECHA_ANTIGUEDAD: npDate((data.fechaIngresoReconocida || data.fechaIngreso) + 'T00:00:00'),
  }));

  _h(state, n++, 'Trabajadores Menores de Edad (Arts. 22-23 LFT)');
  _p(state, CLAUSULAS.menoresEdad);

  // Art. 700 fr. II LFT — la competencia territorial la elige el trabajador entre el
  // lugar de celebración, el domicilio del demandado y el lugar de prestación del
  // servicio. Es improrrogable: una sumisión expresa con renuncia de fuero es nula
  // (art. 5 fr. XIII LFT) y proyecta mala fe procesal.
  _h(state, n++, 'Ley Aplicable y Autoridad Competente');
  _p(state, CLAUSULAS.jurisdiccion);

  _h(state, n++, 'Supletoriedad');
  _p(state, CLAUSULAS.supletoriedad);
}

// ── Bloque de firmas ─────────────────────────────────────────────────────────
function _firmas(state, data) {
  _checkY(state, 78);
  const { doc, ml, mr, pw } = state;
  const tw = pw - ml - mr;
  const colW = tw / 2 - 5;
  _gap(state, 6); _line(state);
  _p(state, `En la ciudad de ${data.ciudadFirma}, siendo las ___:___ horas del día ${npDate(new Date().toISOString())}, se firma el presente contrato en dos tantos originales quedando uno en poder de cada parte, previa lectura y ratificación de su contenido.`, { fontSize: 8.5, color:[80,80,80] });
  _gap(state, 12);
  const y0 = state.y;
  const c1 = ml, c2 = ml + colW + 10;
  // Firma 1 y 2
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(c1, y0+20, c1+colW, y0+20);
  doc.line(c2, y0+20, c2+colW, y0+20);
  doc.line(c1, y0+50, c1+colW, y0+50);
  doc.line(c2, y0+50, c2+colW, y0+50);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE', c1+colW/2, y0+25, {align:'center'});
  doc.text('EL TRABAJADOR',             c2+colW/2, y0+25, {align:'center'});
  doc.text('TESTIGO 1',                 c1+colW/2, y0+55, {align:'center'});
  doc.text('TESTIGO 2',                 c2+colW/2, y0+55, {align:'center'});
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(data.razonSocial,         c1+colW/2, y0+30, {align:'center'});
  if (data.representanteLegal) doc.text(data.representanteLegal, c1+colW/2, y0+34, {align:'center'});
  doc.text(data.nombre,              c2+colW/2, y0+30, {align:'center'});
  if (data.rfc) doc.text(`RFC: ${data.rfc}`, c2+colW/2, y0+34, {align:'center'});
  state.y = y0 + 68;
}

// ── Generador 1: Tiempo Indeterminado ────────────────────────────────────────
async function generateContratoIndeterminado(data, opts = {}) {
  const state = _initContratoDoc(
    'CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO INDETERMINADO',
    'Artículo 35 — Ley Federal del Trabajo 2026', data);

  _h(state, 1, 'Duración (Art. 35 LFT)');
  _p(state, `El presente contrato se celebra por TIEMPO INDETERMINADO entre ${data.razonSocial}, con RFC ${data.rfcPatron}, representada por ${data.representanteLegal || '[REPRESENTANTE]'}, con domicilio en ${data.domicilioSucursal || data.domicilioFiscal}, en adelante "EL PATRÓN"; y el C. ${data.nombre}, con RFC ${data.rfc}, CURP ${data.curp}, NSS ${data.nss}, en adelante "EL TRABAJADOR". La relación laboral inicia el ${npDate(data.fechaIngreso+'T00:00:00')} con vigencia indefinida.`);

  _h(state, 2, `Periodo de Prueba — ${data.tipoPruebaDias} días (Art. 39-A LFT)`);
  _p(state, `Las partes convienen un periodo de prueba de ${data.tipoPruebaDias} días naturales contados desde el inicio de la relación. Durante este lapso EL PATRÓN evaluará el desempeño y aptitudes de EL TRABAJADOR. Si al término no se notifica rescisión, el contrato queda ratificado de pleno derecho.`);
  if (Number(data.tipoPruebaDias) > 30) _recuadro(state, 'El periodo de 180 días aplica exclusivamente para puestos de dirección, gerencia o que requieran conocimientos o habilidades especiales (Art. 39-A, párrafo segundo, LFT).', 'warn');

  _h(state, 3, 'Objeto — Servicio a Prestar');
  _p(state, `EL TRABAJADOR se obliga a prestar sus servicios personales y subordinados como ${data.puesto}${data.departamento ? ', en el área de '+data.departamento : ''}. Funciones principales:`);
  _p(state, data.funciones, { indent: 4, color:[70,70,70] });

  _h(state, 4, 'Salario (Art. 82-88 LFT)');
  _p(state, `EL PATRÓN pagará a EL TRABAJADOR un salario ${data.periodoSalario} de $${Number(data.salario).toFixed(2)} M.N. (${montoEnLetras(data.salario)}) mediante ${data.formaPago}${data.diasPago ? ', los días '+data.diasPago : ''}. El salario cubre la jornada ordinaria y no será inferior al salario mínimo vigente.`);

  _h(state, 5, 'Lugar y Jornada de Trabajo');
  _p(state, `${_textoLugarTrabajo(data.domicilioSucursal || data.domicilioFiscal)} La jornada ordinaria será de ${data.horaInicio} a ${data.horaFin} horas, con descanso de ${data.horaDescansoInicio} a ${data.horaDescansoFin} horas, los días ${data.diasSemana.join(', ')}. ${_textoJornada(data)}`);

  _h(state, 6, 'Descanso Semanal (Art. 69 LFT)');
  _p(state, `EL TRABAJADOR disfrutará de un día de descanso por cada seis laborados, preferentemente el ${data.diaDescanso}, con salario íntegro. Si labora en día de descanso percibirá el doble del salario además del ordinario.`);

  _clausulasComunes(state, data, 7);
  _firmas(state, data);
  return await _cerrarContrato(state, data, 'contrato_indeterminado', `contrato-indeterminado-${data.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`, opts);
}

// ── Generador 2: Tiempo Determinado ─────────────────────────────────────────
async function generateContratoDeterminado(data, opts = {}) {
  const state = _initContratoDoc(
    'CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO DETERMINADO',
    'Artículo 37 — Ley Federal del Trabajo 2026', data);

  _h(state, 1, 'Duración y Vigencia (Art. 37 LFT)');
  _p(state, `El presente contrato se celebra por TIEMPO DETERMINADO entre ${data.razonSocial} (EL PATRÓN) y el C. ${data.nombre} (EL TRABAJADOR), con vigencia del ${npDate(data.fechaIngreso+'T00:00:00')} al ${data.fechaVencimiento ? npDate(data.fechaVencimiento+'T00:00:00') : '[FECHA DE VENCIMIENTO]'}.`);
  // Art. 39 LFT: si vencido el término subsiste la materia del trabajo, la
  // relación queda prorrogada por todo el tiempo que perdure esa circunstancia.
  // Decir sólo que "concluye automáticamente" omite esa regla y crea la falsa
  // expectativa de que basta con dejar pasar la fecha: si el trabajador sigue
  // laborando, la relación continúa por ministerio de ley, no por acuerdo.
  _p(state, `Al vencimiento del término, si subsiste la materia del trabajo la relación quedará PRORROGADA por todo el tiempo que perdure dicha circunstancia, en términos del artículo 39 de la Ley Federal del Trabajo. La conclusión de la relación al vencimiento requiere que la materia del trabajo se haya agotado; en caso contrario, la continuación de los servicios prorroga la relación por disposición de la ley, con independencia de lo pactado en esta cláusula.`);
  _recuadro(state, 'ADVERTENCIA LEGAL: El contrato por tiempo determinado solo es válido cuando lo exige la naturaleza del trabajo, cuando tiene por objeto sustituir temporalmente a otro trabajador, o cuando lo imponga una circunstancia objetiva determinada (Art. 37 LFT). Su uso indebido convierte la relación en tiempo indeterminado (Art. 39 LFT). Renovar sucesivamente un contrato determinado sin una causa objetiva que subsista en cada renovación es uno de los supuestos que con mayor frecuencia se declaran relación por tiempo indeterminado.', 'warn');

  _h(state, 2, 'Objeto — Servicio a Prestar');
  _p(state, `EL TRABAJADOR se obliga a prestar sus servicios como ${data.puesto}${data.departamento ? ' en el área de '+data.departamento : ''}, durante la vigencia del contrato. Funciones: ${data.funciones}.`);

  _h(state, 3, 'Salario');
  _p(state, `EL PATRÓN pagará un salario ${data.periodoSalario} de $${Number(data.salario).toFixed(2)} M.N. (${montoEnLetras(data.salario)}) mediante ${data.formaPago}${data.diasPago ? ', los días '+data.diasPago : ''}.`);

  _h(state, 4, 'Lugar y Jornada');
  _p(state, `EL TRABAJADOR prestará servicios en ${data.domicilioSucursal || data.domicilioFiscal}. Jornada de ${data.horaInicio} a ${data.horaFin} horas, con descanso de ${data.horaDescansoInicio} a ${data.horaDescansoFin} horas, días ${data.diasSemana.join(', ')}.`);

  _h(state, 5, 'Descanso Semanal');
  _p(state, `Un día de descanso semanal, preferentemente el ${data.diaDescanso}, con salario íntegro (Art. 69 LFT).`);

  _clausulasComunes(state, data, 6);
  _firmas(state, data);
  return await _cerrarContrato(state, data, 'contrato_determinado', `contrato-determinado-${data.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`, opts);
}

// ── Generador 3: Por Obra ────────────────────────────────────────────────────
async function generateContratoObra(data, opts = {}) {
  const state = _initContratoDoc(
    'CONTRATO INDIVIDUAL DE TRABAJO POR OBRA O SERVICIO DETERMINADO',
    'Artículo 36 — Ley Federal del Trabajo 2026', data);

  _h(state, 1, 'Objeto y Duración (Art. 36 LFT)');
  _p(state, `El presente contrato se celebra para la realización de la obra o servicio denominado: "${data.nombreProyecto || '[NOMBRE DEL PROYECTO]'}". La relación laboral inicia el ${npDate(data.fechaIngreso+'T00:00:00')} y concluye automáticamente al término de la obra, con fecha estimada el ${data.fechaFinProyecto ? npDate(data.fechaFinProyecto+'T00:00:00') : '[FECHA ESTIMADA]'}, sin responsabilidad para EL PATRÓN.`);
  _recuadro(state, 'Este tipo de contrato aplica únicamente cuando la naturaleza del trabajo consiste en una obra o proyecto con inicio y fin determinados. Al término del proyecto se generan prestaciones proporcionales (vacaciones, aguinaldo, prima vacacional). Art. 36 LFT.', 'warn');

  _h(state, 2, 'Funciones Especificas del Proyecto');
  _p(state, `EL TRABAJADOR desempeñará el cargo de ${data.puesto} participando exclusivamente en el proyecto descrito. Funciones: ${data.funciones}.`);

  _h(state, 3, 'Salario');
  _p(state, `Salario ${data.periodoSalario} de $${Number(data.salario).toFixed(2)} M.N. (${montoEnLetras(data.salario)}) mediante ${data.formaPago}${data.diasPago ? ', días '+data.diasPago : ''}.`);

  _h(state, 4, 'Lugar de Prestación del Servicio');
  _p(state, `EL TRABAJADOR prestará servicios en el lugar de ejecución de la obra, inicialmente en ${data.domicilioSucursal || data.domicilioFiscal}, o en la ubicación que requieran los trabajos, previo aviso de EL PATRÓN.`);

  _h(state, 5, 'Jornada de Trabajo');
  _p(state, `Jornada de ${data.horaInicio} a ${data.horaFin} horas, descanso de ${data.horaDescansoInicio} a ${data.horaDescansoFin}, días ${data.diasSemana.join(', ')}.`);

  _h(state, 6, 'Descanso Semanal');
  _p(state, `Un día de descanso semanal, preferentemente el ${data.diaDescanso}, con salario íntegro (Art. 69 LFT).`);

  _clausulasComunes(state, data, 7);
  _firmas(state, data);
  return await _cerrarContrato(state, data, 'contrato_obra', `contrato-obra-${data.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`, opts);
}

// ── Generador 4: Por Temporada ───────────────────────────────────────────────
// El Art. 42 Bis LFT NO regula el trabajo por temporada: es la suspensión por
// contingencia sanitaria declarada por autoridad (verificado contra el texto
// oficial DOF 14-05-2026). La conclusión de cada temporada es causal de
// SUSPENSIÓN — no de rescisión — prevista en el Art. 42 fracc. VIII LFT, y su
// duración (hasta el inicio de la siguiente temporada) la fija el Art. 43
// fracc. V LFT. La cláusula anterior también inventaba una rescisión
// automática a los 15 días de inasistencia sin causa: esa hipótesis no existe;
// la inasistencia prolongada se rige por las reglas ordinarias de rescisión
// (Art. 47 fracc. X LFT — más de tres faltas en 30 días —, con su propio aviso
// y sujeta al plazo de prescripción del Art. 517 fracc. I LFT).
async function generateContratoTemporada(data, opts = {}) {
  // Las temporadas son el objeto mismo de este contrato: son las que fijan
  // cuándo se presta el servicio y cuándo queda suspendida la relación
  // (Arts. 42 fracc. VIII y 43 fracc. V LFT). Imprimir en su lugar un
  // "[DEFINIR LAS TEMPORADAS…]" mete una instrucción para el capturista
  // dentro del documento que firma el trabajador. Se falla, como ya hacen
  // _exigirCiudad y _exigirJornadaCapturada.
  if (!Array.isArray(data.temporadas) || !data.temporadas.some(t => t && t.nombre && t.inicio && t.fin)) {
    throw new Error(
      'Falta capturar las temporadas de este trabajador, con nombre, fecha de ' +
      'inicio y fecha de fin. Son el objeto del contrato por temporada: fijan ' +
      'cuándo se presta el servicio y desde cuándo queda suspendida la relación ' +
      '(Arts. 42 fracción VIII y 43 fracción V LFT). Captúralas en la ficha del ' +
      'trabajador antes de generar el contrato.'
    );
  }

  const state = _initContratoDoc(
    'CONTRATO INDIVIDUAL DE TRABAJO POR TEMPORADA',
    'Artículos 35, 42 fracción VIII y 43 fracción V — Ley Federal del Trabajo 2026', data);

  _h(state, 1, 'Duración y Carácter Discontinuo (Art. 35, 42 fracc. VIII y 43 fracc. V LFT)');
  _p(state, `El presente contrato es por TIEMPO INDETERMINADO con prestación de servicios DISCONTINUA, en términos del artículo 35 de la Ley Federal del Trabajo. Concluida cada temporada, la relación de trabajo queda SUSPENDIDA —no rescindida— en términos del artículo 42, fracción VIII, y 43, fracción V, de la Ley Federal del Trabajo, desde la fecha de conclusión de la temporada hasta el inicio de la siguiente. Temporadas pactadas:`);
  _table(state,
    [['Temporada','Fecha Inicio','Fecha Fin']],
    data.temporadas.map(t => [t.nombre||'', t.inicio ? npDate(t.inicio+'T00:00:00') : '', t.fin ? npDate(t.fin+'T00:00:00') : ''])
  );
  _recuadro(state, CLAUSULAS.temporadaSuspension, 'warn');

  _h(state, 2, 'Objeto — Servicio a Prestar');
  _p(state, `Durante cada temporada EL TRABAJADOR se desempeñará como ${data.puesto}${data.departamento ? ' en el área de '+data.departamento : ''}. Funciones: ${data.funciones}.`);

  _h(state, 3, 'Salario');
  _p(state, `Salario ${data.periodoSalario} de $${Number(data.salario).toFixed(2)} M.N. (${montoEnLetras(data.salario)}) mediante ${data.formaPago}, pagadero únicamente durante temporada activa. Las prestaciones se calculan proporcionalmente al tiempo efectivamente laborado en cada ejercicio anual.`);

  _h(state, 4, 'Lugar de Prestación de Servicios (Art. 25 fracc. IV LFT)');
  _p(state, `EL TRABAJADOR prestará servicios en ${data.domicilioSucursal || data.domicilioFiscal}. Si una temporada específica requiere prestar el servicio en una ubicación distinta, EL PATRÓN lo notificará al convocar dicha temporada (Art. 25 fracc. IV LFT) y cubrirá los gastos de traslado que se originen.`);

  _h(state, 5, 'Jornada de Trabajo');
  _p(state, `Durante la temporada activa, jornada de ${data.horaInicio} a ${data.horaFin} horas, descanso de ${data.horaDescansoInicio} a ${data.horaDescansoFin}, días ${data.diasSemana.join(', ')}.`);

  _h(state, 6, 'Descanso y Prestaciones Proporcionales');
  _p(state, `Un día de descanso semanal, preferentemente el ${data.diaDescanso}. Todas las prestaciones (vacaciones, prima vacacional, aguinaldo, prima de antigüedad) se calculan proporcional al tiempo efectivamente laborado en cada año de calendario (Arts. 76, 80, 87 y 162 LFT).`);

  _clausulasComunes(state, data, 7);
  _firmas(state, data);
  return await _cerrarContrato(state, data, 'contrato_temporada', `contrato-temporada-${data.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`, opts);
}

// ── Generador 5: Por Comisión ────────────────────────────────────────────────
async function generateContratoComision(data, opts = {}) {
  // La tabla de comisiones ES el salario de este trabajador. Un contrato que
  // en su lugar imprime "[DEFINIR RANGOS Y COMISIONES APLICABLES]" deja sin
  // señalar la forma y el monto del salario, que el Art. 25 fracc. VI LFT
  // exige que el contrato contenga, y además pone a la vista del trabajador
  // una instrucción de captura.
  if (!Array.isArray(data.tablaComisiones) || !data.tablaComisiones.some(c => c && c.rango && c.comision)) {
    throw new Error(
      'Falta capturar la tabla de comisiones (rango o condición, y comisión ' +
      'aplicable). Para un comisionista esa tabla es la forma y el monto del ' +
      'salario, que el Art. 25 fracción VI LFT exige que el contrato señale. ' +
      'Captúrala en la ficha del trabajador antes de generar el contrato.'
    );
  }
  if (!String(data.zonaAsignada || '').trim()) {
    throw new Error(
      'Falta la zona asignada al comisionista. Es el lugar donde debe prestarse ' +
      'el trabajo (Art. 25 fracción IV LFT) y delimita sobre qué operaciones se ' +
      'devenga la comisión.'
    );
  }

  const state = _initContratoDoc(
    'CONTRATO INDIVIDUAL DE TRABAJO PARA TRABAJADOR COMISIONISTA',
    'Artículos 285-289 — Ley Federal del Trabajo 2026', data);

  _h(state, 1, 'Duración (Art. 285 LFT)');
  _p(state, `El presente contrato se celebra por TIEMPO INDETERMINADO entre ${data.razonSocial} (EL PATRÓN) y el C. ${data.nombre} (EL TRABAJADOR COMISIONISTA), con inicio el ${npDate(data.fechaIngreso+'T00:00:00')}.`);

  // El art. 39-A sólo admite 30 días como regla general y 180 exclusivamente
  // para dirección, gerencia y labores técnicas o profesionales especializadas.
  // 60 días no es un valor previsto por la ley: pactarlo excede el tope y el
  // excedente es nulo, de modo que la terminación en ese lapso es despido.
  _h(state, 2, `Periodo de Prueba — ${data.tipoPruebaDias} días (Art. 39-A LFT)`);
  _p(state, `Se establece un periodo de prueba de ${data.tipoPruebaDias} días naturales para evaluar el desempeño en ventas, la zona de trabajo y el cumplimiento de objetivos comerciales. Al concluir el periodo sin notificación en contrario, el contrato queda ratificado de pleno derecho.`);

  _h(state, 3, 'Objeto, Zona y Actividades');
  _p(state, `EL TRABAJADOR desempeñará el cargo de ${data.puesto} con cobertura en: ${data.zonaAsignada}. Actividades principales: ${data.funciones}.`);

  _h(state, 4, 'Remuneración por Comisión (Art. 289 LFT)');
  _p(state, `La remuneración se integra por comisiones sobre ventas o servicios concretados, conforme a la siguiente tabla:`);
  _table(state,
    [['Rango / Condición','Comisión Aplicable']],
    data.tablaComisiones.map(c => [c.rango||'', c.comision||''])
  );
  // El "promedio de los últimos 30 días" no es la regla del salario variable:
  // la Ley del Seguro Social la fija en el bimestre inmediato anterior, con
  // avisos de modificación en meses determinados. Cotizar sobre un promedio
  // de 30 días produce un SBC distinto del legal y expone al patrón a
  // diferencias, actualizaciones y multas del IMSS.
  _p(state, _sustituir(CLAUSULAS.comisionSDI, { SALARIO: Number(data.salario).toFixed(2) }));

  _h(state, 5, 'Jornada Autoadministrada y Presentación en Oficina');
  _p(state, `Dada la naturaleza de la actividad, la jornada es autoadministrada dentro del horario de ${data.horaInicio} a ${data.horaFin} horas. EL TRABAJADOR se presentará en instalaciones de EL PATRÓN los días ${(data.diasPresentacion||['[DÍAS]']).join(', ')} en el horario ${data.horarioPresentacion || '[HORARIO DE PRESENTACIÓN]'}.`);

  _h(state, 6, 'Descanso Semanal');
  // Decía "con salario mínimo íntegro", que para un comisionista se lee como
  // que en su día de descanso sólo cobra el mínimo. El Art. 289 dispone lo
  // contrario: el salario de los días de descanso, vacaciones y festivos se
  // determina con el PROMEDIO de las comisiones del último año o del tiempo
  // trabajado si fue menor.
  _p(state, `EL TRABAJADOR disfrutará de un día de descanso semanal con goce de salario, preferentemente el ${data.diaDescanso} (Art. 69 LFT). Para determinar el salario de los días de descanso, de las vacaciones y de los días festivos se tomará como base el PROMEDIO de las comisiones percibidas en el último año, o el promedio del total de las percibidas si el trabajador no cumple un año de servicios, en términos del artículo 289 de la Ley Federal del Trabajo.`);

  _clausulasComunes(state, data, 7);
  _firmas(state, data);

  // Hoja adicional: ficha del puesto + datos personales
  _newPage(state);
  _p(state, 'ANEXO A — DATOS DEL PUESTO Y FICHA PERSONAL DEL TRABAJADOR', { bold: true, fontSize: 11, color:[15,36,56] });
  _gap(state, 4);
  _table(state, [['Campo','Dato']], [
    ['Puesto',                data.puesto],
    ['Departamento',          data.departamento],
    ['Zona asignada',         data.zonaAsignada],
    ['Días presentación',     (data.diasPresentacion||[]).join(', ')],
    ['Horario presentación',  data.horarioPresentacion],
    ['Funciones',             data.funciones],
  ]);
  _table(state, [['Campo','Dato']], [
    ['Nombre completo',       data.nombre],
    ['RFC',                   data.rfc],
    ['CURP',                  data.curp],
    ['NSS',                   data.nss],
    ['Edad',                  data.edad ? data.edad + ' años' : ''],
    ['Estado civil',          data.estadoCivil],
    ['Nacionalidad',          data.nacionalidad],
    ['Domicilio',             data.domicilio],
    [data.tipoIdentificacion || 'Identificación', data.numIdentificacion],
  ]);

  return await _cerrarContrato(state, data, 'contrato_comision', `contrato-comisión-${data.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`, opts);
}

// ─── CONTRATO INDIVIDUAL DE TRABAJO — versión legada, retirada ───────────
/**
 * @deprecated Eliminada. Imprimía diez cláusulas contra las veinte de
 * generateContrato() y omitía contenido que el Art. 25 LFT exige que el
 * contrato contenga — señaladamente la designación de beneficiarios de la
 * fracción X —, además de las cláusulas de confidencialidad y secreto
 * industrial, propiedad intelectual e invenciones (Art. 163 LFT),
 * reconocimiento de antigüedad (Art. 158), trabajadores menores (Arts. 22-23),
 * autoridad competente (Art. 700) y supletoriedad.
 *
 * También afirmaba un derecho general a la desconexión digital "conforme a la
 * reforma a la LFT 2026", sin citar artículo: el que sí está en la Ley es el
 * 330-E fracción VI y opera sólo para teletrabajo (ver la cláusula QUINTA del
 * anexo de teletrabajo en pdfs_compliance.js).
 *
 * El problema no era la calidad del texto sino que convivía con el bueno: el
 * alta de trabajador y el kit de defensa emitían éste, y el tab Contratos el
 * otro, de modo que el mismo trabajador tenía dos contratos distintos según
 * qué botón se hubiera pulsado. No se conserva un alias funcional a propósito,
 * por la misma razón que generateAvisoRecision(): seguir emitiendo aquel PDF
 * es peor que fallar.
 */
function generateContratoPDF() {
  throw new Error(
    'El generador de contrato anterior fue retirado porque omitía la designación ' +
    'de beneficiarios que exige el Art. 25 fracción X LFT y otras nueve cláusulas ' +
    'que sí trae el contrato vigente. Usa generateContrato(trabajadorId, ' +
    'tipoContrato), que emite los cinco tipos de contrato con el clausulado ' +
    'completo.'
  );
}

// ─── CARTA DE RENUNCIA ────────────────────────────────────────────────────────
/**
 * Carta de renuncia — documento UNILATERAL del trabajador.
 *
 * No cita el Art. 51 LFT (la versión anterior sí lo hacía): ese artículo
 * regula la rescisión CON causa imputable al patrón por parte del
 * trabajador (el espejo del art. 47), no la renuncia simple — citarlo aquí
 * sugeriría, al revés de lo que el documento busca acreditar, que hubo una
 * causa atribuible a la empresa. Una renuncia sin causa no necesita
 * fundamento de rescisión: es el ejercicio ordinario de la libertad de
 * trabajo. Si ambas partes quieren dejar constancia firmada del cierre,
 * ese es el Convenio de Terminación (Art. 53 fracc. I y 33 LFT), no esta
 * carta.
 *
 * Ciudad, fecha y motivo se dejan en blanco para llenarse de puño y letra:
 * una renuncia con fecha y lugar ya impresos por el sistema de la empresa
 * antes de que el trabajador la firme sugiere que fue preparada por la
 * empresa, no redactada por decisión propia del trabajador — exactamente
 * lo contrario de lo que el documento pretende acreditar.
 */
function generateCartaRenuncia(empresa, trab, sucursal = null) {
  empresa = resolveUbicacion(empresa, sucursal);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;
  const folio = `RENU-${Date.now().toString().slice(-7)}`;
  let y = pdfHeader(doc, 'CARTA DE RENUNCIA VOLUNTARIA', 'Documento unilateral del trabajador', ml, mr);

  doc.setFont('Roboto','normal'); doc.setFontSize(10); doc.setTextColor(60,60,60);
  doc.text('_______________________________, a _____ de _______________________ de __________', pw - mr, y, { align:'right' });
  y += 6;
  doc.setFontSize(7); doc.setTextColor(140,140,140);
  doc.text('(lugar y fecha — a llenar de puño y letra por el trabajador al momento de firmar)', pw - mr, y, { align:'right' });
  y += 10;

  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text(empresa.nombre.toUpperCase(), ml, y); y += 6;
  if (empresa.representante) { doc.setFont('Roboto','normal'); doc.text(`Attn.: ${empresa.representante}`, ml, y); y += 6; }
  if (empresa.domicilio) { doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80); doc.text(empresa.domicilio, ml, y); y += 6; }
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text('P  R  E  S  E  N  T  E', ml, y); y += 12;

  doc.setFont('Roboto','normal'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  const p1 = `Por medio del presente escrito, yo ${trab.nombre}, con RFC ${trab.rfc || 'N/A'} y CURP ${trab.curp || 'N/A'}, quien he prestado mis servicios como ${trab.puesto || 'empleado(a)'}${trab.departamento ? ' en el departamento de ' + trab.departamento : ''} en su empresa desde el ${npDate(trab.fecha_ingreso)}, me permito comunicarle mi decisión de presentar RENUNCIA VOLUNTARIA e irrevocable al cargo que venía desempeñando, con efectos a partir del día ${npDate(trab.fecha_baja)}.`;
  let l = doc.splitTextToSize(p1, tw); doc.text(l, ml, y); y += l.length * 5.5 + 8;

  const p3 = `Manifiesto que no tengo adeudo alguno pendiente con la empresa por ningún concepto, y agradezco sinceramente la oportunidad de haber formado parte de su organización. Quedo en espera del pago de las prestaciones proporcionales correspondientes conforme a la Ley.`;
  l = doc.splitTextToSize(p3, tw); doc.text(l, ml, y); y += l.length * 5.5 + 10;

  // Espacio para el motivo, de puño y letra: un motivo escrito a mano por el
  // propio trabajador pesa mucho más como evidencia de voluntariedad que
  // cualquier texto impreso por el sistema de la empresa.
  if (y + 34 > ph - 20) { doc.addPage(); y = 25; }
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(50,50,50);
  doc.text('Motivo de la separación (escribir de puño y letra):', ml, y); y += 8;
  doc.setDrawColor(190,190,190); doc.setLineWidth(0.3);
  for (let i = 0; i < 3; i++) { doc.line(ml, y, pw - mr, y); y += 8; }
  y += 4;

  doc.setFont('Roboto','normal'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  doc.text('Sin otro particular, quedo de usted.', ml, y); y += 8;
  doc.setFont('Roboto','normal'); doc.text('A t e n t a m e n t e,', ml, y); y += 18;

  if (y + 40 > ph - 24) { doc.addPage(); y = 25; }
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, y, ml + 100, y); y += 5;
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(30,30,30);
  doc.text(trab.nombre, ml, y); y += 5;
  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(80,80,80);
  if (trab.rfc)  { doc.text(`RFC: ${trab.rfc}`, ml, y); y += 4.5; }
  if (trab.curp) { doc.text(`CURP: ${trab.curp}`, ml, y); y += 4.5; }
  if (trab.nss)  { doc.text(`NSS: ${trab.nss}`, ml, y); y += 4.5; }
  y += 6;

  // Recomendación — no obligatoria, pero fortalece el valor probatorio de
  // un documento cuya autenticidad se puede impugnar después.
  const rec = 'Se recomienda firmar con huella digital y ante dos testigos identificados, y ratificar el finiquito correspondiente ante el Centro de Conciliación competente (Art. 33 LFT) para dar mayor certeza jurídica a ambas partes.';
  if (y + 18 > ph - 20) { doc.addPage(); y = 25; }
  doc.setFillColor(248,248,252); doc.setDrawColor(210,210,215); doc.setLineWidth(0.3);
  const recLines = doc.splitTextToSize(rec, tw - 10);
  const recH = recLines.length * 4.4 + 8;
  doc.roundedRect(ml, y, tw, recH, 2, 2, 'FD');
  doc.setFont('Roboto','normal'); doc.setFontSize(7.8); doc.setTextColor(90,90,90);
  doc.text(recLines, ml + 5, y + 6);
  y += recH;

  _footerFolio(doc, ml, mr, folio, empresa.nombre);
  doc.save('carta-renuncia.pdf');
}

// ═══════════════════════════════════════════════════════════════════════════
//  AVISOS DE RESCISIÓN Y DE TERMINACIÓN
//
//  Sustituyen a generateAvisoRecision(), que mezclaba tres figuras jurídicas
//  incompatibles: se titulaba "TERMINACIÓN", se subtitulaba con el art. 53
//  fr. I (mutuo consentimiento) y en el cuerpo invocaba los arts. 49 y 50
//  anunciando el pago de una "indemnización". Los arts. 49 y 50 sólo operan
//  cuando el patrón YA PERDIÓ el juicio: son la regla de cuantificación de la
//  indemnización constitucional. Emitir un aviso invocándolos es confesar por
//  escrito, antes de todo litigio, que se despidió sin causa.
//
//  Cada figura tiene ahora su documento y su fundamento:
//    · Rescisión con causa imputable ......... art. 47      → A
//    · Negativa a recibir el aviso ........... art. 47 p.f. → B
//    · Aviso al Tribunal (5 días hábiles) .... art. 47 p.f. → C
//    · Terminación por agotarse la materia ... art. 53      → D
// ═══════════════════════════════════════════════════════════════════════════

/** Documento legal genérico (mismo marco visual que los contratos). */
function _initDocLegal(titulo, subtitulo, empresa, prefijoFolio) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;
  const folio = `${prefijoFolio}-${Date.now().toString().slice(-7)}`;
  const state = { doc, ml, mr, pw, ph, tw, y: 0, folio };

  doc.setFillColor(15, 20, 40);
  doc.rect(0, 0, pw, 30, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(11); doc.setTextColor(255,255,255);
  doc.text(empresa.nombre || '', pw/2, 10, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(180,185,200);
  doc.text([empresa.rfc, empresa.domicilio].filter(Boolean).join('  |  '), pw/2, 18, { align:'center' });
  doc.setFillColor(21,128,61);
  doc.rect(ml - 2, 24, pw - ml - mr + 4, 12, 'F');
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(15, 20, 40);
  doc.text(titulo.toUpperCase(), pw/2, 31.5, { align:'center' });
  state.y = 42;

  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(110,110,110);
  doc.text(subtitulo, pw/2, state.y, { align:'center' });
  state.y += 10;
  return state;
}

/** Encabezado "Ciudad, a fecha" alineado a la derecha. */
function _ciudadFecha(state, ciudad, fechaISO) {
  const { doc, pw, mr } = state;
  doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(60,60,60);
  doc.text(`${ciudad}, a ${formatDateLong(fechaISO)}`, pw - mr, state.y, { align:'right' });
  state.y += 12;
}

/** Bloque de firma con nombre, identificación y domicilio (para testigos). */
function _firmaConIdentificacion(state, rotulo, nombre, ine, domicilio, x, ancho) {
  const { doc } = state;
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(x, state.y, x + ancho, state.y);
  let yy = state.y + 4.5;
  doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(30,30,30);
  doc.text(rotulo, x, yy); yy += 4.2;
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(70,70,70);
  const lineas = doc.splitTextToSize(nombre || '_______________________________', ancho);
  doc.text(lineas, x, yy); yy += lineas.length * 3.8;
  doc.setFontSize(6.8); doc.setTextColor(110,110,110);
  doc.text(`INE / Identificación: ${ine || '_____________________'}`, x, yy); yy += 3.6;
  const dl = doc.splitTextToSize(`Domicilio: ${domicilio || '_______________________________________'}`, ancho);
  doc.text(dl, x, yy);
  return yy + dl.length * 3.4;
}

/**
 * Dos testigos con nombre, INE y domicilio. Sin domicilio no se les puede citar
 * en juicio dos años después, que es cuando suele desahogarse la testimonial.
 */
function _bloqueTestigos(state, d) {
  _checkY(state, 46);
  const { doc, ml, tw } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(80,80,80);
  doc.text('TESTIGOS DE ASISTENCIA', ml, state.y);
  state.y += 12;
  const colW = tw / 2 - 6;
  const y0 = state.y;
  const y1 = _firmaConIdentificacion(state, 'TESTIGO 1', d.testigo1_nombre, d.testigo1_ine, d.testigo1_domicilio, ml, colW);
  state.y = y0;
  const y2 = _firmaConIdentificacion(state, 'TESTIGO 2', d.testigo2_nombre, d.testigo2_ine, d.testigo2_domicilio, ml + colW + 12, colW);
  state.y = Math.max(y1, y2) + 8;
}

/** Pie con folio, página y razón social. Sin la nota de "carácter referencial". */
function _pieLegal(state, empresa) {
  _footerFolio(state.doc, state.ml, state.mr, state.folio, empresa.nombre);
}

/**
 * Nombre de archivo del documento, en minúsculas y con guiones.
 *
 * La versión anterior era `${base}-${trab.nombre || ''.replace(...)}`: por
 * precedencia de `||`, el `.replace()` se aplicaba a la cadena vacía y no al
 * nombre, así que el nombre salía tal cual y los archivos se descargaban como
 * "aviso-rescisión-art47-Juan Pérez García.pdf" — con espacios y mayúsculas.
 */
/**
 * Antigüedad legible: "3 años y 5 meses". `result.frac` es la antigüedad en
 * años con decimales, que sirve para calcular pero no para que el trabajador
 * la compruebe contra sus propias fechas.
 */
function _antiguedadTexto(result) {
  const anios = Math.max(0, Math.floor(result.completed || 0));
  const meses = Math.max(0, Math.round(((result.frac || 0) - anios) * 12));
  // Si el redondeo empuja a 12 meses, es un año más.
  const a = meses === 12 ? anios + 1 : anios;
  const m = meses === 12 ? 0 : meses;
  const pa = `${a} ${a === 1 ? 'año' : 'años'}`;
  const pm = `${m} ${m === 1 ? 'mes' : 'meses'}`;
  if (a === 0) return pm;
  if (m === 0) return pa;
  return `${pa} y ${pm}`;
}

function _nombreArchivo(base, trab) {
  const quien = String(trab?.nombre || '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase();
  return `${base}${quien ? '-' + quien : ''}.pdf`;
}

/** Salida uniforme: descarga o Blob, para que el Kit de defensa pueda empaquetar. */
function _salidaDoc(state, empresa, nombreArchivo, opts = {}) {
  _pieLegal(state, empresa);
  if (opts.asBlob) return state.doc.output('blob');
  state.doc.save(nombreArchivo);
  return state.doc;
}

// ─── A. AVISO DE RESCISIÓN — ART. 47 LFT ─────────────────────────────────────
/**
 * Aviso de rescisión con causa imputable al trabajador.
 *
 * El art. 47 exige que el aviso refiera CLARAMENTE la conducta o conductas que
 * motivan la rescisión y la fecha o fechas en que se cometieron. Por eso la
 * descripción circunstanciada y la fracción invocada son obligatorias: un aviso
 * genérico equivale a no darlo, y su falta presume la separación injustificada.
 *
 * @param {Object} datos  { fraccion_art47, descripcion_circunstanciada, evidencia,
 *                          fecha_efectos, domicilio_trabajador, testigo1_*, testigo2_* }
 */
function generateAvisoRescisionArt47(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const fraccion = String(datos.fraccion_art47 || '').trim();
  const literal  = typeof textoFraccionArt47 === 'function' ? textoFraccionArt47(fraccion) : null;
  if (!literal) {
    throw new Error(
      `Falta indicar la fracción del artículo 47 LFT que motiva la rescisión, o la ` +
      `capturada ("${fraccion || 'vacía'}") no existe. El aviso debe citar la fracción ` +
      `exacta y reproducir su texto: sin ella, la rescisión no se sostiene en juicio.`
    );
  }
  if (!String(datos.descripcion_circunstanciada || '').trim()) {
    throw new Error(
      'Falta la descripción circunstanciada de los hechos. El artículo 47 LFT exige ' +
      'que el aviso refiera claramente la conducta que motiva la rescisión y la fecha ' +
      'en que se cometió, con circunstancias de modo, tiempo y lugar.'
    );
  }

  const fechaEfectos = datos.fecha_efectos || trab.fecha_baja;
  const state = _initDocLegal(
    'Aviso de rescisión de la relación de trabajo',
    'Artículo 47 de la Ley Federal del Trabajo',
    empresa, 'AVR');

  _ciudadFecha(state, empresa.ciudad, fechaEfectos);

  // Destinatario — el domicilio es indispensable: si el trabajador se niega a
  // recibir, hay que proporcionárselo al Tribunal (art. 47, párrafo tercero).
  const { doc, ml } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text(`C. ${(trab.nombre || '').toUpperCase()}`, ml, state.y); state.y += 5.5;
  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(60,60,60);
  if (trab.puesto) { doc.text(`Puesto: ${trab.puesto}`, ml, state.y); state.y += 4.6; }
  const domTrab = datos.domicilio_trabajador || trab.domicilio || '';
  const domLines = doc.splitTextToSize(`Domicilio: ${domTrab || '[NO REGISTRADO]'}`, state.tw);
  doc.text(domLines, ml, state.y); state.y += domLines.length * 4.6 + 2;
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text('P R E S E N T E', ml, state.y); state.y += 10;

  _p(state, `Por medio del presente y con fundamento en el artículo 47, fracción ${fraccion}, de la Ley Federal del Trabajo, ${empresa.nombre} le comunica la RESCISIÓN DE LA RELACIÓN DE TRABAJO que nos vincula, SIN RESPONSABILIDAD PARA EL PATRÓN, con efectos a partir del ${npDate(fechaEfectos)}.`);

  _gap(state, 2);
  _p(state, 'CAUSA O CAUSAS QUE MOTIVAN LA RESCISIÓN:', { bold: true, fontSize: 9 });
  _p(state, datos.descripcion_circunstanciada, { indent: 3 });

  if (String(datos.evidencia || '').trim()) {
    _p(state, `Los hechos anteriores se acreditan con: ${datos.evidencia}`, { indent: 3 });
  }

  _p(state, `Dichos hechos actualizan la hipótesis prevista en el artículo 47, fracción ${fraccion}, de la Ley Federal del Trabajo, consistente en: "${literal}"`);

  _p(state, `Quedan a su disposición, en el domicilio de la empresa, las cantidades que le correspondan por concepto de partes proporcionales de las prestaciones generadas hasta la fecha de la separación.`);

  // Acuse — la prescripción de las acciones del trabajador no corre sino hasta
  // que recibe personalmente el aviso (art. 47, párrafo cuarto).
  _gap(state, 4);
  _checkY(state, 44);
  doc.setDrawColor(180,180,180); doc.setLineWidth(0.4);
  doc.setFillColor(250,250,252);
  doc.roundedRect(ml, state.y, state.tw, 36, 2, 2, 'FD');
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(50,50,50);
  doc.text('ACUSE DE RECIBO', ml + 5, state.y + 7);
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(40,40,40);
  doc.text('Recibí original del presente aviso el día ____ de ______________ de ______',
    ml + 5, state.y + 15);
  doc.text('a las ____:____ horas.', ml + 5, state.y + 21);
  doc.setDrawColor(150,150,150);
  doc.line(ml + 5, state.y + 31, ml + 78, state.y + 31);
  doc.setFontSize(7); doc.setTextColor(90,90,90);
  doc.text('Firma de EL TRABAJADOR', ml + 5, state.y + 34.5);
  doc.rect(state.tw - 24, state.y + 12, 26, 20);
  doc.setFontSize(6.5); doc.setTextColor(140,140,140);
  doc.text('Huella digital', state.tw - 23 + 13, state.y + 34.5, { align:'center' });
  state.y += 44;

  // Firma del patrón
  _checkY(state, 30);
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y + 16, ml + 90, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE LEGAL', ml, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  state.y += 34;

  _bloqueTestigos(state, datos);

  return _salidaDoc(state, empresa, _nombreArchivo('aviso-rescisión-art47', trab), opts);
}

// ─── B. ACTA DE NEGATIVA A RECIBIR EL AVISO ──────────────────────────────────
/**
 * Se levanta cuando el trabajador se niega a recibir el aviso de rescisión.
 * Es el soporte del aviso al Tribunal del art. 47: sin ella, la negativa es un
 * dicho del patrón sin respaldo.
 */
function generateActaNegativaRecibirAviso(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const fecha = datos.fecha_negativa || datos.fecha_efectos || trab.fecha_baja;
  const state = _initDocLegal(
    'Acta circunstanciada de negativa a recibir el aviso de rescisión',
    'Artículo 47 de la Ley Federal del Trabajo',
    empresa, 'ANR');

  const { doc, ml } = state;
  const lugar = datos.lugar_exacto || empresa.domicilio || '';

  _p(state, `En ${lugar}, siendo las ${datos.hora_inicio || '____:____'} horas del día ${npDate(fecha)}, el suscrito ${empresa.representante || '[REPRESENTANTE]'}, en representación de ${empresa.nombre}, hace constar los hechos que a continuación se relacionan.`);

  _p(state, 'PERSONAS QUE INTERVIENEN:', { bold: true, fontSize: 9 });
  _table(state,
    [['Carácter','Nombre','INE / Identificación','Domicilio']],
    [
      ['Representante del patrón', empresa.representante || '', datos.representante_ine || '', datos.representante_domicilio || empresa.domicilio || ''],
      ['Trabajador',               trab.nombre || '',           trab.num_identificacion || '', datos.domicilio_trabajador || trab.domicilio || ''],
      ['Testigo 1',                datos.testigo1_nombre || '', datos.testigo1_ine || '',      datos.testigo1_domicilio || ''],
      ['Testigo 2',                datos.testigo2_nombre || '', datos.testigo2_ine || '',      datos.testigo2_domicilio || ''],
    ],
    { columnStyles: { 0:{ cellWidth:32, fontStyle:'bold' }, 1:{ cellWidth:44 }, 2:{ cellWidth:34 }, 3:{ cellWidth:52 } } }
  );

  _p(state, 'HECHOS:', { bold: true, fontSize: 9 });
  _p(state, `Encontrándose presente el C. ${trab.nombre}, quien se desempeña como ${trab.puesto || ''}, se le hizo entrega material del AVISO DE RESCISIÓN DE LA RELACIÓN DE TRABAJO de esta misma fecha, fundado en el artículo 47, fracción ${datos.fraccion_art47 || '____'}, de la Ley Federal del Trabajo, dándole lectura íntegra a su contenido.`, { indent: 3 });

  _p(state, datos.narracion_negativa || 'Acto seguido, EL TRABAJADOR se NEGÓ a recibir el documento y a firmar el acuse correspondiente.', { indent: 3 });

  _p(state, 'MANIFESTACIÓN TEXTUAL DE EL TRABAJADOR:', { bold: true, fontSize: 9 });
  // Sin manifestación no se imprime una cita vacía entre comillas ni un
  // corchete de plantilla sin llenar: se hace constar el hecho en prosa. Esta
  // acta se acompaña al escrito del art. 47 que se presenta ante el Tribunal,
  // y un "[...]" ahí se lee como documento a medio redactar.
  if (String(datos.manifestacion_trabajador || '').trim()) {
    _p(state, `Se concede el uso de la voz a EL TRABAJADOR, quien manifiesta textualmente: "${datos.manifestacion_trabajador}"`, { indent: 3 });
  } else {
    _p(state, 'Se concede el uso de la voz a EL TRABAJADOR, quien no manifestó nada.', { indent: 3 });
  }

  _p(state, `Se hace constar que el ejemplar del aviso quedó a disposición de EL TRABAJADOR en el domicilio de la empresa, y que ${empresa.nombre} procederá a hacer del conocimiento del Tribunal Laboral competente la presente negativa, dentro de los cinco días hábiles siguientes, proporcionando el último domicilio registrado de EL TRABAJADOR, en términos del artículo 47 de la Ley Federal del Trabajo.`);

  _p(state, `No habiendo más hechos que hacer constar, se da por concluida la presente diligencia siendo las ${datos.hora_cierre || '____:____'} horas del día ${npDate(fecha)}, leyéndose íntegramente la presente acta a los que en ella intervinieron, quienes manifiestan estar conformes con su contenido y firman al margen y al calce para constancia.`);

  _gap(state, 6);
  _checkY(state, 34);
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  const colW = state.tw / 2 - 6;
  doc.line(ml, state.y + 16, ml + colW, state.y + 16);
  doc.line(ml + colW + 12, state.y + 16, ml + colW + 12 + colW, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE', ml, state.y + 20.5);
  doc.text('EL TRABAJADOR (se negó a firmar)', ml + colW + 12, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  doc.text(trab.nombre || '', ml + colW + 12, state.y + 25);
  state.y += 34;

  _bloqueTestigos(state, datos);

  return _salidaDoc(state, empresa, _nombreArchivo('acta-negativa-aviso', trab), opts);
}

// ─── C. AVISO DE RESCISIÓN AL TRIBUNAL LABORAL ───────────────────────────────
/**
 * Escrito para hacer del conocimiento del Tribunal la rescisión cuando el
 * trabajador se negó a recibir el aviso.
 *
 * PLAZO FATAL: cinco días hábiles siguientes (art. 47). Vencido, la falta de
 * aviso presume la separación injustificada.
 */
function generateAvisoTribunalArt47(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const domTrab = datos.domicilio_trabajador || trab.domicilio || '';
  if (!String(domTrab).trim()) {
    throw new Error(
      'Falta el último domicilio registrado del trabajador. El artículo 47 LFT exige ' +
      'proporcionarlo al Tribunal para que la autoridad pueda notificar el aviso en ' +
      'forma personal; sin él, el escrito no cumple su finalidad.'
    );
  }

  const fechaResc = datos.fecha_efectos || trab.fecha_baja;
  const fraccion  = String(datos.fraccion_art47 || '').trim();
  const state = _initDocLegal(
    'Aviso de rescisión al Tribunal Laboral',
    'Artículo 47 de la Ley Federal del Trabajo',
    empresa, 'ATL');

  _ciudadFecha(state, empresa.ciudad, datos.fecha_presentacion_tribunal || new Date().toISOString().slice(0,10));

  const { doc, ml } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text('C. JUEZ DEL TRIBUNAL LABORAL EN TURNO', ml, state.y); state.y += 5.5;
  doc.text('P R E S E N T E', ml, state.y); state.y += 10;

  _p(state, `${empresa.representante || '[REPRESENTANTE LEGAL]'}, en mi carácter de representante legal de ${empresa.nombre}, con Registro Federal de Contribuyentes ${empresa.rfc || '[RFC]'} y domicilio en ${empresa.domicilio || ''}, personalidad que acredito con ${datos.documento_personalidad || '[DOCUMENTO QUE ACREDITA LA PERSONALIDAD]'}, ante ese H. Tribunal comparezco y expongo:`);

  _p(state, `Que por medio del presente escrito, y con fundamento en el artículo 47 de la Ley Federal del Trabajo, vengo a hacer del conocimiento de ese H. Tribunal la RESCISIÓN DE LA RELACIÓN DE TRABAJO que mi representada sostenía con el C. ${trab.nombre}, así como la NEGATIVA de dicho trabajador a recibir el aviso correspondiente, para los efectos legales a que haya lugar.`);

  _p(state, 'DATOS DE LA RELACIÓN DE TRABAJO:', { bold: true, fontSize: 9 });
  _table(state, [['Concepto','Dato']], [
    ['Trabajador',                      trab.nombre || ''],
    ['CURP',                            trab.curp || ''],
    ['Número de Seguridad Social',      trab.nss || ''],
    ['Puesto',                          trab.puesto || ''],
    ['Fecha de ingreso',                trab.fecha_ingreso ? npDate(trab.fecha_ingreso) : ''],
    ['Fecha de la rescisión',           fechaResc ? npDate(fechaResc) : ''],
    ['Fracción del art. 47 invocada',   fraccion ? `Fracción ${fraccion}` : ''],
    ['ÚLTIMO DOMICILIO REGISTRADO',     domTrab],
  ], { columnStyles: { 0:{ cellWidth:62, fontStyle:'bold' } } });

  _p(state, `El último domicilio que mi representada tiene registrado del trabajador es el señalado en el cuadro que antecede, y se proporciona a fin de que ese H. Tribunal se sirva notificarle el aviso de rescisión en forma personal, conforme a lo dispuesto por el artículo 47 de la Ley Federal del Trabajo.`);

  _p(state, 'CAUSA DE LA RESCISIÓN:', { bold: true, fontSize: 9 });
  _p(state, datos.descripcion_circunstanciada || '[DESCRIPCIÓN CIRCUNSTANCIADA DE LOS HECHOS]', { indent: 3 });

  _p(state, 'ANEXOS:', { bold: true, fontSize: 9 });
  _p(state, '1. Copia del aviso de rescisión de la relación de trabajo.\n2. Acta circunstanciada de negativa a recibir el aviso.\n3. Documento con el que se acredita la personalidad del suscrito.', { indent: 3 });

  _p(state, 'Por lo anteriormente expuesto, a ese H. Tribunal atentamente pido se sirva:', { bold: true, fontSize: 9 });
  _p(state, `ÚNICO. Tener por presentado en tiempo y forma el aviso de rescisión a que se refiere el artículo 47 de la Ley Federal del Trabajo, y ordenar la notificación personal al trabajador en el domicilio señalado.`, { indent: 3 });

  _gap(state, 8);
  _p(state, 'PROTESTO LO NECESARIO', { bold: true, fontSize: 9 });
  _gap(state, 14);
  _checkY(state, 26);
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y, ml + 95, state.y);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text(empresa.representante || '[REPRESENTANTE LEGAL]', ml, state.y + 5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(`Representante legal de ${empresa.nombre}`, ml, state.y + 9.5);
  state.y += 20;

  // Acuse de la autoridad
  _checkY(state, 34);
  doc.setDrawColor(180,180,180); doc.setLineWidth(0.4);
  doc.setLineDash([2,2]);
  doc.rect(state.pw - state.mr - 70, state.y, 70, 28);
  doc.setLineDash([]);
  doc.setFontSize(6.8); doc.setTextColor(150,150,150);
  doc.text('Sello de recepción del Tribunal', state.pw - state.mr - 35, state.y + 15, { align:'center' });
  state.y += 34;

  return _salidaDoc(state, empresa, _nombreArchivo('aviso-tribunal-art47', trab), opts);
}

// ─── D. AVISO DE TERMINACIÓN — ART. 53 LFT ───────────────────────────────────
/**
 * Terminación por agotarse la materia del contrato. NO es una rescisión: no hay
 * conducta imputable al trabajador, y por eso este documento sí menciona el pago
 * de partes proporcionales. Nunca los arts. 49 ni 50.
 *
 * @param {Object} datos { fraccion_art53: 'III' | 'IV', ... }
 */
function generateAvisoTerminacionArt53(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const fr = String(datos.fraccion_art53 || 'III').trim().toUpperCase();
  const SUPUESTOS = {
    'III': {
      sub: 'Artículo 53 fracción III de la Ley Federal del Trabajo',
      txt: 'la conclusión de la obra o el vencimiento del término o inversión del capital, conforme a los artículos 36, 37 y 38 de la Ley Federal del Trabajo',
    },
    'IV': {
      sub: 'Artículo 53 fracción IV de la Ley Federal del Trabajo',
      txt: 'la incapacidad física o mental o inhabilidad manifiesta de EL TRABAJADOR que hace imposible la prestación del trabajo',
    },
  };
  const sup = SUPUESTOS[fr];
  if (!sup) {
    throw new Error(
      `La fracción del artículo 53 capturada ("${fr}") no corresponde a un supuesto ` +
      `de terminación documentable por aviso. Usa la fracción III (conclusión de la ` +
      `obra o vencimiento del término) o la IV (incapacidad física o mental). Si la ` +
      `separación obedece a una conducta del trabajador, el documento aplicable es el ` +
      `aviso de rescisión del artículo 47, no éste.`
    );
  }

  const fechaEfectos = datos.fecha_efectos || trab.fecha_baja;
  const state = _initDocLegal(
    'Aviso de terminación de la relación de trabajo',
    sup.sub, empresa, 'ATM');

  _ciudadFecha(state, empresa.ciudad, fechaEfectos);

  const { doc, ml } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text(`C. ${(trab.nombre || '').toUpperCase()}`, ml, state.y); state.y += 5.5;
  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(60,60,60);
  if (trab.puesto) { doc.text(`Puesto: ${trab.puesto}`, ml, state.y); state.y += 4.6; }
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text('P R E S E N T E', ml, state.y); state.y += 10;

  _p(state, `Por medio del presente, ${empresa.nombre} le comunica que la relación de trabajo que nos vincula concluye con efectos a partir del ${npDate(fechaEfectos)}, por actualizarse el supuesto previsto en el artículo 53, fracción ${fr}, de la Ley Federal del Trabajo, consistente en ${sup.txt}.`);

  if (String(datos.motivo_detalle || '').trim()) {
    _p(state, datos.motivo_detalle, { indent: 3 });
  }

  _p(state, `La presente conclusión no obedece a causa imputable a usted ni constituye sanción alguna. Quedan a su disposición, en el domicilio de la empresa, las cantidades que le corresponden por concepto de partes proporcionales de aguinaldo, vacaciones y prima vacacional generadas hasta la fecha señalada, así como la prima de antigüedad en los términos del artículo 162 de la Ley Federal del Trabajo.`);

  _p(state, `Se agradece a usted el desempeño prestado durante la vigencia de la relación de trabajo.`);

  _gap(state, 4);
  _checkY(state, 40);
  doc.setDrawColor(180,180,180); doc.setLineWidth(0.4);
  doc.setFillColor(250,250,252);
  doc.roundedRect(ml, state.y, state.tw, 32, 2, 2, 'FD');
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(50,50,50);
  doc.text('ACUSE DE RECIBO', ml + 5, state.y + 7);
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(40,40,40);
  doc.text('Recibí original del presente aviso el día ____ de ______________ de ______',
    ml + 5, state.y + 15);
  doc.setDrawColor(150,150,150);
  doc.line(ml + 5, state.y + 26, ml + 78, state.y + 26);
  doc.setFontSize(7); doc.setTextColor(90,90,90);
  doc.text('Firma de EL TRABAJADOR', ml + 5, state.y + 29.5);
  state.y += 40;

  _checkY(state, 30);
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y + 16, ml + 90, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE LEGAL', ml, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  state.y += 34;

  _bloqueTestigos(state, datos);

  return _salidaDoc(state, empresa, _nombreArchivo('aviso-terminación-art53', trab), opts);
}

/**
 * @deprecated Eliminada. Mezclaba rescisión (art. 47), terminación (art. 53) e
 * indemnización por despido injustificado (arts. 49-50) en un solo documento.
 * No se conserva un alias funcional a propósito: seguir emitiendo aquel PDF es
 * peor que fallar, porque equivale a confesar un despido injustificado.
 */
function generateAvisoRecision() {
  throw new Error(
    'El "Aviso de Rescisión" anterior fue retirado porque invocaba los artículos 49 ' +
    'y 50 de la LFT, que sólo operan cuando el patrón ya perdió el juicio, y anunciaba ' +
    'el pago de una indemnización. Usa el documento que corresponda: ' +
    'generateAvisoRescisionArt47 (causa imputable al trabajador), ' +
    'generateAvisoTerminacionArt53 (conclusión de obra, vencimiento del término o ' +
    'incapacidad), generateActaNegativaRecibirAviso o generateAvisoTribunalArt47.'
  );
}


// ─── RECIBO DE LIQUIDACIÓN / FINIQUITO — v2 ──────────────────────────────────
/**
 * @param {Object} empresa   { nombre, rfc, representante, domicilio, ciudad }
 * @param {Object} trab      { nombre, rfc, curp, nss, puesto, departamento,
 *                             fecha_ingreso, fecha_baja, salario_mensual }
 * @param {Object} result    retorno de calcLiquidacion() o calcFiniquito()
 * @param {Object} sucursal  opcional — si tiene sucursal asignada
 */
function generateRecibo(empresa, trab, result, sucursal = null) {
  empresa = resolveUbicacion(empresa, sucursal);

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 12, mr = 12;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;

  const isLiq = result.type === 'liquidacion';
  // Gratificación por terminación (migración 38): va en su propia sección, no
  // mezclada con las prestaciones de ley, para que quede claro qué se paga por
  // obligación y qué por acuerdo. Si no hay, el recibo sale sin esa sección.
  const grat       = Math.max(0, parseFloat(result.gratificacion) || 0);
  const totalPagar = result.totalPagar ?? result.total;
  const tipo  = isLiq ? 'LIQUIDACIÓN' : (grat > 0 ? 'FINIQUITO Y GRATIFICACIÓN' : 'FINIQUITO');
  const folio = `${isLiq ? 'LIQ' : 'FIN'}-${Date.now().toString().slice(-6)}`;

  const _p2   = (n) => String(n).padStart(2, '0');
  const ahora = new Date();
  const fEmision = `${_p2(ahora.getDate())}/${_p2(ahora.getMonth()+1)}/${ahora.getFullYear()} ${_p2(ahora.getHours())}:${_p2(ahora.getMinutes())}`;

  // Por debajo de esta Y está la banda del pie: leyendas, folio y las rúbricas
  // de las hojas intermedias.
  const yTope = ph - 26;

  // Cinta de continuación: la lleva cualquier hoja posterior a la primera, la
  // abra la tabla o la abra un bloque de texto. Una hoja de firmas sin folio ni
  // nombre no prueba de qué recibo es.
  const strip = () => {
    doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(..._RN_AZUL);
    doc.text(`RECIBO ${folio} — CONTINUACIÓN`, ml, 15);
    const ref = `${trab.nombre || ''}  ·  BAJA ${formatDateShort(trab.fecha_baja)}`;
    doc.setFont('Roboto','normal'); doc.setTextColor(60,60,65);
    _rnAjustarFuente(doc, ref, 120, 7.5, 5.5);
    doc.text(ref, pw - mr, 15, { align:'right' });
    doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.3);
    doc.line(ml, 17.5, pw - mr, 17.5);
  };
  const ck = (n = 20) => { if (y + n > yTope) { doc.addPage(); strip(); y = 24; } };

  // ══════════════════════════════════════════════════════════════════════
  // 1. ENCABEZADO, FRANJA Y DATOS DE LA RELACIÓN LABORAL
  // ══════════════════════════════════════════════════════════════════════
  // La zona y el importe salen del salario mínimo con que REALMENTE se calculó,
  // no de literales: el recibo se firma y antes imprimía cifras de 2025.
  const smgFrontera = (() => { try { return _smgVigente('frontera'); } catch { return null; } })();
  const smgLabel    = (smgFrontera !== null && result.smg === smgFrontera)
    ? `Frontera Norte (${fmt(result.smg)})`
    : `Área General (${fmt(result.smg)})`;
  const periodoMap = { mensual:'MENSUAL', quincenal:'QUINCENAL', semanal:'SEMANAL' };
  const periodoLbl = periodoMap[result.periodoSalario] || String(result.periodoSalario || 'MENSUAL').toUpperCase();
  const centroTrab = sucursal?.nombre || 'Matriz';
  const ciudadTrab = sucursal?.ciudad || empresa.ciudad || '';
  const anioBaja   = new Date(trab.fecha_baja + 'T00:00:00').getFullYear();

  const yReg = _rnEncabezado(doc, ml, mr, `RECIBO DE ${tipo}`, empresa, folio, fEmision);
  _rnFranja(doc, ml, mr, yReg,
    `LUGAR DE EXPEDICIÓN : ${(ciudadTrab || '—').toUpperCase()}`,
    `FECHA DE EXPEDICIÓN : ${formatDateShort(trab.fecha_baja)}`);
  let y = _rnBloqueDatos(doc, ml, mr, yReg + 12, [
    ['TRABAJADOR :',        trab.nombre],
    ['RFC :',               trab.rfc],
    ['CURP :',              trab.curp],
    ['NSS :',               trab.nss],
    ['PUESTO :',            trab.puesto],
    ['DEPARTAMENTO :',      trab.departamento],
    ['CENTRO DE TRABAJO :', centroTrab],
  ], [
    ['FEC. DE INGRESO :',   formatDateShort(trab.fecha_ingreso)],
    ['FEC. DE BAJA :',      formatDateShort(trab.fecha_baja)],
    ['ANTIGÜEDAD :',        `${result.completed} año(s)  ·  ${result.frac.toFixed(4)} en fracción`],
    [`SALARIO ${periodoLbl} :`, fmt(trab.salario_mensual || result.salario)],
    ['SALARIO DIARIO :',    fmt(result.daily)],
    ['SDI :',               fmt(result.sdi)],
    ['ZONA SMG :',          smgLabel],
    ['DÍAS LABORADOS :',    `${result.diasLaborados} (${result.diasEnAnio} en ${anioBaja})`],
  ]) + 3;

  // ══════════════════════════════════════════════════════════════════════
  // 2. TABLA DE CONCEPTOS — clave del SAT, fundamento, periodo de devengo y
  //    cálculo de cada uno. La gratificación va en la misma caja pero bajo su
  //    propio encabezado de sección: lo que se paga por obligación y lo que se
  //    paga por acuerdo tienen que poder leerse por separado.
  // ══════════════════════════════════════════════════════════════════════
  const filas = [];
  const seccion = (txt) => filas.push([{ content: txt, colSpan: 6, styles: {
    fontStyle:'bold', fontSize:7, fillColor:[240,242,247], textColor:_RN_NAVY } }]);
  const concepto = (it, claveForzada) => {
    const clave = claveForzada || _RN_CLAVE_BAJA[it.fundamento] || '038';
    filas.push([clave, clave,
      it.fundamento ? `${String(it.name).toUpperCase()}  ·  ${it.fundamento}` : String(it.name).toUpperCase(),
      it.periodo || '', it.calc || '', _rnImp(it.amount)]);
  };

  if (grat > 0) seccion('I. PRESTACIONES DE LEY (LEY FEDERAL DEL TRABAJO)');
  // Sin la arrow, forEach pasaría el índice como clave forzada.
  result.items.forEach(it => concepto(it));
  if (grat > 0) {
    filas.push([{ content:'SUBTOTAL PRESTACIONES DE LEY', colSpan:5,
                  styles:{ halign:'right', fontStyle:'bold' } },
                { content:_rnImp(result.total), styles:{ halign:'right', fontStyle:'bold' } }]);
    seccion('II. GRATIFICACIÓN POR TERMINACIÓN (POR ACUERDO DE LAS PARTES)');
    concepto({
      name: 'Gratificación por terminación de la relación laboral',
      fundamento: 'Por acuerdo de las partes — no es prestación de ley',
      periodo: '—',
      calc: result.gratificacionDias
        ? `${result.gratificacionDias} días × ${fmt(result.gratificacionBase === 'sdi' ? result.sdi : result.daily)} (${result.gratificacionBase === 'sdi' ? 'SDI' : 'salario diario'})`
        : 'Monto acordado entre las partes',
      amount: grat,
    // Clave 023 (pagos por separación): la gratificación se timbra por lo que
    // es, no por el concepto de ley al que se parezca su cálculo.
    }, '023');
  }

  const wT = 13, wC = 13, wImp = 29.9, wPer = 36, wCal = 45;
  doc.autoTable({
    startY: y,
    margin: { left:ml, right:mr, top:22, bottom:26 },
    head: [['TIPO','CLAVE','DESCRIPCIÓN Y FUNDAMENTO','PERÍODO DE DEVENGO','CÁLCULO','IMPORTE']],
    body: filas,
    styles: { font:'Roboto', fontSize:7.1, cellPadding:1.5, textColor:[30,30,30],
              lineColor:_RN_LINEA, lineWidth:0.2, valign:'middle' },
    headStyles: { font:'Roboto', fillColor:[255,255,255], textColor:[20,20,20],
                  fontStyle:'bold', fontSize:7, halign:'center',
                  lineColor:_RN_LINEA, lineWidth:0.2 },
    columnStyles: {
      0:{ cellWidth:wT, halign:'center', textColor:[90,90,95] },
      1:{ cellWidth:wC, halign:'center', textColor:[90,90,95] },
      2:{ cellWidth: tw - wT - wC - wPer - wCal - wImp },
      3:{ cellWidth:wPer, fontSize:6.6, textColor:[95,95,100] },
      4:{ cellWidth:wCal, fontSize:6.6, textColor:[95,95,100] },
      5:{ cellWidth:wImp, halign:'right', fontStyle:'bold' },
    },
    didParseCell: (data) => {
      // Los conceptos en cero se atenúan: están para que se vea que se
      // consideraron y salieron en $0, no para competir con los que sí pagan.
      if (data.section === 'body' && data.column.index === 5 && data.cell.raw === _rnImp(0)) {
        data.cell.styles.textColor = [175,175,180];
      }
    },
    didDrawPage: (data) => { if (data.pageNumber > 1) strip(); },
    theme:'grid',
  });
  y = doc.lastAutoTable.finalY + 5;

  // ══════════════════════════════════════════════════════════════════════
  // 3. IMPORTE CON LETRA Y CAJA DE TOTALES
  //    Lo que se declara recibido es el TOTAL A PAGAR (bruto): es lo que se
  //    entrega y lo que firma el trabajador. El ISR y el neto van debajo y
  //    rotulados como estimados, porque eso son mientras no se timbre.
  // ══════════════════════════════════════════════════════════════════════
  const totales = [['PRESTACIONES DE LEY :', result.total]];
  if (grat > 0) totales.push(['GRATIFICACIÓN :', grat]);
  totales.push(['TOTAL A PAGAR :', totalPagar]);
  if (result.fiscal) {
    totales.push(['- ISR ESTIMADO :', result.fiscal.isr]);
    totales.push(['NETO ESTIMADO :',  result.fiscal.neto]);
  }
  ck(totales.length * 6 + 8);
  const letras = `( ${montoEnLetras(totalPagar)} )`;
  doc.setFont('Roboto','bold'); doc.setTextColor(35,35,35);
  _rnAjustarFuente(doc, letras, 104, 8, 5.8);
  doc.text(letras, pw - mr - 82, y + 4, { align:'right' });
  y = _rnCajaTotales(doc, mr, y, totales, 'TOTAL A PAGAR :') + 8;

  // ── 3-bis. NOTA DE LA GRATIFICACIÓN ────────────────────────────────────
  if (grat > 0) {
    const notaGrat = 'Esta gratificación se otorga por libre voluntad del Patrón, por encima de las prestaciones que la Ley Federal del Trabajo establece. No constituye prestación de ley, no modifica la naturaleza de la terminación ni crea derecho adquirido alguno para casos futuros.';
    doc.setFontSize(6.8);
    const ngLines = doc.splitTextToSize(notaGrat, tw);
    ck(ngLines.length * 3 + 9);
    doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
    doc.text('SOBRE LA GRATIFICACIÓN', ml, y); y += 3.6;
    doc.setFont('Roboto','normal'); doc.setFontSize(6.8); doc.setTextColor(75,75,80);
    doc.text(ngLines, ml, y);
    y += ngLines.length * 2.9 + 7;
  }

  // ══════════════════════════════════════════════════════════════════════
  // 4. DESGLOSE FISCAL ESTIMADO (cuando el módulo lo calculó)
  // ══════════════════════════════════════════════════════════════════════
  if (result.fiscal && result.fiscal.conceptos?.length) {
    ck(result.fiscal.conceptos.length * 6 + 30);
    doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
    doc.text('DESGLOSE FISCAL ESTIMADO (ISR)', ml, y); y += 2.5;

    doc.autoTable({
      startY: y, margin: { left:ml, right:mr, top:22, bottom:26 },
      head: [['CONCEPTO','IMPORTE','EXENTO','GRAVADO','ISR ESTIMADO']],
      body: result.fiscal.conceptos.map(c =>
        [c.name, _rnImp(c.monto), _rnImp(c.exento), _rnImp(c.gravado), _rnImp(c.isr)]),
      // El pie suma cada columna. Antes ponía el NETO bajo el encabezado
      // "ISR est.": dos cifras distintas leídas como una sola. El neto ya está
      // rotulado como tal en la caja de totales.
      foot: [['TOTALES', _rnImp(result.fiscal.bruto), _rnImp(result.fiscal.exentoTotal),
              _rnImp(result.fiscal.gravadoTotal), _rnImp(result.fiscal.isr)]],
      styles: { font:'Roboto', fontSize:7.1, cellPadding:1.5, textColor:[30,30,30],
                lineColor:_RN_LINEA, lineWidth:0.2 },
      headStyles: { font:'Roboto', fillColor:[255,255,255], textColor:[20,20,20],
                    fontStyle:'bold', fontSize:7, halign:'center',
                    lineColor:_RN_LINEA, lineWidth:0.2 },
      footStyles: { font:'Roboto', fillColor:[240,242,247], textColor:[20,20,20],
                    fontStyle:'bold', fontSize:7.1, halign:'right',
                    lineColor:_RN_LINEA, lineWidth:0.2 },
      columnStyles: { 0:{ cellWidth: tw - 4*29 },
                      1:{ cellWidth:29, halign:'right' }, 2:{ cellWidth:29, halign:'right' },
                      3:{ cellWidth:29, halign:'right' }, 4:{ cellWidth:29, halign:'right' } },
      didDrawPage: (data) => { if (data.pageNumber > 1) strip(); },
      theme:'grid',
    });
    y = doc.lastAutoTable.finalY + 4;

    const notaISR = `Estimación informativa: exención de 90 UMA por año de servicio sobre indemnizaciones, prima de antigüedad y gratificación (Art. 93 fr. XIII LISR, ${result.fiscal.aniosServicio} año(s) reconocido(s)); 30 UMA de aguinaldo y 15 UMA de prima vacacional (fr. XIV). El cálculo definitivo y su timbrado los determina el contador de la empresa.`;
    doc.setFontSize(6.8);
    const niLines = doc.splitTextToSize(notaISR, tw);
    ck(niLines.length * 3 + 6);
    doc.setFont('Roboto','normal'); doc.setFontSize(6.8); doc.setTextColor(95,95,100);
    doc.text(niLines, ml, y);
    y += niLines.length * 2.9 + 7;
  }

  // ══════════════════════════════════════════════════════════════════════
  // 5. RECUADRO ISR — conceptos indemnizatorios (indemnización constitucional,
  // 20 días por año y/o prima de antigüedad), en finiquito o en liquidación.
  // Se omite si arriba ya se imprimió el desglose fiscal completo por concepto
  // (result.fiscal): repetir una estimación simplificada encima sería
  // redundante y podría leerse como una segunda cifra distinta.
  // ══════════════════════════════════════════════════════════════════════
  const montoIndemnizatorio = result.items
    .filter(it => it.tratoFiscal && it.tratoFiscal.startsWith('Exento'))
    .reduce((s, it) => s + it.amount, 0);
  if (montoIndemnizatorio > 0 && !result.fiscal) {
    // Art. 93 fr. XIII LISR — la exención equivale a 90 veces la UMA (no el
    // salario mínimo: desde el desindexamiento de 2016 el SM dejó de ser unidad
    // de referencia fiscal) por cada año de servicio, y toda fracción mayor a
    // seis meses se computa como año completo.
    const uma            = _umaVigente();
    const anioUma        = new Date().getFullYear();
    const aniosComputables = result.frac - result.completed > 0.5
      ? result.completed + 1
      : result.completed;
    const aniosExencion  = Math.max(aniosComputables, 1);
    const topeExencion   = 90 * uma * aniosExencion;
    const montoExento    = Math.min(montoIndemnizatorio, topeExencion);
    const isrTxt = `Los pagos por concepto de indemnización, prima de antigüedad y retiro pueden estar exentos de ISR hasta por el equivalente a 90 veces la UMA por cada año de servicio, computándose como año completo toda fracción mayor a seis meses. De los ${fmt(montoIndemnizatorio)} pagados por estos conceptos en el presente recibo, la exención estimada es de ${fmt(montoExento)} (tope: ${aniosExencion} año(s) computable(s) × 90 × ${fmt(uma)} UMA diaria vigente ${anioUma}). El excedente, si lo hubiere, está sujeto a retención de ISR. Consulte a su contador para el cálculo definitivo antes de efectuar el pago.`;
    doc.setFontSize(6.8);
    const isrLines = doc.splitTextToSize(isrTxt, tw - 8);
    const isrH = isrLines.length * 2.9 + 10;
    ck(isrH + 6);
    doc.setFillColor(255, 250, 235); doc.setDrawColor(..._RN_AZUL); doc.setLineWidth(0.3);
    doc.rect(ml, y, tw, isrH, 'FD');
    doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
    doc.text('NOTA FISCAL — ART. 93 FRACC. XIII LISR', ml + 4, y + 4.5);
    doc.setFont('Roboto','normal'); doc.setFontSize(6.8); doc.setTextColor(80,72,50);
    doc.text(isrLines, ml + 4, y + 8.5);
    y += isrH + 7;
  }

  // ══════════════════════════════════════════════════════════════════════
  // 6. DECLARACIÓN LEGAL
  //
  // El recibo acredita el PAGO de los conceptos desglosados en la tabla; no
  // es un finiquito "total y absoluto" ni una renuncia a reclamar conceptos
  // NO incluidos aquí (esa renuncia sería nula de pleno derecho: Art. 5o.
  // fracc. XIII LFT). Citar los Arts. 50, 76, 80, 87 y 162 en la declaración
  // — como hacía la versión anterior — no aporta nada (esos artículos ya
  // fundamentan cada concepto en la tabla) y en el caso del Art. 50 sugiere
  // indebidamente que el trabajador declara aceptar una indemnización
  // constitucional también en el FINIQUITO, donde no existe tal concepto.
  // Si las partes quieren cerrar el asunto con efecto de cosa juzgada, el
  // vehículo correcto es el Convenio de Terminación ratificado ante el
  // Centro de Conciliación (Art. 33 LFT), no esta declaración de pago.
  // ══════════════════════════════════════════════════════════════════════
  const ciudad      = empresa.ciudad || '[CIUDAD]';
  const fechaBaja   = npDate(trab.fecha_baja);
  const totalFmt    = fmt(totalPagar);
  // Importe en letra con centavos (montoEnLetras ya redondea antes de partir,
  // para que un 99.995 no produzca un "100/100" de tres dígitos).
  const totalLetras = montoEnLetras(totalPagar);

  // La declaración se fecha el día en que SE PAGA, no el de la baja. El pago
  // suele ocurrir días después, y la versión anterior fechaba ambas cosas el
  // día de la baja: el recibo afirmaba que el trabajador recibió el dinero en
  // una fecha en la que todavía no lo había recibido. Cuando no se captura la
  // fecha de pago se dejan puntos suspensivos para llenarlos al firmar, en vez
  // de estampar una fecha que puede no ser cierta. generateConvenioTerminacion
  // ya distinguía fecha_efectos de fecha_pago; esto lo alinea.
  const fechaPagoRecibo = result.fechaPago || trab.fecha_pago_finiquito || null;
  const fechaDecl = fechaPagoRecibo
    ? npDate(fechaPagoRecibo)
    : '_____ de _________________ de _______';

  const declTxt = (grat > 0
    ? `En ${ciudad}, a ${fechaDecl}, el C. ${trab.nombre}, con RFC ${trab.rfc||'N/A'}, declara haber recibido de ${empresa.nombre} la cantidad total de ${totalFmt} (${totalLetras}), integrada por ${fmt(result.total)} por concepto de ${isLiq ? 'liquidación' : 'finiquito'} y ${fmt(grat)} por concepto de gratificación otorgada por acuerdo de las partes, correspondientes a las prestaciones y conceptos generados durante la relación de trabajo que concluyó el ${fechaBaja}.`
    : `En ${ciudad}, a ${fechaDecl}, el C. ${trab.nombre}, con RFC ${trab.rfc||'N/A'}, declara haber recibido de ${empresa.nombre} la cantidad de ${totalFmt} (${totalLetras}) por los conceptos desglosados en el presente recibo, correspondientes a las prestaciones generadas durante la relación de trabajo que concluyó el ${fechaBaja}.`)
    + ` El presente documento acredita el pago de los conceptos que en él se detallan. No constituye renuncia de derechos, la cual sería nula en términos del artículo 5o. fracción XIII de la Ley Federal del Trabajo.`;

  doc.setFontSize(7.4);
  const dLines = doc.splitTextToSize(declTxt, tw);
  // La declaración y las firmas se reservan juntas: si se parten, la última
  // hoja queda sólo con las rúbricas —sin decir qué se firma— y el trabajador
  // acaba firmando una hoja que por sí sola no dice nada.
  ck(3.8 + dLines.length * 3.05 + 34);
  doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
  doc.text('DECLARACIÓN DEL TRABAJADOR', ml, y); y += 3.8;
  doc.setFont('Roboto','normal'); doc.setFontSize(7.4); doc.setTextColor(45,45,50);
  doc.text(dLines, ml, y);
  y += dLines.length * 3.05 + 10;

  // ══════════════════════════════════════════════════════════════════════
  // 7. FIRMAS (3 bloques: Patrón | Trabajador | Testigo)
  // ══════════════════════════════════════════════════════════════════════
  // Si sobra hoja, las firmas se bajan al pie en vez de quedar flotando a
  // media página: un documento que se firma se lee mejor con la rúbrica al
  // final de la hoja, y así no parece que falta contenido debajo.
  if (y < yTope - 28) y = yTope - 28;
  const sigW = tw / 3 - 8;
  const c1 = ml + 2, c2 = ml + 2 + sigW + 12, c3 = pw - mr - 2 - sigW;
  doc.setDrawColor(120,120,125); doc.setLineWidth(0.3);
  [c1, c2, c3].forEach(cx => doc.line(cx, y + 12, cx + sigW, y + 12));

  doc.setFont('Roboto','bold'); doc.setFontSize(7.2); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REP. LEGAL', c1 + sigW/2, y + 16, { align:'center' });
  doc.text('EL TRABAJADOR',          c2 + sigW/2, y + 16, { align:'center' });
  doc.text('TESTIGO',                c3 + sigW/2, y + 16, { align:'center' });

  doc.setFont('Roboto','normal'); doc.setTextColor(85,85,90);
  const pieFirma = (txt, cx, dy) => {
    if (!txt) return;
    _rnAjustarFuente(doc, txt, sigW, 7, 5.5);
    doc.text(txt, cx + sigW/2, y + dy, { align:'center' });
  };
  pieFirma(empresa.nombre,        c1, 20);
  pieFirma(empresa.representante, c1, 23.6);
  pieFirma(trab.nombre,           c2, 20);
  pieFirma(trab.rfc ? `RFC: ${trab.rfc}` : '', c2, 23.6);

  // ══════════════════════════════════════════════════════════════════════
  // 8. PIE DE PÁGINA EN TODAS LAS HOJAS
  // ══════════════════════════════════════════════════════════════════════
  _rnPieRecibo(doc, ml, mr, folio, empresa.nombre, {
    leyenda: `Comprobante interno de pago de ${isLiq ? 'liquidación' : 'finiquito'} — pendiente de timbrado CFDI`,
  });

  // El `||` ligaba más flojo que el .replace, así que el nombre entraba crudo
  // y el archivo salía con espacios y acentos.
  const slug = String(trab.nombre || '').trim().replace(/\s+/g, '-').toLowerCase() || 'trabajador';
  doc.save(`recibo-${isLiq ? 'liquidacion' : 'finiquito'}-${slug}.pdf`);
}

// ─── CONVENIO DE TERMINACIÓN — ART. 33 LFT ───────────────────────────────────
/**
 * El recibo de finiquito/liquidación (generateRecibo) acredita el PAGO; no
 * cierra el asunto con efecto de cosa juzgada porque un documento firmado
 * sólo por las partes puede ser impugnado en cuanto contenga renuncia de
 * derechos (Art. 33, párrafo tercero, LFT). Este convenio es el instrumento
 * que sí lo hace: contiene la "relación circunstanciada de los hechos que lo
 * motiven y de los derechos comprendidos en él" que exige el Art. 33, párrafo
 * segundo, LFT, para poder ser RATIFICADO ante el Centro de Conciliación —
 * momento en el que adquiere el efecto de cosa juzgada que el recibo, por sí
 * solo, no tiene.
 *
 * @param {Object} datos
 * @param {'injustificada'|'renuncia'|'justificada'} datos.motivo
 * @param {string} [datos.fraccion_art47]        Obligatoria si motivo === 'justificada'
 * @param {string} [datos.fecha_aviso]            Fecha del aviso de rescisión ya emitido
 * @param {string} [datos.fecha_efectos]          Default: trab.fecha_baja
 * @param {string} [datos.forma_pago]
 * @param {string} [datos.fecha_pago]             Default: fecha_efectos
 * @param {string} [datos.representante_documento] Poder con el que se ostenta el representante
 * @param {string} [datos.trabajador_identificacion]
 * @param {string} [datos.testigo1_nombre|_ine|_domicilio]
 * @param {string} [datos.testigo2_nombre|_ine|_domicilio]
 */
function generateConvenioTerminacion(empresa, trab, result, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const motivo = String(datos.motivo || '').trim();
  if (!['injustificada','renuncia','justificada'].includes(motivo)) {
    throw new Error(
      'Falta indicar el motivo de la terminación (injustificada, renuncia o ' +
      'justificada) para redactar la cláusula PRIMERA del convenio: el fundamento ' +
      'legal de la terminación cambia según el motivo y no puede aproximarse.'
    );
  }
  if (motivo === 'justificada' && !String(datos.fraccion_art47 || '').trim()) {
    throw new Error(
      'Falta la fracción del artículo 47 LFT invocada en el aviso de rescisión. ' +
      'El convenio debe referirse a la misma causa ya notificada al trabajador.'
    );
  }

  const fechaEfectos = datos.fecha_efectos || trab.fecha_baja;
  const fechaPago     = datos.fecha_pago || fechaEfectos;

  const state = _initDocLegal(
    'Convenio de Terminación de la Relación de Trabajo',
    'Para ratificación ante el Centro de Conciliación — Artículo 33 de la Ley Federal del Trabajo',
    empresa, 'CVT');

  _ciudadFecha(state, empresa.ciudad, fechaEfectos);

  // ── COMPARECIENTES ──────────────────────────────────────────────────────
  const { doc, ml, tw } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  doc.text('COMPARECIENTES', ml, state.y); state.y += 7;
  _p(state, `EL PATRÓN: ${empresa.nombre}, representada en este acto por ${empresa.representante || '_______________________________'}.`, { indent: 3 });
  _p(state, `EL TRABAJADOR: ${trab.nombre}${trab.rfc ? `, RFC ${trab.rfc}` : ''}${trab.curp ? `, CURP ${trab.curp}` : ''}.`, { indent: 3 });
  _gap(state, 2);

  // ── DECLARACIONES — relación circunstanciada que exige el Art. 33 LFT ──
  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  doc.text('DECLARACIONES', ml, state.y); state.y += 7;

  _p(state, 'I. DECLARA "EL PATRÓN":', { bold: true, fontSize: 9 });
  _p(state, `Que es la parte patronal de la relación de trabajo que por este medio se da por terminada, con Registro Federal de Contribuyentes ${empresa.rfc || 'N/A'} y domicilio en ${empresa.domicilio || '[DOMICILIO]'}, y que para efectos de este acto se encuentra representada por ${empresa.representante || '_______________________________'}, según consta en ${datos.representante_documento || '_______________________________'}.`, { indent: 3 });

  const periodoMap = { mensual:'mensual', quincenal:'quincenal', semanal:'semanal' };
  const periodoLbl = periodoMap[result?.periodoSalario] || 'mensual';
  const centroTrabajo = sucursal?.nombre ? `${sucursal.nombre} (${empresa.ciudad})` : `Matriz (${empresa.ciudad})`;
  const jornadaTexto = (trab.hora_inicio && trab.hora_fin && Array.isArray(trab.dias_semana) && trab.dias_semana.length)
    ? `de ${trab.hora_inicio} a ${trab.hora_fin} horas, los días ${trab.dias_semana.join(', ')}${trab.dia_descanso ? `, con descanso semanal el ${trab.dia_descanso}` : ''}`
    : 'la pactada en su contrato individual de trabajo';

  _p(state, 'II. DECLARA "EL TRABAJADOR":', { bold: true, fontSize: 9 });
  _p(state, `Que prestó sus servicios personales subordinados a favor de EL PATRÓN desde el ${npDate(trab.fecha_ingreso)} hasta el ${npDate(fechaEfectos)}, desempeñando el puesto de ${trab.puesto || '_______________'}, con un salario ${periodoLbl} de ${fmt(result?.salario || 0)}${result?.sdi ? ` y un Salario Diario Integrado de ${fmt(result.sdi)}` : ''}, dentro de una jornada ${jornadaTexto}, en el centro de trabajo ubicado en ${centroTrabajo}. Que se identifica con ${datos.trabajador_identificacion || '_______________________________'}.`, { indent: 3 });

  _p(state, 'III. DECLARAN AMBAS PARTES:', { bold: true, fontSize: 9 });
  _p(state, 'Que es su voluntad dar por terminada la relación de trabajo en los términos precisados en la cláusula PRIMERA siguiente, sujetarse a las demás cláusulas de este convenio, y solicitar su ratificación ante el Centro de Conciliación competente, en términos del artículo 33 de la Ley Federal del Trabajo.', { indent: 3 });
  _gap(state, 3);

  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  _checkY(state, 12);
  doc.text('CLAUSULAS', ml, state.y); state.y += 8;

  // ── PRIMERA — motivo y fecha, redactado según lo que realmente ocurrió ──
  const textosMotivo = {
    injustificada: `Las partes convienen en dar por terminada la relación de trabajo que las vinculó, por decisión unilateral de EL PATRÓN y sin que medie causa imputable a EL TRABAJADOR, en los términos del artículo 50 de la Ley Federal del Trabajo, con efectos a partir del ${npDate(fechaEfectos)}.`,
    renuncia: `Las partes convienen en dar por terminada la relación de trabajo que las vinculó por mutuo consentimiento, en términos del artículo 53, fracción I, de la Ley Federal del Trabajo, en virtud de que EL TRABAJADOR manifestó su voluntad de separarse del empleo y EL PATRÓN la acepta, con efectos a partir del ${npDate(fechaEfectos)}.`,
    justificada: `Las partes reconocen que la relación de trabajo concluyó por rescisión sin responsabilidad para EL PATRÓN, con fundamento en el artículo 47, fracción ${String(datos.fraccion_art47)}, de la Ley Federal del Trabajo${datos.fecha_aviso ? `, conforme al aviso de rescisión de fecha ${npDate(datos.fecha_aviso)}` : ''}, con efectos a partir del ${npDate(fechaEfectos)}. El presente convenio no modifica ni sustituye la causa de la rescisión ya notificada; tiene por único objeto dejar constancia de los montos que se cubren a EL TRABAJADOR y solicitar la ratificación de este instrumento.`,
  };
  _hOrdinal(state, 'PRIMERA', 'Terminación de la relación de trabajo');
  _p(state, textosMotivo[motivo]);

  // ── SEGUNDA — tabla de conceptos, con $0 incluidos para dejar constancia ──
  _hOrdinal(state, 'SEGUNDA', 'Monto y conceptos');
  _p(state, 'Como consecuencia de la terminación de la relación de trabajo, EL PATRÓN cubre a EL TRABAJADOR las prestaciones que se detallan a continuación, incluyendo aquellos conceptos que no generaron importe, a efecto de dejar constancia de que fueron revisados:');
  const items = Array.isArray(result?.items) ? result.items : [];
  _table(state,
    [['Concepto', 'Fundamento', 'Periodo', 'Importe']],
    items.map(it => [it.name, it.fundamento || '', it.periodo || '', fmt(it.amount)]),
    {
      foot: [['', '', 'TOTAL', fmt(result?.total || 0)]],
      footStyles: { fillColor:[15,36,56], textColor:[21,128,61], fontStyle:'bold', fontSize:9.5 },
      columnStyles: { 0:{cellWidth:48,fontStyle:'bold'}, 1:{cellWidth:34,fontSize:7.3}, 2:{cellWidth:44,fontSize:7.3}, 3:{cellWidth:26,halign:'right',fontStyle:'bold'} },
    }
  );

  // ── TERCERA — forma y fecha de pago ─────────────────────────────────────
  _hOrdinal(state, 'TERCERA', 'Forma y fecha de pago');
  _p(state, `El pago de la cantidad señalada en la cláusula anterior se realiza mediante ${datos.forma_pago || '_______________________________'}, con fecha ${npDate(fechaPago)}.`);

  // ── CUARTA — voluntariedad y alcance de la renuncia (limitado, Art. 33) ──
  _hOrdinal(state, 'CUARTA', 'Voluntariedad y alcance');
  _p(state, 'Ambas partes manifiestan que el contenido del presente convenio les fue leído y explicado en su totalidad, que lo celebran libres de dolo, mala fe, violencia o cualquier otro vicio del consentimiento, y que comprenden su alcance. El presente convenio comprende única y exclusivamente los conceptos y montos detallados en la cláusula SEGUNDA; no implica renuncia de EL TRABAJADOR a derechos, prestaciones o acciones distintas de las aquí expresamente comprendidas, en términos del artículo 33 de la Ley Federal del Trabajo.');

  // ── QUINTA — solicitud de ratificación ──────────────────────────────────
  _hOrdinal(state, 'QUINTA', 'Ratificación ante el Centro de Conciliación');
  _p(state, 'Las partes solicitan expresamente que el presente convenio sea ratificado ante el Centro de Conciliación competente, a elección de EL TRABAJADOR entre el correspondiente al lugar de celebración del contrato, al domicilio de cualquiera de las partes o al lugar de prestación de los servicios, en términos del artículo 700, fracción II, de la Ley Federal del Trabajo, a efecto de que este convenio surta los efectos de cosa juzgada previstos en el artículo 33, párrafo segundo, de la misma Ley.');

  // ── Espacio reservado para el Centro de Conciliación ────────────────────
  _recuadro(state, 'PARA USO EXCLUSIVO DEL CENTRO DE CONCILIACIÓN O TRIBUNAL — Sello, número de expediente, fecha de ratificación y firma del funcionario que ratifica:');
  _gap(state, 14);

  // ── FIRMAS ───────────────────────────────────────────────────────────────
  _checkY(state, 40);
  const sigW = tw / 2 - 8;
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y + 16, ml + sigW, state.y + 16);
  doc.line(ml + sigW + 16, state.y + 16, ml + sigW + 16 + sigW, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE LEGAL', ml, state.y + 20.5);
  doc.text('EL TRABAJADOR', ml + sigW + 16, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  doc.text(trab.nombre, ml + sigW + 16, state.y + 25);
  state.y += 34;

  _bloqueTestigos(state, datos);

  return _salidaDoc(state, empresa, _nombreArchivo('convenio-terminación', trab), opts);
}

// ═══════════════════════════════════════════════════════════════════════════
//  PERIODO A PRUEBA — COMISIÓN MIXTA DE PRODUCTIVIDAD (Arts. 39-A y 39-B LFT)
//
//  Los arts. 39-A y 39-B condicionan la terminación al término del periodo a
//  prueba o de la capacitación inicial a que se haga "a juicio del patrón,
//  tomando en cuenta la opinión de la Comisión Mixta de Productividad,
//  Capacitación y Adiestramiento". Terminar sin esa opinión deja la
//  terminación sin el soporte que la ley exige, y en juicio se traduce en
//  despido injustificado.
//
//  Los tres documentos se emiten en este orden y cada uno se apoya en el
//  anterior — un dictamen fechado DESPUÉS de la notificación de terminación
//  evidencia que la opinión se fabricó para justificar una decisión ya tomada:
//    1. Acta de sesión de la Comisión Mixta ..... emite la opinión
//    2. Dictamen del periodo a prueba .......... la recoge y resuelve
//    3. Notificación de no acreditación ........ comunica al trabajador
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Acta de la sesión en que la Comisión Mixta emite su opinión.
 * @param {Object} datos { fecha_sesion, hora_inicio, hora_cierre, lugar,
 *   trabajador_nombre, trabajador_puesto, tipo_periodo, opinion,
 *   representantes_patron[], representantes_trabajadores[] }
 */
function generateActaComisionMixtaProductividad(empresa, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  if (!String(datos.opinion || '').trim()) {
    throw new Error(
      'Falta la opinión de la Comisión Mixta de Productividad, Capacitación y ' +
      'Adiestramiento. Los artículos 39-A y 39-B LFT condicionan la terminación al ' +
      'término del periodo a que se tome en cuenta esa opinión: un acta sin ella no ' +
      'sirve para sostener la terminación.'
    );
  }
  const repP = Array.isArray(datos.representantes_patron) ? datos.representantes_patron.filter(Boolean) : [];
  const repT = Array.isArray(datos.representantes_trabajadores) ? datos.representantes_trabajadores.filter(Boolean) : [];
  if (!repP.length || !repT.length) {
    throw new Error(
      'La Comisión Mixta debe integrarse con representantes de AMBAS partes: ' +
      'captura al menos un representante del patrón y uno de los trabajadores. ' +
      'Una comisión integrada sólo por la empresa no es mixta y su opinión no ' +
      'cumple lo previsto en los artículos 39-A y 39-B LFT.'
    );
  }

  const fecha = datos.fecha_sesion || new Date().toISOString().slice(0, 10);
  const tipoPeriodo = datos.tipo_periodo === 'capacitacion'
    ? { etiqueta: 'capacitación inicial', articulo: '39-B' }
    : { etiqueta: 'periodo a prueba',     articulo: '39-A' };

  const state = _initDocLegal(
    'Acta de la Comisión Mixta de Productividad, Capacitación y Adiestramiento',
    `Opinión prevista en el artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo`,
    empresa, 'ACM');

  _ciudadFecha(state, empresa.ciudad, fecha);

  const { doc, ml } = state;
  _p(state, `En ${datos.lugar || empresa.domicilio || empresa.ciudad}, siendo las ${datos.hora_inicio || '____:____'} horas del ${npDate(fecha)}, se reunieron los integrantes de la Comisión Mixta de Productividad, Capacitación y Adiestramiento de ${empresa.nombre}, para emitir la opinión a que se refiere el artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo respecto del ${tipoPeriodo.etiqueta} del C. ${datos.trabajador_nombre || '_______________________________'}, quien desempeña el puesto de ${datos.trabajador_puesto || '_______________'}.`);

  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  _checkY(state, 12);
  doc.text('INTEGRANTES PRESENTES', ml, state.y); state.y += 7;
  _table(state,
    [['Representación', 'Nombre']],
    [
      ...repP.map(r => ['Del patrón', r]),
      ...repT.map(r => ['De los trabajadores', r]),
    ],
    { columnStyles: { 0:{ cellWidth:52, fontStyle:'bold' } } }
  );

  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(21,128,61);
  _checkY(state, 12);
  doc.text('OPINIÓN DE LA COMISIÓN', ml, state.y); state.y += 7;
  _p(state, datos.opinion, { indent: 3 });

  _p(state, `No habiendo más asuntos que tratar, se da por concluida la presente sesión siendo las ${datos.hora_cierre || '____:____'} horas del ${npDate(fecha)}, firmando al calce quienes en ella intervinieron.`);

  // Firmas de todos los integrantes, en dos columnas
  _gap(state, 6);
  _checkY(state, 30);
  const colW = state.tw / 2 - 8;
  const todos = [...repP.map(r => ['Representante del patrón', r]), ...repT.map(r => ['Representante de los trabajadores', r])];
  todos.forEach(([rotulo, nombre], i) => {
    const x = ml + (i % 2) * (colW + 16);
    if (i % 2 === 0) _checkY(state, 26);
    doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
    doc.line(x, state.y + 14, x + colW, state.y + 14);
    doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(30,30,30);
    doc.text(rotulo, x, state.y + 18);
    doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
    doc.text(nombre, x, state.y + 22);
    if (i % 2 === 1 || i === todos.length - 1) state.y += 28;
  });

  return _salidaDoc(state, empresa,
    _nombreArchivo('acta-comisión-mixta', { nombre: datos.trabajador_nombre || 'sesión' }), opts);
}

/**
 * Dictamen del patrón que recoge la opinión de la Comisión Mixta y resuelve.
 * Debe emitirse ANTES de notificar la terminación al trabajador.
 * @param {Object} datos { tipo_periodo, fecha_dictamen, fecha_inicio_periodo,
 *   fecha_fin_periodo, fecha_acta_comision, opinion_comision, resultado,
 *   requisitos_evaluados, fundamentación }
 */
function generateDictamenPeriodoPrueba(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  if (!String(datos.opinion_comision || '').trim()) {
    throw new Error(
      'El dictamen debe recoger la opinión de la Comisión Mixta de Productividad, ' +
      'Capacitación y Adiestramiento (Arts. 39-A y 39-B LFT). Genera primero el acta ' +
      'de la sesión de la Comisión y captura aquí su opinión.'
    );
  }
  if (!String(datos.fundamentacion || '').trim()) {
    throw new Error(
      'Falta la fundamentación del dictamen: qué requisitos y conocimientos ' +
      'necesarios para el puesto no se acreditaron y con qué elementos se evaluó. ' +
      'Un dictamen sin motivos es una decisión sin sustento.'
    );
  }

  const tipoPeriodo = datos.tipo_periodo === 'capacitacion'
    ? { etiqueta: 'capacitación inicial', articulo: '39-B', verbo: 'acreditar competencia' }
    : { etiqueta: 'periodo a prueba',     articulo: '39-A', verbo: 'acreditar que satisface los requisitos y conocimientos necesarios para desarrollar las labores' };
  const fecha    = datos.fecha_dictamen || new Date().toISOString().slice(0, 10);
  const acredita = datos.resultado === 'acredita';

  const state = _initDocLegal(
    `Dictamen del ${tipoPeriodo.etiqueta}`,
    `Artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo`,
    empresa, 'DIC');

  _ciudadFecha(state, empresa.ciudad, fecha);

  _p(state, `${empresa.nombre}, por conducto de ${empresa.representante || '_______________________________'}, emite el presente dictamen respecto del ${tipoPeriodo.etiqueta} del C. ${trab.nombre}, quien desempeña el puesto de ${trab.puesto || '_______________'}, comprendido del ${datos.fecha_inicio_periodo ? npDate(datos.fecha_inicio_periodo) : '____________'} al ${datos.fecha_fin_periodo ? npDate(datos.fecha_fin_periodo) : '____________'}.`);

  _hSeccion(state, 'I. Requisitos y conocimientos evaluados');
  _p(state, datos.requisitos_evaluados || 'Los inherentes al puesto conforme al contrato individual de trabajo.', { indent: 3 });

  _hSeccion(state, 'II. Opinión de la Comisión Mixta de Productividad, Capacitación y Adiestramiento');
  _p(state, `Recabada en sesión de fecha ${datos.fecha_acta_comision ? npDate(datos.fecha_acta_comision) : '____________'}, en los siguientes términos:`, { indent: 3 });
  _p(state, `"${datos.opinion_comision}"`, { indent: 6 });

  _hSeccion(state, 'III. Fundamentación y motivación');
  _p(state, datos.fundamentacion, { indent: 3 });

  _hSeccion(state, 'IV. Resolución');
  _p(state, acredita
    ? `Tomando en cuenta la opinión de la Comisión Mixta de Productividad, Capacitación y Adiestramiento y la naturaleza de la categoría o puesto, se resuelve que EL TRABAJADOR SÍ ACREDITÓ ${tipoPeriodo.verbo.toUpperCase()}, por lo que la relación de trabajo continua por tiempo indeterminado, computándose la antigüedad desde el inicio del periodo (Art. 39-E LFT).`
    : `Tomando en cuenta la opinión de la Comisión Mixta de Productividad, Capacitación y Adiestramiento y la naturaleza de la categoría o puesto, se resuelve que EL TRABAJADOR NO ACREDITÓ ${tipoPeriodo.verbo.toUpperCase()}, por lo que se dará por terminada la relación de trabajo sin responsabilidad para EL PATRÓN, en términos del artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo. Esta resolución se notificará por escrito a EL TRABAJADOR.`);

  _gap(state, 8);
  _checkY(state, 30);
  const { doc, ml } = state;
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y + 16, ml + 90, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE LEGAL', ml, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  state.y += 32;

  return _salidaDoc(state, empresa, _nombreArchivo('dictamen-periodo-prueba', trab), opts);
}

/**
 * Notificación al trabajador de que no acreditó el periodo. Se apoya en el
 * dictamen, cuya fecha debe ser anterior o igual a la de esta notificación.
 * @param {Object} datos { tipo_periodo, fecha_dictamen, fecha_efectos, fecha_fin_periodo }
 */
function generateNotificacionNoAcreditacionPrueba(empresa, trab, datos = {}, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  if (!datos.fecha_dictamen) {
    throw new Error(
      'Falta la fecha del dictamen que sustenta esta notificación. Genera primero el ' +
      'Dictamen del periodo a prueba: la notificación debe apoyarse en él, no al revés.'
    );
  }
  const fechaEfectos = datos.fecha_efectos || trab.fecha_baja || new Date().toISOString().slice(0, 10);
  // Un dictamen firmado después de notificar la terminación evidencia que la
  // opinión de la Comisión se recabó para justificar una decisión ya tomada.
  if (String(datos.fecha_dictamen) > String(fechaEfectos)) {
    throw new Error(
      `El dictamen (${datos.fecha_dictamen}) es posterior a la fecha de efectos de la ` +
      `terminación (${fechaEfectos}). El dictamen y la opinión de la Comisión Mixta deben ` +
      `preceder a la terminación: fechados después, evidencian que se recabaron para ` +
      `justificar una decisión ya tomada.`
    );
  }

  const tipoPeriodo = datos.tipo_periodo === 'capacitacion'
    ? { etiqueta: 'capacitación inicial', articulo: '39-B' }
    : { etiqueta: 'periodo a prueba',     articulo: '39-A' };

  const state = _initDocLegal(
    `Notificación de terminación al concluir el ${tipoPeriodo.etiqueta}`,
    `Artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo`,
    empresa, 'NNA');

  _ciudadFecha(state, empresa.ciudad, fechaEfectos);

  const { doc, ml } = state;
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text(`C. ${(trab.nombre || '').toUpperCase()}`, ml, state.y); state.y += 5.5;
  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(60,60,60);
  if (trab.puesto) { doc.text(`Puesto: ${trab.puesto}`, ml, state.y); state.y += 4.6; }
  doc.setFont('Roboto','bold'); doc.setFontSize(10); doc.setTextColor(20,20,20);
  doc.text('P R E S E N T E', ml, state.y); state.y += 10;

  _p(state, `Por medio del presente se le comunica que, concluido el ${tipoPeriodo.etiqueta} pactado en su contrato individual de trabajo${datos.fecha_fin_periodo ? `, el ${npDate(datos.fecha_fin_periodo)}` : ''}, y tomando en cuenta la opinión de la Comisión Mixta de Productividad, Capacitación y Adiestramiento así como la naturaleza de la categoría o puesto, ${empresa.nombre} ha determinado que no se acreditaron los requisitos y conocimientos necesarios para desarrollar las labores contratadas, según consta en el dictamen de fecha ${npDate(datos.fecha_dictamen)}, del que se le entrega copia.`);

  _p(state, `En consecuencia, con fundamento en el artículo ${tipoPeriodo.articulo} de la Ley Federal del Trabajo, se da por terminada la relación de trabajo SIN RESPONSABILIDAD PARA EL PATRÓN, con efectos a partir del ${npDate(fechaEfectos)}.`);

  _p(state, `Quedan a su disposición, en el domicilio de la empresa, las cantidades que le correspondan por concepto de partes proporcionales de las prestaciones generadas durante el periodo laborado.`);

  // Acuse — mismo criterio que el aviso del art. 47: sin constancia de
  // entrega, la notificación es un dicho del patrón sin respaldo.
  _gap(state, 4);
  _checkY(state, 44);
  doc.setDrawColor(180,180,180); doc.setLineWidth(0.4);
  doc.setFillColor(250,250,252);
  doc.roundedRect(ml, state.y, state.tw, 36, 2, 2, 'FD');
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(50,50,50);
  doc.text('ACUSE DE RECIBO', ml + 5, state.y + 7);
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(40,40,40);
  doc.text('Recibí original de la presente notificación y copia del dictamen el día ____', ml + 5, state.y + 15);
  doc.text('de ______________ de ______ a las ____:____ horas.', ml + 5, state.y + 21);
  doc.setDrawColor(150,150,150);
  doc.line(ml + 5, state.y + 31, ml + 78, state.y + 31);
  doc.setFontSize(7); doc.setTextColor(90,90,90);
  doc.text('Firma de EL TRABAJADOR', ml + 5, state.y + 34.5);
  state.y += 44;

  _checkY(state, 30);
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  doc.line(ml, state.y + 16, ml + 90, state.y + 16);
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REPRESENTANTE LEGAL', ml, state.y + 20.5);
  doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
  doc.text(empresa.representante || empresa.nombre, ml, state.y + 25);
  state.y += 34;

  _bloqueTestigos(state, datos);

  return _salidaDoc(state, empresa, _nombreArchivo('notificación-no-acreditación', trab), opts);
}

// ─── ANEXO — INSTRUCTIVO DE RATIFICACIÓN ─────────────────────────────────────
/**
 * Hoja separada del convenio (no forma parte del cuerpo que se firma): explica
 * el trámite de ratificación y qué pasa si no se hace. Va aparte para que el
 * convenio en sí no se cargue de contenido informativo ajeno a lo que las
 * partes están declarando y firmando.
 */
function generateAnexoInstructivoRatificacion(empresa, trab, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  _exigirCiudad(empresa.ciudad);

  const state = _initDocLegal(
    'Anexo — Instructivo de Ratificación del Convenio',
    'Información para las partes — no forma parte del convenio que se firma',
    empresa, 'ANX');

  _p(state, `Este instructivo acompaña al Convenio de Terminación de la Relación de Trabajo celebrado entre ${empresa.nombre} y ${trab.nombre}. No es parte del convenio ni requiere firma: su único objeto es explicar el trámite de ratificación.`);

  _hSeccion(state, '1. ¿Qué es ratificar el convenio?');
  _p(state, 'El artículo 33, párrafo segundo, de la Ley Federal del Trabajo establece que todo convenio, para ser válido, debe hacerse por escrito y contener una relación circunstanciada de los hechos que lo motiven y de los derechos comprendidos en él, y que será ratificado ante los Centros de Conciliación o ante el Tribunal según corresponda, que lo aprobará siempre que no contenga renuncia de los derechos del trabajador.');

  _hSeccion(state, '2. Qué llevar a la comparecencia');
  _p(state, '- Identificación oficial vigente de EL TRABAJADOR (INE, pasaporte o cédula profesional).', { indent: 3 });
  _p(state, '- Identificación oficial vigente de quien comparezca por EL PATRÓN, y el documento con el que acredite su representación (poder notarial o el instrumento correspondiente).', { indent: 3 });
  _p(state, '- El convenio firmado, por triplicado.', { indent: 3 });
  _p(state, '- Comprobante del pago realizado, si ya se efectuó.', { indent: 3 });

  _hSeccion(state, '3. Qué pasa si NO se ratifica');
  _p(state, 'El artículo 33, párrafo tercero, de la Ley Federal del Trabajo dispone que cuando el convenio se celebra sin la intervención de las autoridades, puede reclamarse su nulidad ante el Tribunal únicamente respecto de aquello que contenga renuncia de derechos del trabajador, conservando su validez el resto de las cláusulas convenidas. En otras palabras: sin ratificar, el convenio sigue obligando a las partes, pero no tiene el efecto de cosa juzgada que impide a EL TRABAJADOR reclamar después algo que considere una renuncia de derechos no comprendida válidamente en él.');

  _hSeccion(state, '4. Dónde ratificarlo');
  _p(state, 'Ante el Centro de Conciliación competente, a elección de EL TRABAJADOR entre el del lugar de celebración del contrato, el del domicilio de cualquiera de las partes, o el del lugar de prestación de los servicios (artículo 700, fracción II, LFT).');

  return _salidaDoc(state, empresa, _nombreArchivo('anexo-instructivo-ratificación', trab), opts);
}

// ─── HOJA DE PROPUESTA DE SALIDA (documento interno) ─────────────────────────
/**
 * Comparativo de escenarios para negociar una salida. NO es un documento que
 * se entregue al trabajador para firmar: es la hoja de trabajo del patrón, y
 * así viene rotulada en el encabezado y en el pie de todas las páginas.
 *
 * @param {Object} empresa
 * @param {Object} trab       Trabajador + fecha_baja estimada
 * @param {Object} propuesta  Retorno de calcPropuestaBaja()
 * @param {Object} [sucursal]
 */
function generatePropuestaBajaPDF(empresa, trab, propuesta, sucursal = null) {
  empresa = resolveUbicacion(empresa, sucursal);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'landscape', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 15, mr = 15;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;
  const folio = `PROP-${Date.now().toString().slice(-7)}`;

  const fin = propuesta.finiquito;
  const liq = propuesta.liquidacionRef;
  const baseLabel = propuesta.baseDias === 'sdi' ? 'SDI' : 'salario diario';
  const modoLabel = propuesta.modo === 'incluye'
    ? 'los días propuestos son el paquete total'
    : 'los días propuestos se suman al finiquito de ley';

  let y = pdfHeader(doc, 'PROPUESTA DE TERMINACIÓN LABORAL', 'Documento interno de trabajo', ml, mr);

  doc.setFont('Roboto','bold'); doc.setFontSize(9); doc.setTextColor(40,40,40);
  doc.text(empresa.nombre || '', ml, y);
  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(120,120,120);
  doc.text([empresa.rfc, empresa.ciudad].filter(Boolean).join('  |  '), pw - mr, y, { align:'right' });
  y += 8;

  // Banda de advertencia — que nadie confunda esto con una oferta firmada.
  const aviso = 'DOCUMENTO INTERNO DE TRABAJO — NO ES OFERTA FORMAL NI GENERA OBLIGACIÓN ALGUNA. Uso exclusivo del patrón para evaluar escenarios de negociación. No entregar ni exhibir al trabajador como propuesta en firme.';
  const avLines = doc.splitTextToSize(aviso, tw - 10);
  const avH = avLines.length * 4.6 + 8;
  doc.setFillColor(255, 243, 205); doc.setDrawColor(180, 120, 0); doc.setLineWidth(0.5);
  doc.roundedRect(ml, y, tw, avH, 2, 2, 'FD');
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(120, 70, 0);
  doc.text(avLines, ml + 5, y + 6);
  y += avH + 8;

  // Datos de la relación laboral
  doc.autoTable({
    startY: y, margin: { left:ml, right:mr },
    body: [
      ['Trabajador',        trab.nombre,                'Puesto',            trab.puesto || 'N/A'],
      ['Fecha de ingreso',  npDate(trab.fecha_ingreso), 'Fecha de baja estimada', npDate(trab.fecha_baja)],
      ['Antigüedad',        `${fin.completed} año(s) (${fin.frac.toFixed(2)} fracción)`,
       'Salario diario',    fmt(fin.daily)],
      ['SDI',               fmt(fin.sdi),               'Base de los días',  `${baseLabel} = ${fmt(propuesta.base)}`],
      ['Criterio',          modoLabel,                  'Elaborada el',      npDate(new Date())],
    ],
    styles:      { fontSize:8, cellPadding:2.6, textColor:[50,50,50] },
    alternateRowStyles: { fillColor:[248,248,252] },
    columnStyles:{ 0:{ fontStyle:'bold', cellWidth:38 }, 1:{ cellWidth:82 },
                   2:{ fontStyle:'bold', cellWidth:44 }, 3:{ cellWidth:82 } },
    theme: 'grid',
  });
  y = doc.lastAutoTable.finalY + 8;

  // Escenarios
  const filas = propuesta.escenarios.map(e => ([
    e.etiqueta + (e.insuficiente ? ' (NO cubre el mínimo de ley)' : ''),
    e.dias ? `${e.dias} × ${fmt(e.base)}` : '—',
    fmt(e.finiquito),
    fmt(e.gratificacion),
    fmt(e.total),
    e.isr  != null ? fmt(e.isr)  : '—',
    e.neto != null ? fmt(e.neto) : '—',
    e.pctVsLiquidacion != null ? `${(e.pctVsLiquidacion * 100).toFixed(0)}%` : '—',
  ]));
  filas.push(['Liquidación completa (referencia Arts. 48 y 50 LFT)', '—', '—', '—',
              fmt(liq.total), '—', '—', '100%']);

  doc.autoTable({
    startY: y, margin: { left:ml, right:mr },
    head: [['Escenario', 'Días × base', 'Finiquito de ley', 'Gratificación',
            'Total bruto', 'ISR est.', 'Neto est.', 'vs liq.']],
    body: filas,
    styles:      { fontSize:8, cellPadding:3, textColor:[40,40,40] },
    headStyles:  { fillColor:[15,36,56], textColor:[21,128,61], fontStyle:'bold', fontSize:7.5 },
    alternateRowStyles: { fillColor:[248,248,252] },
    columnStyles:{ 0:{ cellWidth:66, fontStyle:'bold' }, 1:{ cellWidth:32 },
                   2:{ halign:'right' }, 3:{ halign:'right' }, 4:{ halign:'right', fontStyle:'bold' },
                   5:{ halign:'right' }, 6:{ halign:'right' }, 7:{ halign:'right' } },
    theme: 'grid',
    didParseCell: (data) => {
      // Último renglón = referencia de liquidación completa
      if (data.section === 'body' && data.row.index === filas.length - 1) {
        data.cell.styles.fillColor = [255, 248, 225];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = doc.lastAutoTable.finalY + 8;

  const notas = [
    `El finiquito de ley (${fmt(fin.total)}) es el piso irrenunciable: se debe cualquiera que sea la causa de la baja y cualquiera que sea el documento que se firme.`,
    'La gratificación es una liberalidad del patrón; no es prestación de ley ni crea derecho adquirido.',
    `La liquidación completa (${fmt(liq.total)}) es la referencia de lo que costaría si el asunto se litiga y no hay reinstalación (90 días + 20 días por año + prima de antigüedad).`,
    'El ISR mostrado es una estimación (exención de 90 UMA por año de servicio, Art. 93 fr. XIII LISR). El cálculo definitivo lo confirma el contador.',
  ];
  doc.setFont('Roboto','normal'); doc.setFontSize(8); doc.setTextColor(90,90,90);
  for (const n of notas) {
    const lines = doc.splitTextToSize('— ' + n, tw);
    if (y + lines.length * 4.4 > ph - 18) { doc.addPage(); y = 20; }
    doc.text(lines, ml, y);
    y += lines.length * 4.4 + 2;
  }

  _footerFolio(doc, ml, mr, folio, empresa.nombre, 'DOCUMENTO INTERNO — no es oferta formal');

  doc.save(`propuesta-salida-${(trab.nombre||'').replace(/\s+/g,'-').toLowerCase()}.pdf`);
}

// ─── ACTA ADMINISTRATIVA ──────────────────────────────────────────────────────
function generateActaPDF(acta, empresa, trab, sucursal = null, opts = {}) {
  empresa = resolveUbicacion(empresa, sucursal);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;

  const titles   = { amonestacion:'ACTA DE AMONESTACIÓN', formal:'ACTA ADMINISTRATIVA', rescisoria:'ACTA DE RESCISIÓN DE CONTRATO DE TRABAJO' };
  const subtitles = { amonestacion:'Documento disciplinario — Ley Federal del Trabajo', formal:'Acta con apercibimiento — Artículo 47 LFT', rescisoria:'Rescisión sin responsabilidad patronal — Artículo 47 LFT' };
  const folio = `ACT-${acta.tipo.substring(0,3).toUpperCase()}-${Date.now().toString().slice(-6)}`;
  let y = pdfHeader(doc, titles[acta.tipo], subtitles[acta.tipo], ml, mr);

  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text(`${empresa.ciudad}, a ${npDate(acta.fecha+'T00:00:00')}`, pw-mr, y, { align:'right' });
  doc.text(`Folio: ${folio}`, ml, y); y += 12;

  // Partes
  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(100,100,100);
  doc.text('PATRÓN / EMPRESA:', ml, y); doc.text('TRABAJADOR:', pw/2+4, y); y += 5;
  doc.setFont('Roboto','bold'); doc.setFontSize(9.5); doc.setTextColor(20,20,20);
  doc.text(empresa.nombre, ml, y); doc.text(trab.nombre, pw/2+4, y); y += 5;
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(70,70,70);
  const pl = [empresa.rfc && `RFC: ${empresa.rfc}`, empresa.representante && `Rep.: ${empresa.representante}`].filter(Boolean);
  const wl = [`Puesto: ${trab.puesto||''}`, trab.departamento && `Área: ${trab.departamento}`, trab.rfc && `RFC: ${trab.rfc}`].filter(Boolean);
  const max = Math.max(pl.length, wl.length);
  for (let i = 0; i < max; i++) {
    if (pl[i]) doc.text(pl[i], ml, y);
    if (wl[i]) doc.text(wl[i], pw/2+4, y);
    y += 4.5;
  }
  y += 4; y = pdfLine(doc, y, ml, mr) + 6;

  // Tabla falta
  doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
  doc.text('DATOS DE LA FALTA', ml, y); y += 6;
  doc.autoTable({
    startY: y, margin:{ left:ml, right:mr },
    body: [
      ['Tipo de falta', acta.tipo_falta_label || ''],
      ['Fecha', npDate(acta.fecha+'T00:00:00')],
      acta.hora_falta && ['Hora', acta.hora_falta],
      acta.lugar && ['Lugar', acta.lugar],
      ['Reincidencia', acta.reincidente ? 'Si — ha incurrido en esta falta con anterioridad' : 'No — primer incidente'],
      ['Causal legal', acta.causal||''],
    ].filter(Boolean),
    styles:{ fontSize:8.5, cellPadding:3, textColor:[40,40,40] },
    alternateRowStyles:{ fillColor:[248,248,252] },
    columnStyles:{ 0:{ fontStyle:'bold', cellWidth:44 } },
    theme:'grid'
  });
  y = doc.lastAutoTable.finalY + 10;

  doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
  doc.text('HECHOS:', ml, y); y += 5;
  doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
  const dl = doc.splitTextToSize(acta.descripcion||'', tw);
  doc.text(dl, ml, y); y += dl.length * 5.2 + 8;

  // Derecho de audiencia — sólo se imprime si se capturó (actas anteriores a
  // esta migración no lo tienen y deben poder regenerarse sin fabricarlo).
  if (String(acta.manifestacion_trabajador || '').trim()) {
    if (y + 24 > ph - 20) { doc.addPage(); y = 25; }
    doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
    doc.text('Se concede el uso de la voz al trabajador, quien manifiesta textualmente:', ml, y);
    y += 5.5;
    doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
    const ml_ = doc.splitTextToSize(acta.manifestacion_trabajador, tw);
    doc.text(ml_, ml, y); y += ml_.length * 5.2 + 8;
  }

  y = pdfLine(doc, y, ml, mr) + 5;
  let clausula = '';
  if (acta.tipo === 'amonestacion') {
    clausula = `Por medio del presente, ${empresa.nombre} hace constar la AMONESTACIÓN formal al C. ${trab.nombre}, apercibiéndole de que de reincidir en la conducta descrita podrá ser sujeto de medidas disciplinarias más severas, incluyendo la rescisión sin responsabilidad para el patrón.`;
  } else if (acta.tipo === 'formal') {
    clausula = `Por medio del presente, ${empresa.nombre} levanta ACTA ADMINISTRATIVA al C. ${trab.nombre} por incurrir en la conducta antes descrita, la cual contraviene ${acta.causal||''}. Se le APERCIBE que de reincidir, la empresa podrá rescindir el contrato sin responsabilidad patronal en términos del artículo 47 de la LFT.`;
  } else {
    // No se informan plazos de impugnación: no es obligación del patrón asesorar
    // al trabajador, y el art. 518 LFT concede dos meses (no 30 días) desde el día
    // siguiente a la separación. Consignar un plazo más corto acredita mala fe.
    clausula = `Con fundamento en el artículo 47 de la LFT, ${empresa.nombre} notifica al C. ${trab.nombre} la RESCISIÓN DE SU CONTRATO SIN RESPONSABILIDAD PARA EL PATRÓN. La empresa queda a disposición del trabajador para el pago de prestaciones proporcionales.`;
  }
  doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
  const cl = doc.splitTextToSize(clausula, tw); doc.text(cl, ml, y); y += cl.length * 5.2 + 8;

  const aceptTxt = { acepta:'El trabajador acepta los hechos y firma de conformidad.', no_acepta:'El trabajador no acepta los hechos pero firma para constancia.', no_firma:'EL TRABAJADOR SE NEGÓ A FIRMAR. Se hace constar ante testigos.' }[acta.aceptacion||'acepta'];
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5);
  doc.setTextColor(acta.aceptacion === 'no_firma' ? 160 : 80, acta.aceptacion === 'no_firma' ? 50 : 80, acta.aceptacion === 'no_firma' ? 50 : 80);
  const al = doc.splitTextToSize(aceptTxt, tw); doc.text(al, ml, y); y += al.length * 5 + 10;

  // Constancia de lectura y cierre — sólo si se capturó la hora de cierre
  // (obligatoria para actas nuevas; las anteriores a esta migración no la
  // tienen y deben poder regenerarse sin fabricarla).
  if (String(acta.hora_cierre || '').trim()) {
    if (y + 30 > ph - 20) { doc.addPage(); y = 25; }
    const constancia = `No habiendo más hechos que hacer constar, se da por concluida la presente diligencia siendo las ${acta.hora_cierre} horas del día ${npDate(acta.fecha+'T00:00:00')}, leyéndose íntegramente la presente acta a los que en ella intervinieron, quienes manifiestan estar conformes con su contenido y firman al margen y al calce para constancia.`;
    doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(30,30,30);
    const cn = doc.splitTextToSize(constancia, tw);
    doc.text(cn, ml, y); y += cn.length * 5 + 10;
  }

  if (y + 80 > ph - 20) { doc.addPage(); y = 25; }
  y = pdfSignatures(doc, `${empresa.nombre}${empresa.representante ? '\n' + empresa.representante : ''}`, `${trab.nombre}\n${trab.puesto||''}`, y, ml, mr);

  if (acta.testigo1 || acta.testigo2) {
    y += 10;
    doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(80,80,80);
    doc.text('T E S T I G O S', pw/2, y, { align:'center' }); y += 10;
    const mid = pw/2;
    doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
    if (acta.testigo1) {
      doc.line(ml, y, mid-8, y);
      doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(30,30,30);
      doc.text(acta.testigo1, (ml+mid-8)/2, y+5, { align:'center' });
      let yy1 = y + 10;
      doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
      if (acta.testigo1_puesto) { doc.text(acta.testigo1_puesto, (ml+mid-8)/2, yy1, { align:'center' }); yy1 += 4; }
      // INE y domicilio: sin ellos no hay forma de citar al testigo si la
      // testimonial se desahoga años después de levantada el acta.
      if (acta.testigo1_ine) { doc.setFontSize(6.8); doc.text(`INE: ${acta.testigo1_ine}`, (ml+mid-8)/2, yy1, { align:'center' }); yy1 += 3.6; }
      if (acta.testigo1_domicilio) { doc.setFontSize(6.8); doc.text(`Domicilio: ${acta.testigo1_domicilio}`, (ml+mid-8)/2, yy1, { align:'center', maxWidth: mid-ml-16 }); }
    }
    if (acta.testigo2) {
      doc.line(mid+8, y, pw-mr, y);
      doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(30,30,30);
      doc.text(acta.testigo2, (mid+8+pw-mr)/2, y+5, { align:'center' });
      let yy2 = y + 10;
      doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(80,80,80);
      if (acta.testigo2_puesto) { doc.text(acta.testigo2_puesto, (mid+8+pw-mr)/2, yy2, { align:'center' }); yy2 += 4; }
      if (acta.testigo2_ine) { doc.setFontSize(6.8); doc.text(`INE: ${acta.testigo2_ine}`, (mid+8+pw-mr)/2, yy2, { align:'center' }); yy2 += 3.6; }
      if (acta.testigo2_domicilio) { doc.setFontSize(6.8); doc.text(`Domicilio: ${acta.testigo2_domicilio}`, (mid+8+pw-mr)/2, yy2, { align:'center', maxWidth: pw-mr-mid-16 }); }
    }
  }

  _footerFolio(doc, ml, mr, folio, empresa.nombre);
  if (opts.asBlob) return doc.output('blob');
  doc.save(`acta-${acta.tipo}.pdf`);
  return doc;
}

// ═══════════════════════════════════════════════════════════════════════════
//  CONSTANCIA DE VACACIONES (Art. 81 LFT)
//  Entrada: generateConstanciaVacacionesPDF(empresa, trab, datos, sucursal)
//  datos = { solicitud, antiguedadAnios, diasCorresponden, diasDevengados,
//            diasGozados, saldo, vigenciaIni, vigenciaFin,
//            arrastre } — ver vacaciones.js
//  arrastre = { vigente, prescrito, ciclos[] } | null — opcional; si viene, se
//  imprime el bloque de días pendientes de ciclos anteriores.
// ═══════════════════════════════════════════════════════════════════════════
// ─── RECIBO DE PRIMA VACACIONAL ───────────────────────────────────────────────
/**
 * Recibo independiente del pago de prima vacacional (Art. 80 LFT) por un
 * periodo aniversario. Es independiente del recibo de nómina a propósito: la
 * prima se paga al cumplir el año de servicio, no en el periodo de nómina en
 * que caiga, y necesita su propio comprobante firmado.
 *
 * @param {object} data { periodoNum, fechaAniversario:Date, dias, salarioDiario,
 *                        primaPct, monto, fechaPago:Date, folio }
 */
function generateReciboPrimaVacacional(empresa, trab, data, sucursal = null) {
  empresa = resolveUbicacion(empresa, sucursal);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const tw = pw - ml - mr;

  const folio     = data.folio || `PV-${Date.now().toString().slice(-7)}`;
  const fechaPago = data.fechaPago instanceof Date ? data.fechaPago : new Date();
  const anniv     = data.fechaAniversario instanceof Date
    ? data.fechaAniversario : new Date(data.fechaAniversario);

  let y = pdfHeader(doc, 'RECIBO DE PRIMA VACACIONAL',
                    'Artículo 80 de la Ley Federal del Trabajo', ml, mr);

  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text(`${empresa.ciudad || '[CIUDAD]'}, a ${npDate(fechaPago)}`, pw-mr, y, { align:'right' });
  y += 10;

  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(100,100,100);
  doc.text('TRABAJADOR:', ml, y); y += 5;
  doc.setFont('Roboto','bold'); doc.setFontSize(10.5); doc.setTextColor(20,20,20);
  doc.text(trab.nombre || '', ml, y); y += 5;
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(70,70,70);
  [
    trab.puesto && `Puesto: ${trab.puesto}`,
    trab.rfc    && `RFC: ${trab.rfc}`,
    trab.nss    && `NSS: ${trab.nss}`,
    `Fecha de ingreso: ${npDate(trab.fecha_ingreso + 'T00:00:00')}`,
  ].filter(Boolean).forEach(l => { doc.text(l, ml, y); y += 4.5; });
  y += 4; y = pdfLine(doc, y, ml, mr) + 6;

  doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
  doc.text('DESGLOSE DEL CÁLCULO', ml, y); y += 6;

  const diasTxt = Number(data.dias).toFixed(2).replace(/\.00$/, '');
  doc.autoTable({
    startY: y, margin:{ left:ml, right:mr },
    body: [
      ['Periodo aniversario', `${data.periodoNum}° año de servicio, cumplido el ${npDate(anniv)}`],
      ['Días de vacaciones del periodo', `${diasTxt} días (Art. 76 LFT)`],
      ['Salario diario', fmt(data.salarioDiario)],
      ['Porcentaje de prima', `${(data.primaPct*100).toFixed(0)}% (Art. 80 LFT, mínimo 25%)`],
      ['Cálculo', `${diasTxt} × ${fmt(data.salarioDiario)} × ${(data.primaPct*100).toFixed(0)}%`],
    ],
    foot: [['MONTO PAGADO', fmt(data.monto)]],
    styles:{ fontSize:8.5, cellPadding:2.6, textColor:[40,40,40] },
    footStyles:{ fillColor:[15,36,56], textColor:[21,128,61], fontStyle:'bold', fontSize:10 },
    alternateRowStyles:{ fillColor:[248,248,252] },
    columnStyles:{ 0:{ fontStyle:'bold', cellWidth:75 } },
    theme:'grid',
  });
  y = doc.lastAutoTable.finalY + 10;

  // La prima corresponde SÓLO a este periodo aniversario: decirlo en el propio
  // recibo evita que se lea como finiquito de primas anteriores no pagadas.
  const declTxt = `En ${empresa.ciudad || '[CIUDAD]'}, a ${npDate(fechaPago)}, el C. ${trab.nombre}, con RFC ${trab.rfc || 'N/A'}, declara haber recibido de ${empresa.nombre} la cantidad de ${fmt(data.monto)} (${montoEnLetras(data.monto)}) por concepto de PRIMA VACACIONAL correspondiente a su ${data.periodoNum}° año de servicio, cumplido el ${npDate(anniv)}, en los términos del artículo 80 de la Ley Federal del Trabajo. El presente recibo ampara únicamente la prima de ese periodo y no comprende primas de periodos distintos ni constituye renuncia de derechos, la cual sería nula conforme al artículo 5o. fracción XIII de la misma Ley.`;
  doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
  const dLines = doc.splitTextToSize(declTxt, tw);
  // La declaración y las firmas se reservan juntas: una hoja final con sólo
  // rúbricas no dice qué se firmó.
  if (y + dLines.length * 5.2 + 46 > doc.internal.pageSize.getHeight() - 22) { doc.addPage(); y = 25; }
  doc.text(dLines, ml, y); y += dLines.length * 5.2 + 20;

  const sigW = tw / 2 - 8;
  const c1 = ml, c2 = ml + sigW + 16;
  doc.setDrawColor(150,150,150); doc.setLineWidth(0.4);
  [c1, c2].forEach(cx => doc.line(cx, y + 16, cx + sigW, y + 16));
  doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(30,30,30);
  doc.text('EL PATRÓN / REP. LEGAL', c1 + sigW/2, y + 21, { align:'center' });
  doc.text('EL TRABAJADOR',          c2 + sigW/2, y + 21, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setFontSize(7); doc.setTextColor(100,100,100);
  doc.text(empresa.representante || empresa.nombre || '', c1 + sigW/2, y + 25, { align:'center' });
  doc.text(trab.nombre || '', c2 + sigW/2, y + 25, { align:'center' });

  _footerFolio(doc, ml, mr, folio, empresa.nombre);
  doc.save(_nombreArchivo(`recibo-prima-vacacional-${data.periodoNum}`, trab));
}

function generateConstanciaVacacionesPDF(empresa, trab, datos, sucursal = null) {
  empresa = resolveUbicacion(empresa, sucursal);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;
  const s  = datos.solicitud;
  const folio = `VAC-${Date.now().toString().slice(-7)}`;

  let y = pdfHeader(doc, 'CONSTANCIA DE VACACIONES', 'Artículo 81 de la Ley Federal del Trabajo', ml, mr);

  doc.setFont('Roboto','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text(`${empresa.ciudad}, a ${npDate(new Date().toISOString())}`, pw-mr, y, { align:'right' });
  y += 10;

  doc.setFont('Roboto','bold'); doc.setFontSize(8); doc.setTextColor(100,100,100);
  doc.text('TRABAJADOR:', ml, y); y += 5;
  doc.setFont('Roboto','bold'); doc.setFontSize(10.5); doc.setTextColor(20,20,20);
  doc.text(trab.nombre, ml, y); y += 5;
  doc.setFont('Roboto','normal'); doc.setFontSize(8.5); doc.setTextColor(70,70,70);
  [
    trab.puesto && `Puesto: ${trab.puesto}`,
    `Fecha de ingreso: ${npDate(trab.fecha_ingreso + 'T00:00:00')}`,
  ].filter(Boolean).forEach(l => { doc.text(l, ml, y); y += 4.5; });
  y += 4; y = pdfLine(doc, y, ml, mr) + 6;

  doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
  doc.text('PERIODO VACACIONAL', ml, y); y += 6;
  doc.autoTable({
    startY: y, margin:{ left:ml, right:mr },
    body: [
      ['Antigüedad', `${datos.antiguedadAnios}° año de servicio`],
      ['Vigencia de este periodo', `${npDate(datos.vigenciaIni + 'T00:00:00')} al ${npDate(datos.vigenciaFin + 'T00:00:00')}`],
      ['Días que corresponden (Art. 76 LFT)', `${datos.diasCorresponden} días`],
      // Etiqueta y valor cortos a propósito: con el texto largo esta fila
      // ocupaba dos renglones y empujaba las firmas a una segunda hoja.
      datos.diasDevengados != null &&
        ['Días devengados al inicio', `${datos.diasDevengados} días (proporcional)`],
      ['Días gozados en este periodo', `${datos.diasGozados} días`],
      ['Saldo del periodo', `${datos.saldo} días`],
      ['Fechas de este disfrute', `${npDate(s.fecha_inicio + 'T00:00:00')} al ${npDate(s.fecha_fin + 'T00:00:00')} (${s.dias} días hábiles)`],
      parseFloat(s.prima_vacacional || 0) > 0 && ['Prima vacacional (Art. 80 LFT, min. 25%)', fmt(s.prima_vacacional)],
    ].filter(Boolean),
    // cellPadding 2.3 y no 3: con la fila de días devengados la tabla creció y
    // empujaba las firmas a una segunda hoja, dejándola sólo con las rúbricas.
    styles:{ fontSize:8.5, cellPadding:2.3, textColor:[40,40,40] },
    alternateRowStyles:{ fillColor:[248,248,252] },
    columnStyles:{ 0:{ fontStyle:'bold', cellWidth:75 } },
    theme:'grid'
  });
  y = doc.lastAutoTable.finalY + 8;

  // El texto operativo del Art. 81 va inmediatamente después del periodo en
  // foco, antes del anexo: es lo que la constancia declara, y así la página 1
  // se sostiene sola aunque el anexo se vaya a la siguiente hoja.
  doc.setFont('Roboto','normal'); doc.setFontSize(9.5); doc.setTextColor(30,30,30);
  const texto = `Por medio de la presente, ${empresa.nombre} hace constar al C. ${trab.nombre} su antigüedad y, de acuerdo con ella, el periodo de vacaciones que le corresponde conforme al artículo 76 de la Ley Federal del Trabajo, así como la fecha en que deberá disfrutarlo.`;
  const tl = doc.splitTextToSize(texto, tw); doc.text(tl, ml, y); y += tl.length * 5.2 + 14;

  // Anexo de arrastre. Va SEPARADO del periodo en foco a propósito: el Art. 81
  // pide constancia del periodo que corresponde por la antigüedad, y eso es la
  // tabla de arriba. Esto la complementa dejando por escrito —y firmado por el
  // trabajador— cuántos días de ciclos anteriores se le reconocían a esta
  // fecha, que es justo lo que el patrón necesita poder probar después
  // (Arts. 784 y 804-805 LFT).
  const arr = datos.arrastre;
  if (arr && (arr.vigente > 0 || arr.prescrito > 0)) {
    // Si el anexo NO cabe junto con las firmas, se salta de página entero en
    // vez de partirse: así la última hoja nunca queda sólo con las rúbricas,
    // que en un documento firmado es justo lo que no se quiere.
    const filas    = (arr.ciclos || []).length + 1 + (arr.prescrito > 0 ? 2 : 1);
    const altoAnexo = 6 + filas * 6.6 + 14;
    if (y + altoAnexo + 60 > ph - 20) { doc.addPage(); y = 25; }
    doc.setFont('Roboto','bold'); doc.setFontSize(8.5); doc.setTextColor(50,50,50);
    doc.text('DÍAS PENDIENTES DE CICLOS ANTERIORES', ml, y); y += 6;

    const pie = [['', 'Total exigible', `${arr.vigente} dias`, '', '']];
    if (arr.prescrito > 0) pie.push(['', 'Prescrito (Art. 516)', `${arr.prescrito} dias`, '', '']);

    doc.autoTable({
      startY: y, margin:{ left:ml, right:mr },
      head: [['Año', 'Periodo', 'Pendientes', 'Limite Art. 81', 'Prescribe Art. 516']],
      body: (arr.ciclos || []).map(c => [
        `${c.anio}°`,
        `${npDate(c.desde + 'T00:00:00')} al ${npDate(c.hasta + 'T00:00:00')}`,
        `${c.pendiente} dias`,
        npDate(c.limiteArt81 + 'T00:00:00'),
        npDate(c.prescribeArt516 + 'T00:00:00') + (c.prescrito ? ' (prescrito)' : ''),
      ]),
      foot: pie,
      // Compacto a propósito: este bloque es un anexo al periodo en foco y no
      // debe empujar las firmas a una hoja aparte, que dejaría una página de
      // firmas huérfana en un documento que se firma.
      styles:{ fontSize:7.5, cellPadding:1.9, textColor:[40,40,40] },
      headStyles:{ fillColor:[15,36,56], textColor:[255,255,255], fontSize:7.5 },
      footStyles:{ fillColor:[240,240,245], textColor:[40,40,40], fontStyle:'bold', fontSize:7.5 },
      alternateRowStyles:{ fillColor:[248,248,252] },
      columnStyles:{ 0:{ cellWidth:10 }, 2:{ fontStyle:'bold' } },
      theme:'grid'
    });
    y = doc.lastAutoTable.finalY + 5;

    doc.setFont('Roboto','normal'); doc.setFontSize(7.5); doc.setTextColor(90,90,90);
    const nota = `El limite del Art. 81 LFT es la fecha en que el patrón debe haber otorgado las vacaciones del ciclo; no extingue el derecho.${arr.prescrito > 0 ? ' Los dias prescritos se hacen constar para dejar registro completo, sin que implique reconocimiento de adeudo.' : ''}`;
    const nl = doc.splitTextToSize(nota, tw); doc.text(nl, ml, y); y += nl.length * 3.6 + 6;
  }

  if (y + 60 > ph - 20) { doc.addPage(); y = 25; }
  y = pdfSignatures(doc, `${empresa.nombre}${empresa.representante ? '\n' + empresa.representante : ''}`, `${trab.nombre}\n${trab.puesto||''}`, y, ml, mr);

  _footerFolio(doc, ml, mr, folio, empresa.nombre);
  doc.save(`constancia-vacaciones-${trab.nombre.replace(/\s+/g,'-').toLowerCase()}.pdf`);
}

// ═══════════════════════════════════════════════════════════════════════════
//  NÓMINA EN EFECTIVO (Fase 6.4 — pago mixto)
//  Entrada: generateNominaEfectivoPDF(empresa, periodo, filas)
//  filas = [{ nombre, puesto, monto }] — solo quien recibe efectivo (total o
//  la parte mixta); ver imprimirNominaEfectivo() en nomina.js.
// ═══════════════════════════════════════════════════════════════════════════
function generateNominaEfectivoPDF(empresa, periodo, filas) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 12, mr = 12;
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const tw = pw - ml - mr;

  const total = filas.reduce((s, f) => s + f.monto, 0);
  const folio = `EFE-${Date.now().toString().slice(-6)}`;
  const _p2   = (n) => String(n).padStart(2, '0');
  const ahora = new Date();
  const fEmision = `${_p2(ahora.getDate())}/${_p2(ahora.getMonth()+1)}/${ahora.getFullYear()} ${_p2(ahora.getHours())}:${_p2(ahora.getMinutes())}`;

  // Sin renglones de timbrado: la lista de la raya no se timbra. Lo que se
  // timbra es el recibo individual de cada trabajador, que sale por su lado.
  const yReg = _rnEncabezado(doc, ml, mr, 'NÓMINA EN EFECTIVO', empresa, folio, fEmision,
    { rotuloFolio:'LISTA:', timbrado:false });
  _rnFranja(doc, ml, mr, yReg,
    `LUGAR DE EXPEDICIÓN : ${(empresa.ciudad || '—').toUpperCase()}`,
    `PERÍODO : ${(periodo?.nombre || '—').toUpperCase()}`);
  let y = _rnBloqueDatos(doc, ml, mr, yReg + 12, [
    ['PERÍODO :',       periodo?.nombre],
    ['FEC. INICIAL :',  formatDateShort(periodo?.fecha_inicio)],
    ['FEC. FINAL :',    formatDateShort(periodo?.fecha_fin)],
  ], [
    ['FEC. DE PAGO :',  formatDateShort(periodo?.fecha_pago)],
    ['TRABAJADORES :',  String(filas.length)],
    ['TOTAL EN EFECTIVO :', fmt(total)],
  ]) + 3;

  doc.autoTable({
    startY: y,
    margin: { left:ml, right:mr, top:22, bottom:26 },
    head: [['#','TRABAJADOR','PUESTO','IMPORTE','FIRMA DE RECIBIDO']],
    body: filas.map((f, i) => [String(i + 1), f.nombre, f.puesto || '—', _rnImp(f.monto), '']),
    styles: { font:'Roboto', fontSize:7.6, cellPadding:1.8, textColor:[30,30,30],
              lineColor:_RN_LINEA, lineWidth:0.2, valign:'middle' },
    headStyles: { font:'Roboto', fillColor:[255,255,255], textColor:[20,20,20],
                  fontStyle:'bold', fontSize:7, halign:'center',
                  lineColor:_RN_LINEA, lineWidth:0.2 },
    columnStyles: {
      0:{ cellWidth:9,  halign:'center', textColor:[110,110,115] },
      1:{ cellWidth: tw - 9 - 42 - 28 - 58, fontStyle:'bold' },
      2:{ cellWidth:42, textColor:[95,95,100] },
      3:{ cellWidth:28, halign:'right', fontStyle:'bold' },
      // El renglón se deja alto: aquí firma el trabajador, y una raya de 5 mm
      // no da para una firma legible junto a su nombre.
      4:{ cellWidth:58, minCellHeight:13 },
    },
    didDrawPage: (data) => {
      if (data.pageNumber === 1) return;
      doc.setFont('Roboto','bold'); doc.setFontSize(7.5); doc.setTextColor(..._RN_AZUL);
      doc.text(`NÓMINA EN EFECTIVO ${folio} — CONTINUACIÓN`, ml, 15);
      doc.setFont('Roboto','normal'); doc.setTextColor(60,60,65);
      doc.text(String(periodo?.nombre || ''), pw - mr, 15, { align:'right' });
      doc.setDrawColor(..._RN_LINEA); doc.setLineWidth(0.3);
      doc.line(ml, 17.5, pw - mr, 17.5);
    },
    theme:'grid',
  });
  y = doc.lastAutoTable.finalY + 5;

  if (y + 30 > ph - 26) { doc.addPage(); y = 24; }
  const letras = `( ${montoEnLetras(total)} )`;
  doc.setFont('Roboto','bold'); doc.setTextColor(35,35,35);
  _rnAjustarFuente(doc, letras, 104, 8, 5.8);
  doc.text(letras, pw - mr - 82, y + 4, { align:'right' });
  y = _rnCajaTotales(doc, mr, y, [
    ['TRABAJADORES :',      filas.length, 'texto'],
    ['TOTAL EN EFECTIVO :', total],
  ], 'TOTAL EN EFECTIVO :') + 8;

  doc.setFont('Roboto','bold'); doc.setFontSize(7); doc.setTextColor(..._RN_AZUL);
  doc.text('DECLARACIÓN DE LOS TRABAJADORES', ml, y); y += 3.8;
  doc.setFont('Roboto','normal'); doc.setFontSize(6.8); doc.setTextColor(75,75,80);
  const nota = doc.splitTextToSize('Cada persona trabajadora firma al margen de su nombre haciendo constar que recibió en efectivo el importe señalado en este listado, correspondiente al período indicado. Esta lista es el comprobante de pago que conserva el patrón (Arts. 101 y 132 fr. VII LFT) y no sustituye al recibo individual de nómina de cada trabajador.', tw);
  doc.text(nota, ml, y);
  y += nota.length * 2.9 + 10;

  // Firma de quien entrega el efectivo: la lista prueba quién pagó, no sólo
  // quién cobró.
  if (y + 24 > ph - 26) { doc.addPage(); y = 24; }
  if (y < ph - 26 - 24) y = ph - 26 - 24;
  const colW = 70;
  doc.setDrawColor(120,120,125); doc.setLineWidth(0.3);
  doc.line(ml + 6, y + 12, ml + 6 + colW, y + 12);
  doc.setFont('Roboto','bold'); doc.setFontSize(7.2); doc.setTextColor(30,30,30);
  doc.text('ENTREGÓ POR EL PATRÓN', ml + 6 + colW/2, y + 16, { align:'center' });
  doc.setFont('Roboto','normal'); doc.setTextColor(85,85,90);
  _rnAjustarFuente(doc, empresa.representante || empresa.nombre || '', colW, 7, 5.5);
  doc.text(empresa.representante || empresa.nombre || '', ml + 6 + colW/2, y + 20, { align:'center' });

  _rnPieRecibo(doc, ml, mr, folio, empresa.nombre, {
    leyenda:    'Lista de pago en efectivo — comprobante interno del patrón',
    leyendaIzq: 'Pago en efectivo',
    leyendaDer: 'No sustituye al recibo individual',
  });
  doc.save(`nomina-efectivo-${(periodo?.nombre||'periodo').replace(/\s+/g,'-').toLowerCase()}.pdf`);
}
