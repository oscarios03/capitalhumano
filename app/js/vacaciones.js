/**
 * Capital Humano MX — Módulo Vacaciones y Permisos
 * Art. 76 LFT reform 2023: 12 días año 1, escalonado hasta 32 días
 */

let _VAC = { tab: 1, trabajadores: [], solicitudes: [], primas: [] };
const _sbV = () => window.supabase;

// Mapeo tipo de solicitud (vacaciones) → tipo de registro de asistencia
const VAC_TIPO_TO_ASIST = { vacacion: 'vacaciones', permiso_goce: 'permiso_goce', permiso_sin: 'permiso_sin' };

async function renderVacaciones() {
  const _gen = typeof _navGen !== 'undefined' ? _navGen : 0;
  _VAC.tab = 1; // Resetear al entrar al módulo
  try {
    const main = document.getElementById('main-view');
    const [trabRes, solRes, primRes] = await Promise.all([
      _sbV().from('trabajadores')
        .select('id,nombre,fecha_ingreso,salario_mensual,periodo_salario,estado,dias_semana')
        .eq('empresa_id', CTX.empresa.id)
        .eq('estado', 'activo')
        .order('nombre'),
      _sbV().from('vacaciones')
        .select('*,trabajadores(nombre,telefono)')
        .eq('empresa_id', CTX.empresa.id)
        .order('creado_en', { ascending: false }),
      // Primas vacacionales ya pagadas (migración 56). Va aparte y tolerando
      // el error: si la migración no estuviera aplicada, el resto del módulo
      // debe seguir funcionando igual.
      _sbV().from('prima_vacacional_pagos')
        .select('trabajador_id,periodo_num,monto,fecha_pago,dias,salario_diario,prima_pct,fecha_aniversario')
        .eq('empresa_id', CTX.empresa.id),
    ]);
    _VAC.trabajadores = trabRes.data || [];
    _VAC.solicitudes  = solRes.data || [];
    _VAC.primas       = primRes?.error ? [] : (primRes?.data || []);
    if (primRes?.error) console.warn('prima_vacacional_pagos:', primRes.error.message);
    if (typeof _navStale === 'function' && _navStale(_gen)) return;
    _renderShellVAC();
    _renderVACTab();
  } catch(e) { showError(e); }
}

function _renderShellVAC() {
  const main = document.getElementById('main-view');
  main.innerHTML = `
    <div class="view-header animate-in">
      <div>
        <div class="view-title">Vacaciones</div>
        <div class="view-subtitle">Art. 76 LFT 2023 — mínimo 12 días primer año</div>
      </div>
    </div>
    <div class="tabs animate-in">
      <button class="tab-btn ${_VAC.tab===1?'active':''}" onclick="switchVACTab(1)">Solicitudes</button>
      <button class="tab-btn ${_VAC.tab===2?'active':''}" onclick="switchVACTab(2)">+ Nueva solicitud</button>
      <button class="tab-btn ${_VAC.tab===3?'active':''}" onclick="switchVACTab(3)">Saldos</button>
      <button class="tab-btn ${_VAC.tab===4?'active':''}" onclick="switchVACTab(4)">Prima vacacional</button>
    </div>
    <div id="vac-content" class="animate-in"></div>
  `;
}

async function switchVACTab(n) {
  _VAC.tab = n;
  document.querySelectorAll('.tab-btn').forEach((b,i) => b.classList.toggle('active', i+1===n));
  _renderVACTab();
}

function _renderVACTab() {
  const c = document.getElementById('vac-content');
  if (!c) return;
  if (_VAC.tab === 1) _renderVACSolicitudes(c);
  else if (_VAC.tab === 2) _renderVACNueva(c);
  else if (_VAC.tab === 4) _renderVACPrimas(c);
  else _renderVACSaldos(c);
}

/** Aprobar/rechazar/eliminar es de gerente o admin (RLS lo impone; esto solo
 *  evita mostrar botones que van a fallar). Sin roles.js cargado, no restringe. */
function _vacPuedeAprobar() {
  return typeof puedeGestionar !== 'function' || puedeGestionar();
}

