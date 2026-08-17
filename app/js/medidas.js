/**
 * Capital Humano MX — Medidas Disciplinarias
 *
 * Suspensiones y amonestaciones impuestas mediante acta administrativa.
 *
 * El módulo disciplinario levanta el acta: describe la falta, la funda y
 * apercibe. Éste registra la consecuencia: qué castigo se impuso, con qué
 * norma, por cuántos días y si se respetaron los dos límites del art. 423
 * fr. X LFT — el tope de OCHO DÍAS y el derecho de la persona trabajadora a
 * SER OÍDA ANTES de que se aplique la sanción.
 *
 * OJO — no confundir con la suspensión de los arts. 42, 43 y 45 LFT
 * (enfermedad contagiosa, prisión preventiva, falta de documentos…). Esa no
 * es un castigo: es una causa legal que suspende las obligaciones sin
 * responsabilidad para nadie, y vive en Trabajadores → Documentos operativos
 * (`showModalSuspension`, operativos.js).
 *
 * Depende de: app.js (CTX, eid, navigate, showModal, closeModal, showToast,
 * showConfirmacion, btnCargando/btnRestaurar, escapeHtml, formatDateShort,
 * showError, friendlyError, _navGen/_navStale), db.js, calculo.js
 * (formatDateLong), pdfs_operativos.js (generateNotificacionSancion),
 * whatsapp.js (htmlBotonWhatsApp).
 */

// ═══════════════════════════════════════════════════════════════════════════
//  CATÁLOGO
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Escala disciplinaria del art. 423 fr. X, en el mismo orden en que la declara
 * el Reglamento Interior de Trabajo que genera el sistema (pdfs_compliance.js).
 * La rescisión no está aquí: no es una medida correctiva sino la terminación
 * de la relación, y tiene su propio módulo.
 */
const MEDIDAS_CATALOGO = {
  amonestacion_verbal:  {
    label: 'Amonestación verbal',
    corto: 'Verbal',
    cls:   'badge-amon',
    ayuda: 'Llamada de atención sin efecto económico. Se documenta para acreditar la progresividad de la disciplina.',
  },
  amonestacion_escrita: {
    label: 'Amonestación por escrito',
    corto: 'Escrita',
    cls:   'badge-amon',
    ayuda: 'Llamada de atención con copia al expediente. Sin efecto económico.',
  },
  suspension: {
    label: 'Suspensión sin goce de salario',
    corto: 'Suspensión',
    cls:   'badge-susp',
    ayuda: 'Máximo OCHO DÍAS (art. 423 fr. X LFT). Los días no se devengan; no es un descuento del art. 110.',
  },
};

const MEDIDA_TOPE_DIAS = 8;   // Art. 423 fr. X LFT — no admite pacto en contrario

const _DIAS_NOMBRE = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

const _hoyISO = () => new Date().toISOString().split('T')[0];

// ═══════════════════════════════════════════════════════════════════════════
//  CÁLCULO DE LOS DÍAS SUSPENDIDOS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ¿Es día laborable para esta persona?
 *
 * Mismo criterio que usa el registro diario de asistencia: si el trabajador
 * tiene `dias_semana` capturados, manda ese arreglo; si no, se asume lunes a
 * viernes descontando su `dia_descanso`. Importa porque suspender a alguien
 * su día de descanso no lo sanciona —ese día no iba a trabajar y se le paga
 * igual (arts. 69-72 LFT)—, así que una "suspensión de 3 días" que cae en
 * sábado y domingo se convierte en una suspensión de un día real.
 */
function _esDiaLaborable(trab, fechaISO) {
  const d      = new Date(fechaISO + 'T00:00:00');
  const nombre = _DIAS_NOMBRE[d.getDay()];
  if (Array.isArray(trab?.dias_semana) && trab.dias_semana.length) {
    return trab.dias_semana.includes(nombre);
  }
  if (trab?.dia_descanso && trab.dia_descanso === nombre) return false;
  return d.getDay() !== 0 && d.getDay() !== 6;
}

/**
 * Fechas concretas de una suspensión de N días a partir de `inicio`.
 * Devuelve { fechas, fin } saltando descansos y festivos oficiales.
 *
 * El límite de 120 días naturales es una red contra un bucle infinito si un
 * trabajador quedara sin ningún día laborable. Da holgura suficiente para el
 * peor caso realista —ocho días de suspensión a quien sólo labora un día a la
 * semana, con festivos de por medio—; quien llama debe verificar de todas
 * formas que `fechas.length` sea el pedido, porque devolver menos días de los
 * impuestos sin decirlo dejaría la sanción a medias.
 */
function calcularDiasSuspension(trab, inicioISO, dias) {
  const fechas = [];
  const cur = new Date(inicioISO + 'T00:00:00');
  let guardas = 0;
  while (fechas.length < dias && guardas++ < 120) {
    const iso = cur.toISOString().split('T')[0];
    const esFest = typeof _esFestivoDia === 'function' ? _esFestivoDia(iso) : false;
    if (_esDiaLaborable(trab, iso) && !esFest) fechas.push(iso);
    cur.setDate(cur.getDate() + 1);
  }
  return { fechas, fin: fechas[fechas.length - 1] || inicioISO };
}

/**
 * Avance de la suspensión, derivado de las fechas (no se almacena).
 * Para las amonestaciones no hay periodo: quedan como aplicadas.
 */
function estadoMedida(m) {
  if (m.estado === 'cancelada') return { clave:'cancelada', label:'Cancelada', color:'var(--text-muted)' };
  if (m.tipo !== 'suspension')  return { clave:'aplicada',  label:'Aplicada',  color:'var(--text-secondary)' };
  const hoy = _hoyISO();
  if (m.fecha_inicio && hoy <  m.fecha_inicio) return { clave:'programada', label:'Programada', color:'var(--accent)' };
  if (m.fecha_fin    && hoy >  m.fecha_fin)    return { clave:'cumplida',   label:'Cumplida',   color:'var(--green-ok)' };
  return { clave:'en_curso', label:'En curso', color:'var(--red-warn)' };
}