function _renderVACSolicitudes(c) {
  const TIPO_LABEL = { vacacion:'Vacaciones', permiso_goce:'Permiso c/goce', permiso_sin:'Permiso s/goce' };
  const ESTADO_BADGE = {
    pendiente: '<span style="background:rgba(217,138,43,.15);color:var(--amber-warn);border:1px solid rgba(217,138,43,.3);border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;">Pendiente</span>',
    aprobada:  '<span style="background:rgba(39,174,96,.15);color:var(--green-ok);border:1px solid rgba(39,174,96,.3);border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;">Aprobada</span>',
    rechazada: '<span style="background:rgba(192,57,43,.15);color:var(--red-warn);border:1px solid rgba(192,57,43,.3);border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;">Rechazada</span>',
  };
  if (!_VAC.solicitudes.length) {
    c.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><svg class="ic"><use href="#i-sun"></use></svg></div><div class="empty-state-title">Sin solicitudes registradas</div><p style="margin-top:8px;font-size:.82rem;color:var(--text-muted)">Usa la pestaña "Nueva solicitud" para registrar una</p></div>`;
    return;
  }
  c.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Trabajador</th><th>Tipo</th><th>Inicio</th><th>Fin</th><th>Días</th><th>Prima vac.</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          ${_VAC.solicitudes.map(s => `
            <tr>
              <td><strong>${escapeHtml(s.trabajadores?.nombre) || '—'}</strong></td>
              <td>${TIPO_LABEL[s.tipo] || s.tipo}</td>
              <td>${formatDateShort(s.fecha_inicio)}</td>
              <td>${formatDateShort(s.fecha_fin)}</td>
              <td><strong>${s.dias}</strong></td>
              <td>${s.prima_vacacional > 0 ? fmt(s.prima_vacacional) : '—'}</td>
              <td>${ESTADO_BADGE[s.estado] || s.estado}</td>
              <td>
                <div class="actions">
                  ${s.estado === 'pendiente' && _vacPuedeAprobar() ? `
                    <button class="btn-sm" style="background:rgba(39,174,96,.12);color:var(--green-ok);border:1px solid rgba(39,174,96,.3);" onclick="aprobarVAC('${s.id}')">Aprobar</button>
                    <button class="btn-sm" style="background:rgba(192,57,43,.12);color:var(--red-warn);border:1px solid rgba(192,57,43,.3);" onclick="rechazarVAC('${s.id}')">Rechazar</button>
                  ` : s.estado === 'pendiente' ? `
                    <span style="font-size:.75rem;color:var(--text-muted);" title="Solo un gerente o administrador puede aprobar">Pendiente de aprobación</span>
                  ` : ''}
                  ${s.estado === 'aprobada' && s.tipo === 'vacacion' ? `<button class="btn-secondary btn-sm" onclick="generarConstanciaVacaciones('${s.id}')" title="Constancia de vacaciones (Art. 81 LFT)">Constancia</button>` : ''}
                  ${s.estado === 'aprobada' ? htmlBotonWhatsApp(s.trabajadores?.telefono,
                      `Hola ${s.trabajadores?.nombre||''}, tus ${TIPO_LABEL[s.tipo]||'días'} del ${formatDateShort(s.fecha_inicio)} al ${formatDateShort(s.fecha_fin)} (${s.dias} día${s.dias!==1?'s':''}) fueron aprobados. ¡Que los disfrutes!`,
                      { ocultarSiFalta: true }) : ''}
                  ${_vacPuedeAprobar() ? `<button class="btn-danger btn-sm" onclick="eliminarVAC('${s.id}')"><svg class="ic"><use href="#i-trash"></use></svg></button>` : ''}
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function _renderVACNueva(c) {
  const hoy = isoLocal(new Date());
  c.innerHTML = `
    <div class="card animate-in" style="max-width:600px;">
      <div class="card-header"><span class="card-title">+ Nueva solicitud</span></div>
      <div class="form-grid" style="margin-top:14px;">
        <div class="form-group span-2">
          <label class="form-label" for="vac-trab">Trabajador <span class="req">*</span></label>
          <select id="vac-trab" class="form-select" onchange="_vacCalcSaldo()" required aria-required="true">
            <option value="">— Seleccionar —</option>
            ${_VAC.trabajadores.map(t => `<option value="${t.id}" data-ingreso="${t.fecha_ingreso}" data-salario="${t.salario_mensual}" data-periodo="${t.periodo_salario||'mensual'}">${escapeHtml(t.nombre)}</option>`).join('')}
          </select>
          <div id="vac-saldo-info" style="margin-top:6px;font-size:.82rem;color:var(--text-muted);"></div>
        </div>
        <div class="form-group span-2">
          <label class="form-label" for="vac-tipo">Tipo</label>
          <select id="vac-tipo" class="form-select" onchange="_vacCalcDias()">
            <option value="vacacion">Vacaciones</option>
            <option value="permiso_goce">Permiso con goce de sueldo</option>
            <option value="permiso_sin">Permiso sin goce de sueldo</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="vac-ini">Fecha inicio <span class="req">*</span></label>
          <input id="vac-ini" type="date" class="form-input" value="${hoy}" onchange="_vacCalcDias()" required aria-required="true" />
        </div>
        <div class="form-group">
          <label class="form-label" for="vac-fin">Fecha fin <span class="req">*</span></label>
          <input id="vac-fin" type="date" class="form-input" value="${hoy}" onchange="_vacCalcDias()" required aria-required="true" />
        </div>
        <div class="form-group span-2" id="vac-resumen-wrap"></div>
        <div class="form-group span-2">
          <label class="form-label" for="vac-notas">Notas</label>
          <textarea id="vac-notas" class="form-textarea" rows="2" placeholder="Observaciones opcionales"></textarea>
        </div>
      </div>
      <div id="vac-error" class="error-msg" role="alert" style="display:none;margin-top:10px;"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">
        <button class="btn-primary" onclick="guardarVAC()">Guardar solicitud</button>
      </div>
    </div>
  `;
}

/** Días de vacaciones para mostrar: entero si es exacto, 2 decimales si no. */
const _fmtDias = (n) => Number.isInteger(n) ? String(n) : Number(n).toFixed(2);

/**
 * Estado de vacaciones de un trabajador, ciclo de aniversario por ciclo.
 *
 * POLÍTICA DE ARRASTRE (decisión del usuario, 10-ago-2026): los días devengados
 * y no gozados de ciclos anteriores NO se borran nunca del sistema. Cada ciclo
 * cerrado conserva su saldo y se acompaña de sus dos fechas relevantes:
 *
 *   · limiteArt81      fin del ciclo + 6 meses. Es el plazo que el Art. 81 LFT
 *                      le da al PATRÓN para otorgarlas; no es una fecha en la
 *                      que el derecho del trabajador se extinga.
 *   · prescribeArt516  limiteArt81 + 1 año. Es cuando prescribe la acción para
 *                      reclamarlas (Art. 516 LFT, contado desde que la
 *                      obligación se hizo exigible).
 *
 * Los días prescritos se MARCAN pero no se descuentan solos, y por eso no se
 * suman al disponible aunque siguen visibles: la prescripción es una excepción
 * que hay que oponer en juicio, no una extinción automática, y la carga de
 * probar que las vacaciones sí se otorgaron es del patrón (Arts. 784 y 804-805
 * LFT). Borrarlas del saldo le escondería al patrón su pasivo real.
 *
 * Lo gozado descarga el ciclo MÁS ANTIGUO primero (FIFO): es el que la empresa
 * está obligada a saldar antes y el primero en prescribir. Sin ese criterio,
 * quien acumuló un año entero y al siguiente se tomó 12 días aparecería con el
 * ciclo viejo intacto y el nuevo en números rojos.
 */
function _ciclosVacaciones(trabajadorId, fechaIngreso, solicitudes, hoy = new Date()) {
  const ingreso = new Date(String(fechaIngreso).slice(0, 10) + 'T00:00:00');
  if (isNaN(ingreso)) return null;

  const extra     = prestacionesEmpresa().vacDiasExtra;
  const cumplidos = fullYears(ingreso, hoy);
  const ciclos    = [];

  for (let i = 0; i <= cumplidos; i++) {
    const ini = new Date(ingreso); ini.setFullYear(ingreso.getFullYear() + i);
    const fin = new Date(ingreso); fin.setFullYear(ingreso.getFullYear() + i + 1); fin.setDate(fin.getDate() - 1);
    const enCurso  = i === cumplidos;
    const delCiclo = vacDaysForYear(i + 1, extra);
    // El ciclo cerrado ya generó todos sus días; el vigente sólo la parte
    // transcurrida — mismo proporcional que usa el finiquito.
    const generados = enCurso ? parseFloat(propVacDays(ingreso, hoy, extra).toFixed(2)) : delCiclo;

    const limite = new Date(fin);    limite.setMonth(limite.getMonth() + 6);
    const presc  = new Date(limite); presc.setFullYear(presc.getFullYear() + 1);

    ciclos.push({
      anio: i + 1, enCurso, delCiclo, generados, usados: 0, pendiente: 0,
      desde: isoLocal(ini), hasta: isoLocal(fin),
      limiteArt81: isoLocal(limite), prescribeArt516: isoLocal(presc),
      vencidoArt81: !enCurso && hoy > limite,
      prescrito:    !enCurso && hoy > presc,
      // Mismo numerador/denominador que usó propVacDays(), para poder explicar
      // en pantalla exactamente de dónde sale la cifra devengada.
      transcurridos: enCurso ? Math.min(365, daysBetween(ini, hoy)) : 365,
    });
  }

  let porAplicar = (solicitudes || [])
    .filter(s => s.trabajador_id === trabajadorId && s.estado === 'aprobada' && s.tipo === 'vacacion')
    .reduce((a, s) => a + (s.dias || 0), 0);

  for (const c of ciclos) {
    const aplica = Math.min(c.generados, porAplicar);
    c.usados     = parseFloat(aplica.toFixed(2));
    c.pendiente  = parseFloat((c.generados - aplica).toFixed(2));
    porAplicar   = parseFloat((porAplicar - aplica).toFixed(2));
  }

  const cerrados = ciclos.filter(c => !c.enCurso && c.pendiente > 0);
  const suma = (arr) => parseFloat(arr.reduce((a, c) => a + c.pendiente, 0).toFixed(2));

  return {
    ciclos, cumplidos,
    actual:     ciclos[ciclos.length - 1],
    pendientes: cerrados,
    arrastreVigente:   suma(cerrados.filter(c => !c.prescrito)),
    arrastrePrescrito: suma(cerrados.filter(c =>  c.prescrito)),
    // Días tomados por encima de todo lo devengado (adelanto por acuerdo).
    anticipados: porAplicar,
  };
}

/**
 * Saldo de vacaciones de un trabajador: ciclo vigente + arrastre de los
 * anteriores. Envoltorio de _ciclosVacaciones() que conserva la forma que ya
 * consumen el selector de "Nueva solicitud", la tabla de Saldos y el módulo de
 * Bajas.
 *
 * Cuatro criterios que estaban mal y que aquí quedan unificados con el resto
 * del sistema (calcularFactorIntegracion, propVacDays, la constancia del
 * Art. 81):
 *
 *  · Los días que corresponden son los del año de servicio EN CURSO
 *    (cumplidos + 1), no los del último aniversario ya cumplido. Quien lleva
 *    2 años cumplidos está en su 3er año y le tocan 16 días, no 14.
 *  · Los días gozados se cuentan sobre el año ANIVERSARIO, no sobre el año
 *    calendario: el derecho del Art. 76 LFT nace en cada aniversario de
 *    ingreso, así que mezclar ambos dejaba saldos que no cuadraban en enero.
 *  · El devengado del ciclo en curso es proporcional a la fecha, no el total
 *    del periodo. Mostrar los 12 días completos desde el primer día hacía
 *    creer que un trabajador con dos meses de antigüedad ya tenía el periodo
 *    entero disponible para tomar o para pagarle. Se usa propVacDays(), el
 *    mismo proporcional con que Bajas paga las vacaciones del año en curso.
 *  · El disponible arrastra los ciclos anteriores. Antes el saldo sólo miraba
 *    el ciclo vigente, así que en cada aniversario caía a 0 aunque el
 *    trabajador trajera días a favor — y el patrón no veía el pasivo.
 *
 * Devuelve, además del detalle por ciclo:
 *   delCiclo    días que otorga el Art. 76 al completar el ciclo vigente
 *   devengados  días ya generados del ciclo vigente a la fecha de corte
 *   saldoCiclo  pendiente del ciclo vigente (devengados − lo que absorbió)
 *   saldo       lo que puede tomar hoy sin que sean vacaciones anticipadas:
 *               arrastre todavía exigible + pendiente del ciclo vigente.
 *               Negativo si se tomaron más días de los devengados.
 */
function _saldoVacaciones(trabajadorId, fechaIngreso, solicitudes, hoy = new Date()) {
  const r = _ciclosVacaciones(trabajadorId, fechaIngreso, solicitudes, hoy);
  if (!r) return null;
  const a = r.actual;

  return {
    cumplidos: r.cumplidos,
    anioEnCurso: a.anio,
    delCiclo: a.delCiclo,
    devengados: a.generados,
    usados: a.usados,
    saldoCiclo: a.pendiente,
    desde: a.desde, hasta: a.hasta,
    transcurridos: a.transcurridos,
    arrastreVigente:   r.arrastreVigente,
    arrastrePrescrito: r.arrastrePrescrito,
    pendientes:  r.pendientes,
    anticipados: r.anticipados,
    // Los prescritos NO entran: el patrón puede oponer legítimamente la
    // prescripción. Se muestran aparte para que sepa que existen.
    saldo: parseFloat((r.arrastreVigente + a.pendiente - r.anticipados).toFixed(2)),
  };
}

function _vacCalcSaldo() {
  const sel = document.getElementById('vac-trab');
  const opt = sel?.options[sel.selectedIndex];
  const info = document.getElementById('vac-saldo-info');
  if (!opt?.value || !info) return;
  const s = _saldoVacaciones(opt.value, opt.dataset.ingreso, _VAC.solicitudes);
  if (!s) { info.innerHTML = ''; return; }
  const arrastre = s.arrastreVigente > 0
    ? ` · Arrastre de ciclos anteriores: <strong title="Días devengados y no gozados de años de servicio ya cumplidos, todavía exigibles">${_fmtDias(s.arrastreVigente)}</strong>`
    : '';
  const prescrito = s.arrastrePrescrito > 0
    ? ` · <span style="color:var(--text-muted);" title="Días de ciclos cuya acción ya prescribió (Art. 516 LFT). Siguen registrados, pero no se suman al disponible.">${_fmtDias(s.arrastrePrescrito)} prescrito(s)</span>`
    : '';
  info.innerHTML = `Antigüedad: <strong>${s.cumplidos} año${s.cumplidos!==1?'s':''}</strong> `
    + `(cursa el ${s.anioEnCurso}º) · Ciclo ${formatDateShort(s.desde)} – ${formatDateShort(s.hasta)}: `
    + `<strong>${s.delCiclo}</strong> días al completarlo · `
    + `Devengados a hoy: <strong title="${s.transcurridos} de 365 días del ciclo × ${s.delCiclo} días">${_fmtDias(s.devengados)}</strong>`
    + arrastre + prescrito + ` · `
    + `<strong style="color:${s.saldo<0?'var(--red-warn)':'var(--green-ok)'}">Disponible: ${_fmtDias(s.saldo)} días</strong>`;
  // La prima vacacional y el aviso de días anticipados dependen del trabajador,
  // así que hay que recalcular el resumen al cambiar la selección.
  _vacCalcDias();
}

function _vacCalcDias() {
  const ini = document.getElementById('vac-ini')?.value;
  const fin = document.getElementById('vac-fin')?.value;
  const tipo = document.getElementById('vac-tipo')?.value;
  const wrap = document.getElementById('vac-resumen-wrap');
  if (!ini || !fin || !wrap) return;
  const d1 = new Date(ini + 'T00:00:00');
  const d2 = new Date(fin + 'T00:00:00');
  if (d2 < d1) { wrap.innerHTML = ''; return; }
  // Días laborables SEGÚN EL HORARIO del trabajador, no un lunes-viernes fijo:
  // a quien descansa martes se le consumían días de vacaciones en su descanso.
  const _trabSel = _VAC.trabajadores.find(x => x.id === document.getElementById('vac-trab')?.value);
  const diasHab = contarDiasLaborables(d1, d2, _trabSel);

  let prima = 0;
  const primaPct = prestacionesEmpresa().primaVacPct;
  if (tipo === 'vacacion') {
    const sel = document.getElementById('vac-trab');
    const opt = sel?.options[sel.selectedIndex];
    if (opt?.value) {
      const sd = calcSalarioDiario(parseFloat(opt.dataset.salario)||0, opt.dataset.periodo||'mensual');
      prima = sd * diasHab * primaPct;
    }
  }

  // Aviso, no bloqueo: la empresa puede adelantar días por acuerdo, pero debe
  // quedar a la vista que se está disponiendo de días que el trabajador todavía
  // no devenga. El corte se toma a la fecha de INICIO de la solicitud, no a hoy,
  // porque es cuando empieza el disfrute. El disponible ya incluye el arrastre
  // de ciclos anteriores, así que quien trae días a favor no dispara el aviso.
  let aviso = '';
  if (tipo === 'vacacion' && _trabSel) {
    const sal = _saldoVacaciones(_trabSel.id, _trabSel.fecha_ingreso, _VAC.solicitudes, d1);
    if (sal && diasHab > sal.saldo) {
      const faltan  = _fmtDias(parseFloat((diasHab - sal.saldo).toFixed(2)));
      const desglose = sal.arrastreVigente > 0
        ? `${_fmtDias(sal.arrastreVigente)} de arrastre + ${_fmtDias(sal.saldoCiclo)} devengados del ciclo ${formatDateShort(sal.desde)} – ${formatDateShort(sal.hasta)}`
        : `devengados de su ciclo ${formatDateShort(sal.desde)} – ${formatDateShort(sal.hasta)}`;
      aviso = `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--gold-border);font-size:.82rem;color:var(--amber-warn);">
        Al ${formatDateShort(ini)} tiene <strong>${_fmtDias(sal.saldo)}</strong> día(s) disponibles (${desglose}).
        Los <strong>${faltan}</strong> día(s) restantes serían vacaciones anticipadas.
      </div>`;
    }
  }

  wrap.innerHTML = `
    <div style="background:var(--gold-dim);border:1px solid var(--gold-border);border-radius:var(--radius-md);padding:12px 16px;font-size:.88rem;">
      <strong>Días hábiles: ${diasHab}</strong>
      ${prima > 0 ? ` &nbsp;·&nbsp; Prima vacacional (${(primaPct*100).toFixed(0)}%): <strong style="color:var(--green-ok)">${fmt(prima)}</strong>` : ''}
      ${aviso}
    </div>
  `;
}

async function guardarVAC() {
  const trabId = document.getElementById('vac-trab')?.value;
  const tipo   = document.getElementById('vac-tipo')?.value;
  const ini    = document.getElementById('vac-ini')?.value;
  const fin    = document.getElementById('vac-fin')?.value;
  const notas  = document.getElementById('vac-notas')?.value.trim();
  const err    = document.getElementById('vac-error');
  err.style.display = 'none';
  if (!trabId || !ini || !fin) { err.textContent = 'Selecciona trabajador, fecha inicio y fecha fin.'; err.style.display=''; return; }
  const d1 = new Date(ini+'T00:00:00'), d2 = new Date(fin+'T00:00:00');
  if (d2 < d1) { err.textContent = 'La fecha fin debe ser igual o mayor a la fecha inicio.'; err.style.display=''; return; }
  const dias = contarDiasLaborables(d1, d2, _VAC.trabajadores.find(x => x.id === trabId));
  let prima = 0;
  if (tipo === 'vacacion') {
    const sel = document.getElementById('vac-trab');
    const opt = sel?.options[sel.selectedIndex];
    if (opt?.value) {
      const sd = calcSalarioDiario(parseFloat(opt.dataset.salario)||0, opt.dataset.periodo||'mensual');
      prima = sd * dias * prestacionesEmpresa().primaVacPct;
    }
  }
  try {
    await _sbV().from('vacaciones').insert({
      empresa_id: CTX.empresa.id,
      trabajador_id: trabId,
      tipo, fecha_inicio: ini, fecha_fin: fin,
      dias, prima_vacacional: prima,
      estado: 'pendiente', notas: notas || null,
    });
    _VAC.tab = 1;
    await renderVacaciones();
  } catch(e) { err.textContent = e.message; err.style.display=''; }
}

async function aprobarVAC(id) {
  if (!(await showConfirmacion('¿Aprobar esta solicitud?'))) return;
  const s = _VAC.solicitudes.find(x => x.id === id);
  if (!s) return;
  try {
    // supabase-js no lanza: hay que revisar .error explícitamente. Si no, un
    // rechazo de RLS (p. ej. un capturista intentando aprobar) pasaría
    // desapercibido y el botón no haría nada sin explicar por qué.
    const { error } = await _sbV().from('vacaciones')
      .update({ estado: 'aprobada', aprobado_por: CTX.perfil?.nombre || CTX.user?.email })
      .eq('id', id);
    if (error) throw error;
    await _sbV().from('trabajadores').update({ ultima_vacacion: s.fecha_fin, ultima_fecha_vacaciones: s.fecha_fin }).eq('id', s.trabajador_id);
    await _sincronizarAsistenciaVAC(s);
    await renderVacaciones();
  } catch(e) {
    _errorVAC(e, 'aprobar');
  }
}

/** Muestra el error de una acción de vacaciones, distinguiendo falta de permisos. */
function _errorVAC(e, accion) {
  if (typeof esErrorDePermisos === 'function' && esErrorDePermisos(e)) {
    showToast(`No puedes ${accion} solicitudes: ${mensajeErrorPermisos(e)}`, 'error', 7000);
  } else {
    showToast('Error al ' + accion + ': ' + (e.message || e), 'error');
  }
}

// Genera un registro de asistencia por cada día del rango de la solicitud aprobada,
// para que la nómina cuente esos días como pagados (Art. 76-80 LFT).
async function _sincronizarAsistenciaVAC(s) {
  const tipoAsist = VAC_TIPO_TO_ASIST[s.tipo];
  if (!tipoAsist) return;
  const rows = [];
  const _laborables = diasLaborablesDe(_VAC.trabajadores.find(x => x.id === s.trabajador_id));
  const cur = new Date(s.fecha_inicio + 'T00:00:00');
  const fin = new Date(s.fecha_fin + 'T00:00:00');
  while (cur <= fin) {
    // Solo días LABORABLES del trabajador: mismo criterio con que se cuenta y
    // aprueba la solicitud (_vacCalcDias/guardarVAC). Si se marcaran también
    // sus días de descanso, el upsert (onConflict trabajador_id,fecha)
    // sobrescribiría el descanso semanal — en un permiso SIN goce eso
    // descontaría días de más y vulneraría el 7º día pagado (Arts. 69-73 LFT).
    if (_laborables.has(cur.getDay())) {
      rows.push({
        trabajador_id: s.trabajador_id,
        empresa_id:    s.empresa_id,
        fecha:         isoLocal(cur),
        tipo:          tipoAsist,
        observaciones: 'Generado automáticamente al aprobar solicitud de vacaciones/permiso',
      });
    }
    cur.setDate(cur.getDate() + 1);
  }
  if (rows.length) await _upsertAsistencia(rows);
}

// Elimina los registros de asistencia generados por una solicitud aprobada (ver _sincronizarAsistenciaVAC).
// Solo borra filas cuyo tipo coincide con el de la solicitud, para no afectar correcciones manuales posteriores.
async function _limpiarAsistenciaVAC(s) {
  const tipoAsist = VAC_TIPO_TO_ASIST[s.tipo];
  if (!tipoAsist) return;
  await _sbV().from('asistencia')
    .delete()
    .eq('trabajador_id', s.trabajador_id)
    .eq('tipo', tipoAsist)
    .gte('fecha', s.fecha_inicio)
    .lte('fecha', s.fecha_fin);
}

async function rechazarVAC(id) {
  if (!(await showConfirmacion('¿Rechazar esta solicitud?', { peligro:true, textoOk:'Rechazar' }))) return;
  try {
    const { error } = await _sbV().from('vacaciones').update({ estado: 'rechazada' }).eq('id', id);
    if (error) throw error;
    await renderVacaciones();
  } catch(e) { _errorVAC(e, 'rechazar'); }
}

/**
 * Constancia de vacaciones (Art. 81 LFT): antigüedad, días que corresponden
 * según la tabla legal, días ya gozados en el ciclo vigente y saldo.
 * El "ciclo vigente" es el año de aniversario (ingreso + N años) al que
 * pertenece la fecha de inicio de esta solicitud — no el año calendario.
 */
async function generarConstanciaVacaciones(solicitudId) {
  const s = _VAC.solicitudes.find(x => x.id === solicitudId);
  if (!s) return;
  if (s.estado !== 'aprobada') { alert('Solo se puede generar la constancia de una solicitud aprobada.'); return; }
  try {
    const trab = await db.getTrabajador(s.trabajador_id);
    const prest = prestacionesEmpresa();

    const ingreso  = new Date(trab.fecha_ingreso + 'T00:00:00');
    const inicioSol = new Date(s.fecha_inicio + 'T00:00:00');
    // Años completos cumplidos justo antes/al momento de esta solicitud →
    // mismo criterio que calcularFactorIntegracion() para "año en curso".
    const ciclosCumplidos = fullYears(ingreso, inicioSol);
    const antiguedadAnios = ciclosCumplidos + 1;

    const vigenciaIni = new Date(ingreso); vigenciaIni.setFullYear(ingreso.getFullYear() + ciclosCumplidos);
    const vigenciaFin = new Date(ingreso); vigenciaFin.setFullYear(ingreso.getFullYear() + ciclosCumplidos + 1); vigenciaFin.setDate(vigenciaFin.getDate() - 1);
    const iso = isoLocal;

    const diasCorresponden = vacDaysForYear(antiguedadAnios, prest.vacDiasExtra);
    // Devengado al inicio del disfrute — mismo proporcional que la pestaña de
    // Saldos y que el finiquito. Se imprime junto al total del periodo para que
    // la constancia no contradiga el saldo que ve el patrón en pantalla.
    const diasDevengados = parseFloat(propVacDays(ingreso, inicioSol, prest.vacDiasExtra).toFixed(2));

    // Se trae el histórico COMPLETO de solicitudes aprobadas, no sólo las del
    // ciclo en foco: el bloque de arrastre necesita repartir los días gozados
    // con el mismo criterio FIFO de la pestaña de Saldos. `diasGozados` se
    // sigue calculando únicamente sobre la vigencia de este periodo, que es lo
    // que el Art. 81 pide hacer constar.
    const { data: sols, error } = await _sbV().from('vacaciones')
      .select('trabajador_id,tipo,estado,dias,fecha_inicio')
      .eq('trabajador_id', trab.id)
      .eq('tipo', 'vacacion')
      .eq('estado', 'aprobada');
    if (error) throw error;

    const desdeIso = iso(vigenciaIni), hastaIso = iso(vigenciaFin);
    const diasGozados = (sols || [])
      .filter(x => String(x.fecha_inicio).slice(0,10) >= desdeIso
                && String(x.fecha_inicio).slice(0,10) <= hastaIso)
      .reduce((acc, x) => acc + (parseInt(x.dias) || 0), 0);
    const saldo = Math.max(0, diasCorresponden - diasGozados);

    // Arrastre al INICIO DEL DISFRUTE (mismo corte que diasDevengados), no a
    // hoy: la constancia documenta el estado en que el trabajador salió.
    const sal = _saldoVacaciones(trab.id, trab.fecha_ingreso, sols, inicioSol);
    const arrastre = sal && (sal.arrastreVigente > 0 || sal.arrastrePrescrito > 0)
      ? { vigente: sal.arrastreVigente, prescrito: sal.arrastrePrescrito, ciclos: sal.pendientes }
      : null;

    generateConstanciaVacacionesPDF(CTX.empresa, trab, {
      solicitud: s, antiguedadAnios, diasCorresponden, diasDevengados, diasGozados, saldo, arrastre,
      vigenciaIni: iso(vigenciaIni), vigenciaFin: iso(vigenciaFin),
    });
  } catch(e) { alert('No se pudo generar la constancia: ' + e.message); }
}

async function eliminarVAC(id) {
  if (!(await showConfirmacion('¿Eliminar esta solicitud permanentemente?', { peligro:true, textoOk:'Eliminar' }))) return;
  try {
    const s = _VAC.solicitudes.find(x => x.id === id);
    await _sbV().from('vacaciones').delete().eq('id', id);
    if (s?.estado === 'aprobada') await _limpiarAsistenciaVAC(s);
    await renderVacaciones();
  } catch(e) { alert('Error: ' + e.message); }
}

/** Etiqueta del estado de un ciclo cerrado con días pendientes. */
function _badgeCicloVAC(p) {
  const base = 'border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;';
  if (p.prescrito) {
    return `<span title="La acción para reclamarlos prescribió (Art. 516 LFT). Siguen registrados porque la prescripción es una excepción que se opone en juicio, no una extinción automática." style="background:rgba(120,120,120,.15);color:var(--text-muted);border:1px solid rgba(120,120,120,.3);${base}">Prescrito</span>`;
  }
  if (p.vencidoArt81) {
    return `<span title="Ya pasó el plazo de 6 meses que el Art. 81 LFT da al patrón para otorgarlas. El derecho sigue vigente y es exigible." style="background:rgba(217,138,43,.15);color:var(--amber-warn);border:1px solid rgba(217,138,43,.3);${base}">Fuera del plazo Art. 81</span>`;
  }
  return `<span style="background:rgba(39,174,96,.15);color:var(--green-ok);border:1px solid rgba(39,174,96,.3);${base}">En plazo</span>`;
}

/** Celda de arrastre: días exigibles y, aparte y en gris, los ya prescritos. */
function _celdaArrastreVAC(s) {
  if (!s.arrastreVigente && !s.arrastrePrescrito) return '<span style="color:var(--text-muted);">—</span>';
  const partes = [];
  if (s.arrastreVigente > 0) {
    partes.push(`<strong title="Días devengados y no gozados de ciclos ya cumplidos, todavía exigibles">${_fmtDias(s.arrastreVigente)}</strong>`);
  }
  if (s.arrastrePrescrito > 0) {
    partes.push(`<span style="color:var(--text-muted);font-size:.78rem;" title="Días de ciclos cuya acción ya prescribió (Art. 516 LFT). No se suman al disponible.">+${_fmtDias(s.arrastrePrescrito)} prescrito(s)</span>`);
  }
  return partes.join(' ');
}

function toggleDetalleVAC(i) {
  const tr = document.getElementById(`vac-det-${i}`);
  if (tr) tr.style.display = tr.style.display === 'none' ? '' : 'none';
}

function _filaSaldoVAC(r, i) {
  const s = r.s;
  const color = s.saldo < 0 ? 'var(--red-warn)' : s.saldo === 0 ? 'var(--text-muted)' : 'var(--green-ok)';

  const detalle = !s.pendientes.length ? '' : `
    <tr id="vac-det-${i}" style="display:none;">
      <td colspan="9" style="background:var(--gold-dim);padding:12px 16px;">
        <div style="font-size:.8rem;font-weight:700;margin-bottom:8px;">Ciclos cerrados con días pendientes</div>
        <table class="data-table" style="margin:0;">
          <thead><tr>
            <th>Año de servicio</th><th>Periodo</th><th>Pendientes</th>
            <th title="Fin del ciclo + 6 meses (Art. 81 LFT)">Límite para otorgarlas</th>
            <th title="Límite del Art. 81 + 1 año (Art. 516 LFT)">Prescribe</th>
            <th>Estado</th>
          </tr></thead>
          <tbody>
            ${s.pendientes.map(p => `
              <tr>
                <td>${p.anio}º</td>
                <td style="font-size:.8rem;color:var(--text-muted);">${formatDateShort(p.desde)} – ${formatDateShort(p.hasta)}</td>
                <td><strong>${_fmtDias(p.pendiente)}</strong> de ${p.delCiclo}</td>
                <td style="font-size:.82rem;">${formatDateShort(p.limiteArt81)}</td>
                <td style="font-size:.82rem;">${formatDateShort(p.prescribeArt516)}</td>
                <td>${_badgeCicloVAC(p)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </td>
    </tr>`;

  return `
    <tr>
      <td><strong>${escapeHtml(r.nombre)}</strong></td>
      <td>${formatDateShort(r.fecha_ingreso)}</td>
      <td>${s.cumplidos} año${s.cumplidos!==1?'s':''} <span style="color:var(--text-muted);font-size:.78rem;">(cursa el ${s.anioEnCurso}º)</span></td>
      <td style="font-size:.8rem;color:var(--text-muted);">${formatDateShort(s.desde)} – ${formatDateShort(s.hasta)}</td>
      <td style="color:var(--text-muted);" title="Total que corresponde al completar el ciclo (Art. 76 LFT)">${s.delCiclo}</td>
      <td title="${s.transcurridos} de 365 días transcurridos del ciclo × ${s.delCiclo} días">${_fmtDias(s.devengados)}</td>
      <td>${_celdaArrastreVAC(s)}</td>
      <td><strong style="color:${color}">${_fmtDias(s.saldo)}</strong>${s.anticipados > 0 ? `<div style="font-size:.72rem;color:var(--red-warn);">${_fmtDias(s.anticipados)} anticipado(s)</div>` : ''}</td>
      <td>${s.pendientes.length ? `<button class="btn-secondary btn-sm" onclick="toggleDetalleVAC(${i})">Detalle</button>` : ''}</td>
    </tr>${detalle}`;
}

// ═══════════════════════════════════════════════════════════════════════════
//  PRIMA VACACIONAL PERIÓDICA (Art. 80 LFT)
//
//  Distinta de la prima que se paga junto con un disfrute concreto (columna
//  `prima_vacacional` de la tabla `vacaciones`): ésta se devenga al CUMPLIR
//  cada año de servicio, se pague o no se tomen las vacaciones. Un trabajador
//  que nunca solicitó vacaciones sigue teniendo derecho a su prima, y sin este
//  tablero no había forma de verlo.
// ═══════════════════════════════════════════════════════════════════════════

/** Avisos vigentes: un renglón por trabajador con prima pendiente. */
function _primasPendientes() {
  const prest = prestacionesEmpresa();
  const hoy   = new Date();
  const pagadosPorTrab = new Map();
  (_VAC.primas || []).forEach(p => {
    if (!pagadosPorTrab.has(p.trabajador_id)) pagadosPorTrab.set(p.trabajador_id, new Set());
    pagadosPorTrab.get(p.trabajador_id).add(p.periodo_num);
  });

  return _VAC.trabajadores.map(t => {
    if (!t.fecha_ingreso) return null;
    const daily = calcSalarioDiario(parseFloat(t.salario_mensual || 0), t.periodo_salario || 'mensual');
    const aviso = primaVacacionalAviso(
      new Date(t.fecha_ingreso + 'T00:00:00'), hoy, daily,
      prest.primaVacPct, prest.vacDiasExtra, pagadosPorTrab.get(t.id) || new Set());
    return aviso ? { trab: t, ...aviso } : null;
  }).filter(Boolean)
    // Las vencidas primero, y dentro de ellas la más antigua arriba: es la que
    // lleva más tiempo sin pagarse.
    .sort((a, b) => (a.estatus === b.estatus)
      ? a.fechaAniversario - b.fechaAniversario
      : (a.estatus === 'vencida' ? -1 : 1));
}

function _renderVACPrimas(c) {
  const pendientes = _primasPendientes();
  const pagadas    = (_VAC.primas || []).length;

  if (!pendientes.length) {
    c.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon"><svg class="ic"><use href="#i-check"></use></svg></div>
        <div class="empty-state-title">Sin primas vacacionales pendientes</div>
        <p style="margin-top:8px;font-size:.82rem;color:var(--text-muted)">
          ${pagadas ? `Hay ${pagadas} prima(s) registrada(s) como pagada(s).` : 'El aviso aparece 15 días antes de cada aniversario de ingreso.'}
        </p>
      </div>`;
    return;
  }

  const BADGE = {
    vencida: '<span style="background:rgba(192,57,43,.15);color:var(--red-warn);border:1px solid rgba(192,57,43,.3);border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;">Pendiente</span>',
    proxima: '<span style="background:rgba(217,138,43,.15);color:var(--amber-warn);border:1px solid rgba(217,138,43,.3);border-radius:100px;padding:2px 10px;font-size:.75rem;font-weight:700;">Próxima</span>',
  };
  const puede = _vacPuedeAprobar();

  c.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Trabajador</th><th>Periodo</th><th>Aniversario</th><th>Días</th><th>Salario diario</th><th>Monto</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          ${pendientes.map(p => `
            <tr>
              <td><strong>${escapeHtml(p.trab.nombre)}</strong></td>
              <td>${p.periodoNum}° año</td>
              <td>${formatDateShort(p.fechaAniversario.toISOString().slice(0,10))}${
                p.estatus === 'proxima' ? ` <span style="color:var(--text-muted);font-size:.78rem;">(en ${p.diasParaAniversario} días)</span>` : ''}</td>
              <td>${Number(p.dias).toFixed(2).replace(/\.00$/,'')}</td>
              <td>${fmt(p.salarioDiario)}</td>
              <td><strong>${fmt(p.monto)}</strong></td>
              <td>${BADGE[p.estatus]}</td>
              <td>
                <button class="btn-icon" title="Recibo de prima vacacional"
                  onclick="descargarReciboPrimaVac('${p.trab.id}',${p.periodoNum})">
                  <svg class="ic"><use href="#i-download"></use></svg></button>
                ${puede ? `<button class="btn-icon" title="Registrar como pagada"
                  onclick="registrarPrimaVacPagada('${p.trab.id}',${p.periodoNum},this)">
                  <svg class="ic"><use href="#i-check"></use></svg></button>` : ''}
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p style="margin-top:12px;font-size:.8rem;color:var(--text-muted)">
      La prima corresponde a los días del periodo aniversario en foco (Art. 80 LFT).
      No incluye días arrastrados de ciclos anteriores: su prima se devengó en el año que los generó.
    </p>`;
}

/** Busca el aviso vigente de un trabajador y periodo, para no recalcularlo dos veces. */
function _primaVacDe(trabId, periodoNum) {
  return _primasPendientes().find(p => p.trab.id === trabId && p.periodoNum === periodoNum) || null;
}

async function descargarReciboPrimaVac(trabId, periodoNum) {
  try {
    const p = _primaVacDe(trabId, periodoNum);
    if (!p) { showToast('Ese aviso ya no está vigente; recarga la vista.'); return; }
    generateReciboPrimaVacacional(CTX.empresa, p.trab, {
      periodoNum: p.periodoNum, fechaAniversario: p.fechaAniversario,
      dias: p.dias, salarioDiario: p.salarioDiario, primaPct: p.primaPct,
      monto: p.monto, fechaPago: new Date(),
    });
  } catch(e) { showError(e); }
}

async function registrarPrimaVacPagada(trabId, periodoNum, btn) {
  const p = _primaVacDe(trabId, periodoNum);
  if (!p) { showToast('Ese aviso ya no está vigente; recarga la vista.'); return; }

  const ok = await showConfirmacion({
    titulo: 'Registrar prima vacacional como pagada',
    mensaje: `Se registrará el pago de ${fmt(p.monto)} a ${p.trab.nombre} por su ${p.periodoNum}° año de servicio. El aviso dejará de aparecer.`,
    textoConfirmar: 'Registrar pago',
  });
  if (!ok) return;

  btnCargando(btn, 'Guardando…');
  try {
    const { error } = await _sbV().from('prima_vacacional_pagos').insert({
      empresa_id:        CTX.empresa.id,
      trabajador_id:     trabId,
      periodo_num:       p.periodoNum,
      fecha_aniversario: p.fechaAniversario.toISOString().slice(0,10),
      dias:              p.dias,
      salario_diario:    p.salarioDiario,
      prima_pct:         p.primaPct,
      monto:             p.monto,
    });
    // El UNIQUE(trabajador_id, periodo_num) es la red real contra el doble
    // pago: dos pestañas abiertas podrían intentarlo a la vez.
    if (error) {
      if (error.code === '23505') { showToast('Esa prima ya estaba registrada como pagada.'); }
      else throw error;
    } else {
      showToast('Prima vacacional registrada como pagada.');
    }
    await renderVacaciones();
    switchVACTab(4);
  } catch(e) {
    showError(e);
    if (typeof btnRestaurar === 'function') btnRestaurar(btn);
  }
}

function _renderVACSaldos(c) {
  const vacExtra = prestacionesEmpresa().vacDiasExtra;
  const rows = _VAC.trabajadores
    .map(t => ({ ...t, s: _saldoVacaciones(t.id, t.fecha_ingreso, _VAC.solicitudes) }))
    .filter(r => r.s);

  c.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>
          <th>Trabajador</th><th>Ingreso</th><th>Antigüedad</th><th>Ciclo vigente</th>
          <th>Días del ciclo</th><th>Devengados a hoy</th><th>Arrastre</th><th>Disponible</th><th></th>
        </tr></thead>
        <tbody>
          ${rows.map((r, i) => _filaSaldoVAC(r, i)).join('')}
        </tbody>
      </table>
    </div>
    <div style="margin-top:10px;font-size:.78rem;color:var(--text-muted);line-height:1.6;">
      <strong>Días del ciclo:</strong> los que otorga el Art. 76 LFT por el año de servicio <strong>en curso</strong>${vacExtra > 0 ? ' + ' + vacExtra + ' día(s) adicionales otorgados por la empresa' : ''}, exigibles al cumplirse el aniversario.<br>
      <strong>Devengados a hoy:</strong> la parte proporcional ya generada según los días transcurridos del ciclo — es el mismo criterio con que se pagan las vacaciones del año en curso en un finiquito.<br>
      <strong>Arrastre:</strong> días devengados y no gozados de ciclos ya cumplidos. <strong>No caducan</strong>: el plazo de 6 meses del Art. 81 LFT es el que tiene el patrón para otorgarlas, no una fecha en que el derecho se extinga. Los días cuya acción ya prescribió (Art. 516 LFT) se marcan aparte y no se suman al disponible, pero se conservan a la vista: la prescripción es una excepción que se opone en juicio, y la carga de probar que las vacaciones se otorgaron es del patrón (Arts. 784 y 804-805 LFT).<br>
      <strong>Disponible:</strong> arrastre exigible + devengado del ciclo vigente. Lo gozado descuenta primero los ciclos más antiguos, que son los que la empresa debe saldar antes.
    </div>
  `;
}