/**
 * Días que faltan del mes del art. 517 fr. I contados desde la fecha del acta.
 * Negativo = la facultad de sancionar pudo prescribir.
 */
function _diasParaPrescribir(fechaActaISO) {
  if (!fechaActaISO) return null;
  const vence = new Date(fechaActaISO + 'T00:00:00');
  vence.setMonth(vence.getMonth() + 1);            // un mes calendario, no 30 días
  const hoy = new Date(_hoyISO() + 'T00:00:00');
  return Math.floor((vence - hoy) / 86400000);
}

// ═══════════════════════════════════════════════════════════════════════════
//  VISTA
// ═══════════════════════════════════════════════════════════════════════════

async function renderMedidas() {
  const _gen = typeof _navGen !== 'undefined' ? _navGen : 0;
  try {
    const [medidas, trabajadores] = await Promise.all([
      db.getMedidasDisciplinarias(),
      db.getTrabajadores(),
    ]);
    if (typeof _navStale === 'function' && _navStale(_gen)) return;
    window._trabListMedidas = trabajadores;

    const vigentes  = medidas.filter(m => m.estado === 'vigente');
    const susp      = vigentes.filter(m => m.tipo === 'suspension');
    const enCurso   = susp.filter(m => estadoMedida(m).clave === 'en_curso').length;
    const program   = susp.filter(m => estadoMedida(m).clave === 'programada').length;
    const anio      = new Date().getFullYear();
    const diasAnio  = susp
      .filter(m => String(m.fecha_inicio || '').startsWith(String(anio)))
      .reduce((s, m) => s + (parseInt(m.dias) || 0), 0);
    const amonest   = vigentes.filter(m => m.tipo !== 'suspension').length;

    const sinAudiencia = vigentes.filter(m => !m.oido_previamente).length;
    const sinRIT = !CTX.empresa?.rit_depositado || !CTX.empresa?.rit_fecha_deposito;
    const conRIT = vigentes.some(m => m.fundamento === 'rit');

    const main = eid('main-view');
    main.innerHTML = `
      <div class="view-header animate-in">
        <div>
          <div class="view-title">Medidas Disciplinarias</div>
          <div class="view-subtitle">Art. 423 fracc. X LFT — suspensión máxima de ocho días y derecho a ser oído antes de aplicar la sanción</div>
        </div>
        <button class="btn-primary" onclick="showModalMedida()"><svg class="ic"><use href="#i-plus"></use></svg> Registrar sanción</button>
      </div>

      ${_avisosMedidas({ sinRIT, conRIT, sinAudiencia })}

      <div class="kpi-grid animate-in">
        <div class="kpi-card">
          <div class="kpi-icon"><svg class="ic"><use href="#i-alert"></use></svg></div>
          <div class="kpi-num" style="${enCurso ? 'color:var(--red-warn);' : ''}">${enCurso}</div>
          <div class="kpi-label">Suspensiones en curso</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><svg class="ic"><use href="#i-calendar"></use></svg></div>
          <div class="kpi-num">${program}</div>
          <div class="kpi-label">Suspensiones programadas</div>
        </div>
        <div class="kpi-card" title="Días de suspensión impuestos en ${anio}. Cada sanción tiene su propio tope de ocho días; este total es acumulado del año.">
          <div class="kpi-icon"><svg class="ic"><use href="#i-bar"></use></svg></div>
          <div class="kpi-num">${diasAnio}</div>
          <div class="kpi-label">Días suspendidos en ${anio}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon"><svg class="ic"><use href="#i-file"></use></svg></div>
          <div class="kpi-num">${amonest}</div>
          <div class="kpi-label">Amonestaciones vigentes</div>
        </div>
      </div>

      <div class="search-bar animate-in">
        <select class="form-select" style="max-width:220px;" id="filtro-med-trab" onchange="filtrarMedidas()">
          <option value="">Todos los trabajadores</option>
          ${trabajadores.map(t=>`<option value="${t.id}">${escapeHtml(t.nombre)}</option>`).join('')}
        </select>
        <select class="form-select" style="max-width:220px;" id="filtro-med-tipo" onchange="filtrarMedidas()">
          <option value="">Todas las medidas</option>
          ${Object.entries(MEDIDAS_CATALOGO).map(([v,c])=>`<option value="${v}">${c.label}</option>`).join('')}
        </select>
        <select class="form-select" style="max-width:180px;" id="filtro-med-estado" onchange="filtrarMedidas()">
          <option value="">Todos los estados</option>
          <option value="en_curso">En curso</option>
          <option value="programada">Programada</option>
          <option value="cumplida">Cumplida</option>
          <option value="aplicada">Aplicada</option>
          <option value="cancelada">Cancelada</option>
        </select>
      </div>

      <div class="table-wrap animate-in">
        <table class="data-table" id="tabla-medidas">
          <thead><tr>
            <th scope="col">Trabajador</th>
            <th scope="col">Medida</th>
            <th scope="col">Falta sancionada</th>
            <th scope="col">Fundamento</th>
            <th scope="col">Periodo</th>
            <th scope="col">Estado</th>
            <th scope="col">Audiencia previa</th>
            <th scope="col">Acciones</th>
          </tr></thead>
          <tbody>
            ${medidas.length === 0 ? _filaVaciaMedidas() : medidas.map(_filaMedida).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch(e) {
    // La tabla no existe hasta que se aplique la migración 55; el módulo se
    // degrada con un mensaje claro en vez de un error críptico.
    if (/medidas_disciplinarias/.test(e?.message || '')) {
      eid('main-view').innerHTML = `
        <div class="view-header animate-in"><div><div class="view-title">Medidas Disciplinarias</div></div></div>
        <div class="alert alert-warn animate-in">
          <svg class="ic"><use href="#i-alert"></use></svg>
          <span>Este módulo necesita la migración <strong>55_migration_medidas_disciplinarias.sql</strong>.
          Ejecútala en Supabase → SQL Editor y vuelve a entrar.</span>
        </div>`;
      return;
    }
    showError(e);
  }
}

function _filaVaciaMedidas() {
  return `<tr><td colspan="8">
    <div class="empty-state">
      <div class="empty-state-icon"><svg class="ic"><use href="#i-check-circle"></use></svg></div>
      <div class="empty-state-title">Sin sanciones registradas</div>
      <div style="font-size:.85rem;max-width:520px;margin:0 auto;line-height:1.6;">Las suspensiones y amonestaciones
      se imponen a partir de un acta administrativa ya levantada. Levanta el acta en Actas Administrativas y
      regresa aquí para registrar la sanción.</div>
    </div></td></tr>`;
}

function _avisosMedidas({ sinRIT, conRIT, sinAudiencia }) {
  const avisos = [];
  if (conRIT && sinRIT) {
    avisos.push(`<div class="alert alert-warn animate-in" style="align-items:flex-start;">
      <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
      <span>Hay sanciones fundadas en el <strong>Reglamento Interior de Trabajo</strong> y la empresa no lo tiene
      registrado como depositado ante el Centro Federal de Conciliación y Registro Laboral. El artículo 425 de la LFT
      establece que el reglamento <strong>surte efectos a partir de la fecha de su depósito</strong>: sin él, esas
      sanciones se quedan sin norma que invocar. Puedes generarlo y registrar el depósito en
      <a href="#empresa" style="color:var(--accent);">Mi Empresa</a>.</span>
    </div>`);
  }
  if (sinAudiencia) {
    avisos.push(`<div class="alert alert-danger animate-in" style="align-items:flex-start;">
      <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
      <span><strong>${sinAudiencia} sanción(es) sin constancia de audiencia previa.</strong>
      El artículo 423 fracción X de la LFT concede a la persona trabajadora el derecho a
      <strong>ser oída antes</strong> de que se aplique la sanción. Sin esa constancia, la medida es lo primero
      que se combate.</span>
    </div>`);
  }
  return avisos.join('');
}

function _filaMedida(m) {
  const cfg = MEDIDAS_CATALOGO[m.tipo] || { label:m.tipo, cls:'badge' };
  const est = estadoMedida(m);
  const acta = m.actas || {};
  const cancelada = m.estado === 'cancelada';

  const periodo = m.tipo === 'suspension'
    ? `<div>${formatDateShort(m.fecha_inicio)} → ${formatDateShort(m.fecha_fin)}</div>
       <div style="font-size:.72rem;color:var(--text-muted);">${m.dias} día${m.dias === 1 ? '' : 's'} sin goce</div>`
    : '<span style="color:var(--text-muted);">—</span>';

  const fundamento = m.fundamento === 'rit'
    ? `<div>Reglamento Interior</div>`
    : `<div>Ley Federal del Trabajo</div>`;

  const msgWa = m.tipo === 'suspension'
    ? `Hola ${m.trabajadores?.nombre || ''}, se te notifica la suspensión sin goce de salario por ${m.dias} día(s), del ${formatDateShort(m.fecha_inicio)} al ${formatDateShort(m.fecha_fin)}, derivada del acta administrativa del ${formatDateShort(acta.fecha)}. Pasa a firmar la notificación correspondiente.`
    : `Hola ${m.trabajadores?.nombre || ''}, se te notifica una amonestación derivada del acta administrativa del ${formatDateShort(acta.fecha)}. Pasa a firmar la notificación correspondiente.`;

  return `<tr data-trab="${m.trabajador_id}" data-tipo="${m.tipo}" data-estado="${est.clave}"
              style="${cancelada ? 'opacity:.55;' : ''}">
    <td><strong>${escapeHtml(m.trabajadores?.nombre) || '—'}</strong>
        <div style="font-size:.72rem;color:var(--text-muted);">${escapeHtml(m.trabajadores?.puesto) || ''}</div></td>
    <td><span class="badge ${cfg.cls}">${cfg.corto || cfg.label}</span></td>
    <td style="font-size:.82rem;color:var(--text-muted);">
      ${escapeHtml(acta.tipo_falta_label || acta.tipo_falta) || '—'}
      <div style="font-size:.72rem;">Acta del ${formatDateShort(acta.fecha)}</div>
    </td>
    <td style="font-size:.82rem;">
      ${fundamento}
      <div style="font-size:.72rem;color:var(--text-muted);">${escapeHtml(m.fundamento_detalle) || ''}</div>
    </td>
    <td style="font-size:.82rem;">${periodo}</td>
    <td><span style="color:${est.color};font-weight:600;font-size:.82rem;">${est.label}</span>
        ${cancelada && m.motivo_cancelacion ? `<div style="font-size:.7rem;color:var(--text-muted);">${escapeHtml(m.motivo_cancelacion)}</div>` : ''}</td>
    <td style="font-size:.82rem;">${m.oido_previamente
      ? `<span style="color:var(--green-ok);">✓ Sí</span>${m.fecha_audiencia ? `<div style="font-size:.7rem;color:var(--text-muted);">${formatDateShort(m.fecha_audiencia)}</div>` : ''}`
      : '<span style="color:var(--red-warn);">✗ No consta</span>'}</td>
    <td><div class="actions">
      <button class="btn-secondary btn-sm" onclick="descargarNotificacionSancion('${m.id}')">PDF</button>
      <button class="btn-secondary btn-sm" onclick="reDescargarActa('${m.acta_id}','${m.trabajador_id}')">Acta</button>
      ${cancelada ? '' : `<button class="btn-secondary btn-sm" onclick="cancelarMedida('${m.id}')">Cancelar</button>`}
      <button class="btn-secondary btn-sm" onclick="navigate('empleado','${m.trabajador_id}')">Ver perfil</button>
      ${cancelada ? '' : htmlBotonWhatsApp(m.trabajadores?.telefono, msgWa, { ocultarSiFalta: true })}
    </div></td>
  </tr>`;
}

function filtrarMedidas() {
  const trab   = eid('filtro-med-trab')?.value;
  const tipo   = eid('filtro-med-tipo')?.value;
  const estado = eid('filtro-med-estado')?.value;
  document.querySelectorAll('#tabla-medidas tbody tr[data-trab]').forEach(tr => {
    const ok = (!trab   || tr.dataset.trab   === trab)
            && (!tipo   || tr.dataset.tipo   === tipo)
            && (!estado || tr.dataset.estado === estado);
    tr.style.display = ok ? '' : 'none';
  });
}

// ═══════════════════════════════════════════════════════════════════════════
//  ALTA DE LA SANCIÓN
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Modal para imponer una sanción.
 *
 * `actaPresel` la usa el botón "Sancionar" de Actas Administrativas para
 * llegar con el acta ya elegida.
 */
async function showModalMedida(actaPresel) {
  let actas;
  try {
    // Los trabajadores se cargan aquí y no sólo en renderMedidas: el botón
    // "Sancionar" de Actas Administrativas abre este modal sin haber pasado
    // por la vista, y sin `dias_semana`/`dia_descanso` el cálculo de los días
    // suspendidos caería en el supuesto genérico de lunes a viernes.
    const [a, trabs] = await Promise.all([
      db.getActasSinMedida(),
      window._trabListMedidas ? Promise.resolve(window._trabListMedidas) : db.getTrabajadores(),
    ]);
    actas = a;
    window._trabListMedidas = trabs;
  } catch (e) { showToast(_errorMedida(e), 'error', 8000); return; }

  if (!actas.length) {
    showToast('No hay actas administrativas sin sanción registrada. La sanción se impone a partir de un acta ya levantada.', 'info', 7000);
    return;
  }
  window._actasParaMedida = actas;

  showModal(`
    <div class="modal animate-in" style="max-width:720px;">
      <div class="modal-header">
        <div>
          <div class="modal-title">Registrar sanción disciplinaria</div>
          <p style="font-size:.8rem;color:var(--text-muted);margin-top:3px;">Art. 423 fracc. X LFT y Reglamento Interior de Trabajo</p>
        </div>
        <button class="modal-close" onclick="closeModal()">×</button>
      </div>

      <div class="alert alert-info" style="align-items:flex-start;margin-bottom:16px;">
        <svg class="ic" style="flex-shrink:0;"><use href="#i-info"></use></svg>
        <span>La sanción se impone <strong>a partir de un acta administrativa ya levantada</strong>: el acta es la que
        acredita la falta, la fecha y que se oyó a la persona trabajadora. Si la falta aún no tiene acta,
        levántala primero en Actas Administrativas.</span>
      </div>

      <div class="form-grid">
        <div class="form-group span-2">
          <label class="form-label" for="md-acta">Acta administrativa <span class="req">*</span></label>
          <select id="md-acta" class="form-select" required aria-required="true" onchange="_medidaActaCambio()">
            <option value="">— Seleccionar el acta que documenta la falta —</option>
            ${actas.map(a => `<option value="${a.id}" ${a.id === actaPresel ? 'selected' : ''}>
              ${escapeHtml(a.trabajadores?.nombre)} — ${escapeHtml(a.tipo_falta_label || a.tipo_falta || 'falta')} — ${formatDateShort(a.fecha)}
            </option>`).join('')}
          </select>
        </div>

        <div class="form-group span-2" id="md-acta-detalle"></div>

        <div class="form-group">
          <label class="form-label" for="md-tipo">Medida a imponer <span class="req">*</span></label>
          <select id="md-tipo" class="form-select" required aria-required="true" onchange="_medidaTipoCambio()">
            ${Object.entries(MEDIDAS_CATALOGO).map(([v,c]) =>
              `<option value="${v}">${c.label}</option>`).join('')}
          </select>
          <div class="helper-text" id="md-tipo-ayuda">${MEDIDAS_CATALOGO.amonestacion_verbal.ayuda}</div>
        </div>

        <div class="form-group">
          <label class="form-label" for="md-fundamento">Norma en que se funda <span class="req">*</span></label>
          <select id="md-fundamento" class="form-select" onchange="_medidaFundamentoCambio()">
            <option value="rit">Reglamento Interior de Trabajo</option>
            <option value="lft">Ley Federal del Trabajo</option>
          </select>
        </div>

        <div class="form-group span-2">
          <label class="form-label" for="md-fundamento-det">Precepto o cláusula</label>
          <input id="md-fundamento-det" type="text" class="form-input"
                 value="Art. 423 fracc. X LFT y disposiciones disciplinarias del Reglamento Interior de Trabajo"
                 oninput="this.dataset.tocado='1'"
                 placeholder="Ej. Cláusula 32 del Reglamento Interior de Trabajo" />
          <div id="md-aviso-rit" class="alert alert-warn" style="display:none;margin-top:8px;font-size:.8rem;"></div>
        </div>

        <div class="form-group" id="md-wrap-inicio" style="display:none;">
          <label class="form-label" for="md-inicio">Inicia el <span class="req">*</span></label>
          <input id="md-inicio" type="date" class="form-input" value="${_hoyISO()}" onchange="_medidaRecalcular()" />
        </div>
        <div class="form-group" id="md-wrap-dias" style="display:none;">
          <label class="form-label" for="md-dias">Días de suspensión <span class="req">*</span></label>
          <input id="md-dias" type="number" class="form-input" min="1" max="${MEDIDA_TOPE_DIAS}" step="1" value="1"
                 onchange="_medidaRecalcular()" oninput="_medidaRecalcular()" />
          <div class="helper-text">Tope legal: ${MEDIDA_TOPE_DIAS} días (art. 423 fracc. X LFT).</div>
        </div>
        <div class="form-group span-2" id="md-preview-dias" style="display:none;"></div>

        <div class="form-group span-2">
          <label class="form-label" style="display:flex;align-items:center;gap:8px;text-transform:none;font-size:.85rem;">
            <input type="checkbox" id="md-oido" style="width:15px;height:15px;accent-color:var(--gold-primary);" />
            Se oyó a la persona trabajadora <strong>antes</strong> de aplicar la sanción
          </label>
          <div class="helper-text">Art. 423 fracc. X LFT. Si el acta recogió su manifestación, esa diligencia es la audiencia.</div>
        </div>

        <div class="form-group">
          <label class="form-label" for="md-fecha-audiencia">Fecha de la audiencia</label>
          <input id="md-fecha-audiencia" type="date" class="form-input" />
        </div>
        <div class="form-group">
          <label class="form-label" for="md-notificada">Se notifica el</label>
          <input id="md-notificada" type="date" class="form-input" value="${_hoyISO()}" />
        </div>

        <div class="form-group span-2">
          <label class="form-label" for="md-obs">Observaciones</label>
          <textarea id="md-obs" class="form-textarea" rows="2"
            placeholder="Antecedentes considerados para graduar la sanción, compromisos asumidos, etc."></textarea>
        </div>

        <div class="form-group span-2" id="md-wrap-asistencia" style="display:none;">
          <label class="form-label" style="display:flex;align-items:center;gap:8px;text-transform:none;font-size:.85rem;">
            <input type="checkbox" id="md-marcar-asistencia" checked style="width:15px;height:15px;accent-color:var(--gold-primary);" />
            Marcar los días suspendidos en el control de asistencia
          </label>
          <div class="helper-text">Necesario para que la nómina no pague esos días. Se registran con tipo
          "Suspensión disciplinaria", no como permiso: el permiso lo pide el trabajador, la suspensión se le impone.</div>
        </div>
      </div>

      <div id="md-error" class="error-msg" role="alert" style="display:none;margin-bottom:8px;"></div>
      <div class="modal-footer">
        <button class="btn-secondary" onclick="closeModal()">Cancelar</button>
        <button class="btn-primary" onclick="handleGuardarMedida(this)">Registrar y generar notificación</button>
      </div>
    </div>
  `);

  _medidaTipoCambio();
  _medidaActaCambio();
}

/** Acta elegida (del arreglo cacheado). */
function _medidaActaSel() {
  const id = eid('md-acta')?.value;
  return (window._actasParaMedida || []).find(a => a.id === id) || null;
}

/**
 * Al elegir el acta: muestra su resumen, prellena la audiencia si el acta
 * recogió la manifestación del trabajador y avisa si el mes del art. 517
 * fr. I ya corrió.
 */
function _medidaActaCambio() {
  const box  = eid('md-acta-detalle');
  const acta = _medidaActaSel();
  if (!box) return;
  if (!acta) { box.innerHTML = ''; _medidaRecalcular(); return; }

  // El acta es la audiencia cuando recogió lo que la persona manifestó.
  const hayManifestacion = !!String(acta.manifestacion_trabajador || '').trim();
  const chk = eid('md-oido');
  if (chk) chk.checked = hayManifestacion;
  const fa = eid('md-fecha-audiencia');
  if (fa && hayManifestacion) fa.value = acta.fecha;

  const restantes = _diasParaPrescribir(acta.fecha);
  let avisoPrescripcion = '';
  if (restantes !== null && restantes < 0) {
    avisoPrescripcion = `<div class="alert alert-danger" style="margin-top:10px;align-items:flex-start;">
      <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
      <span><strong>La facultad de sancionar pudo haber prescrito.</strong> El artículo 517 fracción I de la LFT
      concede al patrón <strong>un mes</strong> para disciplinar las faltas, contado desde el día siguiente a aquel
      en que tuvo conocimiento de la causa. El acta es del ${formatDateShort(acta.fecha)}.</span></div>`;
  } else if (restantes !== null && restantes <= 7) {
    avisoPrescripcion = `<div class="alert alert-warn" style="margin-top:10px;align-items:flex-start;">
      <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
      <span>Quedan <strong>${restantes} día(s)</strong> del mes del art. 517 fracc. I LFT para sancionar esta falta.</span></div>`;
  }

  box.innerHTML = `
    <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;padding:12px 14px;">
      <div style="font-size:.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;">Falta documentada en el acta</div>
      <div style="font-size:.88rem;font-weight:600;">${escapeHtml(acta.tipo_falta_label || acta.tipo_falta) || '—'}</div>
      <div style="font-size:.8rem;color:var(--text-secondary);margin-top:4px;">${escapeHtml(acta.causal) || ''}</div>
      ${acta.descripcion ? `<div style="font-size:.78rem;color:var(--text-muted);margin-top:6px;">${escapeHtml(String(acta.descripcion).slice(0, 260))}${String(acta.descripcion).length > 260 ? '…' : ''}</div>` : ''}
      <div style="font-size:.75rem;color:${hayManifestacion ? 'var(--green-ok)' : 'var(--red-warn)'};margin-top:8px;">
        ${hayManifestacion
          ? '✓ El acta recoge la manifestación del trabajador: sirve como audiencia previa.'
          : '✗ El acta no recoge manifestación del trabajador. Si no se le oyó antes, la sanción es impugnable (art. 423 fracc. X LFT).'}
      </div>
    </div>
    ${avisoPrescripcion}`;

  _medidaRecalcular();
}

function _medidaTipoCambio() {
  const tipo = eid('md-tipo')?.value;
  const esSusp = tipo === 'suspension';
  ['md-wrap-inicio','md-wrap-dias','md-wrap-asistencia'].forEach(id => {
    const el = eid(id); if (el) el.style.display = esSusp ? '' : 'none';
  });
  const prev = eid('md-preview-dias');
  if (prev) prev.style.display = esSusp ? '' : 'none';
  const ayuda = eid('md-tipo-ayuda');
  if (ayuda) ayuda.textContent = MEDIDAS_CATALOGO[tipo]?.ayuda || '';
  _medidaRecalcular();
}

function _medidaFundamentoCambio() {
  const det = eid('md-fundamento-det');
  const fundamento = eid('md-fundamento')?.value;
  if (det && !det.dataset.tocado) {
    det.value = fundamento === 'rit'
      ? 'Art. 423 fracc. X LFT y disposiciones disciplinarias del Reglamento Interior de Trabajo'
      : 'Art. 423 fracc. X LFT';
  }
  _avisarRITMedida();
}

/**
 * Mismo criterio que el acta administrativa: si la sanción se apoya en el RIT
 * y el reglamento no está depositado, se avisa al elegir —no al guardar— para
 * que el patrón alcance a cambiar el fundamento (art. 425 LFT).
 */
function _avisarRITMedida() {
  const box = eid('md-aviso-rit');
  if (!box) return;
  const sinRIT = !CTX.empresa?.rit_depositado || !CTX.empresa?.rit_fecha_deposito;
  if (eid('md-fundamento')?.value === 'rit' && sinRIT) {
    box.innerHTML = 'La empresa no tiene registrado el depósito de su Reglamento Interior de Trabajo. El artículo 425 ' +
      'de la LFT establece que el reglamento surte efectos a partir de la fecha de su depósito ante el Centro Federal ' +
      'de Conciliación y Registro Laboral: sin depósito, la sanción se sostiene únicamente en las obligaciones que la ' +
      'propia Ley impone. Puedes generarlo y registrar el depósito en Mi Empresa.';
    box.style.display = '';
  } else {
    box.style.display = 'none';
  }
}

/** Recalcula y muestra las fechas exactas que quedarían suspendidas. */
function _medidaRecalcular() {
  _avisarRITMedida();
  const box = eid('md-preview-dias');
  if (!box) return;
  if (eid('md-tipo')?.value !== 'suspension') { box.innerHTML = ''; return; }

  const acta   = _medidaActaSel();
  const inicio = eid('md-inicio')?.value;
  let dias     = parseInt(eid('md-dias')?.value, 10);

  if (!acta || !inicio || !dias || dias < 1) { box.innerHTML = ''; return; }

  if (dias > MEDIDA_TOPE_DIAS) {
    box.innerHTML = `<div class="alert alert-danger" style="align-items:flex-start;">
      <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
      <span><strong>La suspensión no puede exceder de ocho días.</strong> El artículo 423 fracción X de la LFT lo
      prohíbe expresamente y no admite pacto en contrario: una suspensión más larga no es una sanción severa,
      es una sanción ilegal.</span></div>`;
    return;
  }

  const trab = (window._trabListMedidas || []).find(t => t.id === acta.trabajador_id) || {};
  const { fechas, fin } = calcularDiasSuspension(trab, inicio, dias);

  const avisoAnterior = inicio < acta.fecha
    ? `<div class="alert alert-warn" style="margin-top:8px;align-items:flex-start;">
         <svg class="ic" style="flex-shrink:0;"><use href="#i-alert"></use></svg>
         <span>La suspensión iniciaría <strong>antes</strong> del acta que la documenta
         (${formatDateShort(acta.fecha)}). Una sanción no puede ejecutarse antes de imponerse.</span></div>`
    : '';

  box.innerHTML = `
    <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;padding:12px 14px;">
      <div style="font-size:.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px;">
        Días que quedarán suspendidos
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${fechas.map(f => `<span class="badge badge-susp">${formatDateShort(f)}</span>`).join('')}
      </div>
      <div style="font-size:.75rem;color:var(--text-muted);margin-top:8px;">
        Del ${formatDateShort(inicio)} al ${formatDateShort(fin)}. Se saltan los días de descanso y los festivos
        oficiales: suspender un día que la persona no iba a trabajar no la sanciona, y ese día se le paga igual
        (arts. 69-72 LFT).
      </div>
    </div>
    ${avisoAnterior}`;
}

async function handleGuardarMedida(btn) {
  // Los elementos se resuelven al vuelo, no se capturan: showConfirmacion
  // reemplaza el innerHTML del contenedor de modales y lo restaura después,
  // así que cualquier referencia tomada antes de una confirmación apunta a un
  // nodo ya desprendido del documento y el mensaje de error nunca se vería.
  const fallar = (msg) => {
    const box = eid('md-error');
    if (box) { box.textContent = msg; box.style.display = ''; }
    else showToast(msg, 'error', 8000);
  };
  const errInicial = eid('md-error');
  if (errInicial) errInicial.style.display = 'none';

  const acta   = _medidaActaSel();
  const tipo   = eid('md-tipo')?.value;
  const fundamento = eid('md-fundamento')?.value;
  const detalle    = eid('md-fundamento-det')?.value.trim() || null;
  const oido       = !!eid('md-oido')?.checked;
  const fechaAud   = eid('md-fecha-audiencia')?.value || null;
  const notificada = eid('md-notificada')?.value || null;
  const obs        = eid('md-obs')?.value.trim() || null;
  // Se lee antes de cualquier confirmación, por lo mismo que `fallar`.
  const marcarAsistencia = !!eid('md-marcar-asistencia')?.checked;

  if (!acta) return fallar('Elige el acta administrativa que documenta la falta.');
  if (!tipo) return fallar('Elige la medida a imponer.');

  let dias = null, inicio = null, fin = null, fechas = [];
  if (tipo === 'suspension') {
    inicio = eid('md-inicio')?.value;
    dias   = parseInt(eid('md-dias')?.value, 10);
    if (!inicio) return fallar('Indica la fecha en que inicia la suspensión.');
    if (!dias || dias < 1) return fallar('Indica cuántos días dura la suspensión.');
    // Tope del art. 423 fr. X: no se advierte, se bloquea. Ninguna
    // circunstancia lo salva y la base lo rechazaría de todos modos.
    if (dias > MEDIDA_TOPE_DIAS) {
      return fallar(`La suspensión no puede exceder de ${MEDIDA_TOPE_DIAS} días: el artículo 423 fracción X de la LFT lo prohíbe expresamente.`);
    }
    if (inicio < acta.fecha) {
      return fallar(`La suspensión no puede iniciar antes del acta que la documenta (${formatDateShort(acta.fecha)}).`);
    }
    const trab = (window._trabListMedidas || []).find(t => t.id === acta.trabajador_id) || {};
    ({ fechas, fin } = calcularDiasSuspension(trab, inicio, dias));
    if (!fechas.length) return fallar('No hay días laborables a partir de esa fecha: revisa la fecha de inicio y los días laborales del trabajador en su perfil.');
    if (fechas.length < dias) {
      return fallar(`Sólo se pudieron ubicar ${fechas.length} de los ${dias} días de suspensión a partir del ${formatDateShort(inicio)}. Revisa los días laborales del trabajador en su perfil.`);
    }
  }

  // Prescripción del art. 517 fr. I: se advierte y se deja decidir a
  // sabiendas, igual que en el acta rescisoria. No se bloquea porque el plazo
  // depende de cuándo se tuvo conocimiento, y eso lo sabe el patrón.
  const restantes = _diasParaPrescribir(acta.fecha);
  if (restantes !== null && restantes < 0) {
    const seguir = await showConfirmacion(
      'El acta que sustenta esta sanción es del ' + formatDateShort(acta.fecha) + '.<br><br>' +
      'El artículo 517 fracción I de la LFT concede al patrón <strong>un mes</strong> para disciplinar las faltas, ' +
      'contado desde el día siguiente a aquel en que tuvo conocimiento de la causa. Sancionar fuera de ese plazo ' +
      'expone la medida a ser anulada.<br><br>¿Registrar la sanción de todas formas?',
      { titulo:'Posible prescripción', textoOk:'Registrar de todas formas', textoCancelar:'Cancelar', peligro:true });
    if (!seguir) return;
  }

  // Audiencia previa (art. 423 fr. X, segunda parte). Es el defecto de forma
  // que más sanciones tumba, así que se exige confirmarlo a sabiendas.
  if (!oido) {
    const seguir = await showConfirmacion(
      'No se ha marcado que se haya oído a la persona trabajadora <strong>antes</strong> de aplicar la sanción.<br><br>' +
      'El artículo 423 fracción X de la LFT le concede ese derecho de forma expresa. Una sanción impuesta sin ' +
      'audiencia previa es lo primero que se combate, y suele bastar para dejarla sin efecto.<br><br>' +
      '¿Registrarla de todas formas?',
      { titulo:'Sin audiencia previa', textoOk:'Registrar de todas formas', textoCancelar:'Cancelar', peligro:true });
    if (!seguir) return;
  }

  // Reglamento sin depositar (art. 425). Misma lógica: avisar, no bloquear.
  if (fundamento === 'rit' && (!CTX.empresa?.rit_depositado || !CTX.empresa?.rit_fecha_deposito)) {
    const seguir = await showConfirmacion(
      'La sanción se funda en el Reglamento Interior de Trabajo y la empresa no lo tiene registrado como ' +
      'depositado ante el Centro Federal de Conciliación y Registro Laboral.<br><br>' +
      'El artículo 425 de la LFT establece que el reglamento surte efectos a partir de la fecha de su depósito. ' +
      'Sin depósito, la sanción se sostiene sólo en las obligaciones que la propia Ley impone.<br><br>' +
      '¿Registrarla de todas formas?',
      { titulo:'Reglamento sin depositar', textoOk:'Registrar de todas formas', textoCancelar:'Cancelar', peligro:true });
    if (!seguir) return;
  }

  // El botón también se vuelve a resolver: si hubo confirmación, el original
  // ya no está en el documento.
  btn = document.querySelector('#modal-container .btn-primary') || btn;
  btnCargando(btn, 'Registrando…');
  try {
    const { data: { user } } = await window.supabase.auth.getUser();
    const medida = await db.createMedidaDisciplinaria({
      trabajador_id:      acta.trabajador_id,
      acta_id:            acta.id,
      tipo, fundamento,
      fundamento_detalle: detalle,
      dias, fecha_inicio: inicio, fecha_fin: fin,
      dias_detalle:       tipo === 'suspension' ? fechas : null,
      oido_previamente:   oido,
      fecha_audiencia:    fechaAud,
      notificada_en:      notificada,
      observaciones:      obs,
      creado_por:         user?.id || null,
    }, CTX.empresa.id);

    // Los días se marcan DESPUÉS de que la medida quedó guardada: si esto
    // falla, la sanción existe y se puede reintentar desde la lista; al revés
    // quedarían días bloqueados en asistencia sin sanción que los explique.
    let avisoAsistencia = '';
    if (tipo === 'suspension' && marcarAsistencia) {
      try {
        await db.marcarDiasSuspension(acta.trabajador_id, fechas, CTX.empresa.id,
          `Suspensión disciplinaria — acta del ${formatDateShort(acta.fecha)}`);
      } catch (e2) {
        avisoAsistencia = ' No se pudieron marcar los días en asistencia: ' + friendlyError(e2);
      }
    }

    const trab     = await db.getTrabajador(acta.trabajador_id);
    const sucursal = trab.sucursal_id ? await db.getSucursal(trab.sucursal_id) : null;
    generateNotificacionSancion(CTX.empresa, trab, { ...medida, actas: acta }, sucursal);

    closeModal();
    showToast('Sanción registrada.' + avisoAsistencia, avisoAsistencia ? 'warn' : 'success',
              avisoAsistencia ? 9000 : 4000);
    navigate('medidas');
  } catch (e) {
    btnRestaurar(btn);
    fallar(_errorMedida(e));
  }
}

/** Traduce los CHECK y triggers de la migración 55 a lenguaje del usuario. */
function _errorMedida(e) {
  const msg = e?.message || String(e || '');
  if (/medidas_tope_ocho_dias/.test(msg))
    return `La suspensión no puede exceder de ${MEDIDA_TOPE_DIAS} días (art. 423 fracc. X LFT).`;
  if (/medidas_acta_unica_idx/.test(msg))
    return 'Esa acta ya tiene una sanción vigente. Una misma falta no se sanciona dos veces: cancela la anterior si necesitas corregirla.';
  if (/medidas_suspension_completa/.test(msg))
    return 'La suspensión necesita días y fechas de inicio y fin.';
  if (/medidas_disciplinarias/.test(msg) && /does not exist|relation/.test(msg))
    return 'Falta aplicar la migración 55 en Supabase (55_migration_medidas_disciplinarias.sql).';
  return friendlyError(e);
}

// ═══════════════════════════════════════════════════════════════════════════
//  CANCELACIÓN Y DOCUMENTOS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Cancelar deja rastro en vez de borrar: la medida se marca como cancelada
 * con su motivo y, si la suspensión no se había cumplido, se retiran de
 * asistencia los días que aún no transcurren. Los ya transcurridos se
 * conservan — ocurrieron, y borrarlos falsearía el control de asistencia.
 */
async function cancelarMedida(id) {
  try {
    const m = await db.getMedidaDisciplinaria(id);
    const est = estadoMedida(m);

    const motivo = await _pedirMotivoCancelacion(m, est);
    if (!motivo) return;

    await db.updateMedidaDisciplinaria(id, {
      estado: 'cancelada', motivo_cancelacion: motivo, cancelada_en: new Date().toISOString(),
    });

    let aviso = '';
    if (m.tipo === 'suspension' && Array.isArray(m.dias_detalle)) {
      const hoy = _hoyISO();
      const porTranscurrir = m.dias_detalle.filter(f => f >= hoy);
      if (porTranscurrir.length) {
        try {
          await db.borrarDiasSuspension(m.trabajador_id, porTranscurrir);
          aviso = ` Se retiraron ${porTranscurrir.length} día(s) de asistencia que aún no transcurrían.`;
        } catch (e2) {
          aviso = ' No se pudieron retirar los días de asistencia: ' + friendlyError(e2);
        }
      }
    }

    showToast('Sanción cancelada.' + aviso, 'success', 6000);
    navigate('medidas');
  } catch (e) { showToast(_errorMedida(e), 'error', 8000); }
}

function _pedirMotivoCancelacion(m, est) {
  const nota = est.clave === 'cumplida'
    ? 'Esta suspensión ya se cumplió: cancelarla la deja sin efecto hacia adelante, pero los días transcurridos ' +
      'se conservan en el control de asistencia porque efectivamente ocurrieron.'
    : est.clave === 'en_curso'
      ? 'Esta suspensión está en curso: se retirarán de asistencia los días que todavía no transcurren.'
      : 'Se retirarán de asistencia los días programados.';

  return new Promise(resolve => {
    window._cancelMedidaResolve = (v) => {
      const motivo = v ? (eid('md-cancel-motivo')?.value.trim() || '') : null;
      if (v && !motivo) {
        const e = eid('md-cancel-error');
        if (e) { e.textContent = 'Indica por qué se deja sin efecto la sanción.'; e.style.display = ''; }
        return;
      }
      window._cancelMedidaResolve = null;
      closeModal();
      resolve(motivo);
    };
    showModal(`
      <div class="modal animate-in" style="max-width:480px;">
        <div class="modal-header">
          <div class="modal-title">Dejar sin efecto la sanción</div>
          <button class="modal-close" onclick="window._cancelMedidaResolve && window._cancelMedidaResolve(false)">×</button>
        </div>
        <p style="font-size:.86rem;color:var(--text-secondary);line-height:1.6;">${nota}</p>
        <div class="form-group" style="margin-top:12px;">
          <label class="form-label" for="md-cancel-motivo">Motivo <span class="req">*</span></label>
          <textarea id="md-cancel-motivo" class="form-textarea" rows="3"
            placeholder="Ej. Se acreditó que la falta no fue imputable al trabajador."></textarea>
          <div class="helper-text">Queda registrado: la sanción no se borra, se deja sin efecto con su razón.</div>
        </div>
        <div id="md-cancel-error" class="error-msg" role="alert" style="display:none;margin-bottom:8px;"></div>
        <div class="modal-footer">
          <button class="btn-secondary" onclick="window._cancelMedidaResolve && window._cancelMedidaResolve(false)">Volver</button>
          <button class="btn-danger" onclick="window._cancelMedidaResolve && window._cancelMedidaResolve(true)">Dejar sin efecto</button>
        </div>
      </div>`);
  });
}

async function descargarNotificacionSancion(id) {
  try {
    const m        = await db.getMedidaDisciplinaria(id);
    const trab     = await db.getTrabajador(m.trabajador_id);
    const sucursal = trab.sucursal_id ? await db.getSucursal(trab.sucursal_id) : null;
    generateNotificacionSancion(CTX.empresa, trab, m, sucursal);
  } catch (e) { showToast(_errorMedida(e), 'error', 8000); }
}

// ═══════════════════════════════════════════════════════════════════════════
//  SANCIONES EN EL EXPEDIENTE DEL TRABAJADOR
// ═══════════════════════════════════════════════════════════════════════════

/** Tabla compacta para la pestaña "Actas" del perfil (empleados.js). */
function tablaMedidasTrabajador(items) {
  if (!items || !items.length) {
    return `<div style="font-size:.82rem;color:var(--text-muted);padding:8px 0;">Sin sanciones registradas.</div>`;
  }
  return `<div class="table-wrap"><table class="data-table"><thead><tr>
      <th scope="col">Medida</th><th scope="col">Periodo</th><th scope="col">Fundamento</th>
      <th scope="col">Estado</th><th scope="col">Audiencia previa</th><th scope="col">Acciones</th>
    </tr></thead><tbody>
    ${items.map(m => {
      const cfg = MEDIDAS_CATALOGO[m.tipo] || { corto:m.tipo, cls:'badge' };
      const est = estadoMedida(m);
      return `<tr style="${m.estado === 'cancelada' ? 'opacity:.55;' : ''}">
        <td><span class="badge ${cfg.cls}">${cfg.corto}</span></td>
        <td style="font-size:.82rem;">${m.tipo === 'suspension'
          ? `${formatDateShort(m.fecha_inicio)} → ${formatDateShort(m.fecha_fin)} <span style="color:var(--text-muted);">(${m.dias} d)</span>`
          : formatDateShort(m.notificada_en || m.creado_en)}</td>
        <td style="font-size:.78rem;color:var(--text-muted);">${m.fundamento === 'rit' ? 'Reglamento Interior' : 'LFT'}</td>
        <td style="font-size:.82rem;color:${est.color};font-weight:600;">${est.label}</td>
        <td style="font-size:.82rem;">${m.oido_previamente
          ? '<span style="color:var(--green-ok);">✓ Sí</span>'
          : '<span style="color:var(--red-warn);">✗ No consta</span>'}</td>
        <td><button class="btn-secondary btn-sm" onclick="descargarNotificacionSancion('${m.id}')">PDF</button></td>
      </tr>`;
    }).join('')}
  </tbody></table></div>`;
}
