/**
 * Capital Humano MX — Kit de expediente de defensa
 *
 * Arma en un ZIP todo lo probatorio de un trabajador —contrato, recibos,
 * listas de raya, asistencia, prestaciones anuales, PTU, movimientos del IMSS,
 * actas, resguardos, capacitación, acuses de políticas y el expediente
 * digital— con un índice al frente.
 *
 * Para qué: el Art. 784 LFT invierte la carga de la prueba — en un juicio
 * laboral le toca al PATRÓN demostrar la fecha de ingreso, el salario, la
 * jornada, los pagos y las causas de despido. Lo que no esté documentado se
 * presume a favor del trabajador. Cuando llega el citatorio de conciliación
 * hay días, no semanas, para juntar todo esto.
 *
 * Lo más valioso del Kit no es el ZIP sino el DIAGNÓSTICO que lo encabeza:
 * el Art. 804 enumera lo que el patrón debe conservar y exhibir, y el Art. 805
 * presume ciertos los hechos del trabajador respecto de lo que falte, salvo
 * prueba en contrario. Los huecos se pueden llenar antes del citatorio; ese
 * aviso llega a tiempo una sola vez.
 *
 * Depende de: pdfs.js (generateContratoPDF, generateActaPDF, generarReciboNominaBlob,
 * pdfHeader), pdfs_compliance.js (generateConstanciaDC3), resguardos.js
 * (generarCartaResponsivaPDF), expediente.js (expediente), app.js (CTX,
 * showModal, closeModal, showToast), JSZip y XLSX (ya cargados).
 */

let _KIT = { trabajadorId: null, trab: null, conteos: null };

// ─── Modal de selección ──────────────────────────────────────────────────────

async function showModalKitDefensa(trabajadorId) {
  if (typeof JSZip === 'undefined') { showToast('JSZip no está cargado.', 'error'); return; }

  _KIT.trabajadorId = trabajadorId;
  showModal(`<div class="modal animate-in" style="max-width:560px;">
    <div class="modal-header"><div class="modal-title">Kit de expediente de defensa</div>
      <button class="modal-close" onclick="closeModal()">×</button></div>
    <div style="padding:30px;text-align:center;color:var(--text-muted);">
      <div class="spinner" style="margin:0 auto 10px;"></div>Revisando qué hay en el expediente…
    </div></div>`);

  try {
    const sb = window.supabase;
    // `count: 'exact', head: true` no descarga filas: sólo el conteo. Con esto
    // el modal puede decir de entrada qué falta, que es lo que más vale del
    // Kit — más que el ZIP en sí.
    const [trab, actas, contratos, docs, resguardos, recibos,
           vacaciones, ptu, imss, capacitacion, acuses] = await Promise.all([
      db.getTrabajador(trabajadorId),
      sb.from('actas').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('contratos').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('documentos_trabajador').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('resguardos').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('recibos_nomina').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('vacaciones').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('ptu_detalle').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('movimientos_imss').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('capacitaciones').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
      sb.from('acuses_documentos').select('id', { count:'exact', head:true }).eq('trabajador_id', trabajadorId),
    ]);

    _KIT.trab = trab;
    _KIT.conteos = {
      actas: actas.count || 0, contratos: contratos.count || 0,
      docs: docs.count || 0, resguardos: resguardos.count || 0, recibos: recibos.count || 0,
      vacaciones: vacaciones.count || 0, ptu: ptu.count || 0, imss: imss.count || 0,
      capacitacion: capacitacion.count || 0, acuses: acuses.count || 0,
    };
    _renderModalKit();
  } catch(e) {
    showToast('Error: ' + e.message, 'error');
    closeModal();
  }
}

function _renderModalKit() {
  const t = _KIT.trab, c = _KIT.conteos;
  const hoy   = new Date().toISOString().split('T')[0];
  const ingreso = t.fecha_ingreso || '2020-01-01';

  const fila = (id, icono, label, detalle, disponible, checked = true) => `
    <label style="display:flex;align-items:flex-start;gap:10px;padding:9px 12px;border:1px solid var(--border);
                  border-radius:var(--radius-md);cursor:${disponible?'pointer':'not-allowed'};opacity:${disponible?1:.5};">
      <input type="checkbox" id="kit-${id}" ${checked && disponible ? 'checked' : ''} ${disponible?'':'disabled'}
             style="margin-top:2px;width:15px;height:15px;accent-color:var(--gold-primary);" />
      <span style="flex:1;">
        <span style="font-weight:600;font-size:.86rem;">${icono} ${label}</span>
        <div style="font-size:.75rem;color:var(--text-muted);">${detalle}</div>
      </span>
    </label>`;

  showModal(`
    <div class="modal animate-in" style="max-width:600px;display:flex;flex-direction:column;max-height:90vh;">
      <div class="modal-header">
        <div>
          <div class="modal-title">Kit de expediente de defensa</div>
          <p style="font-size:.8rem;color:var(--text-muted);margin-top:3px;">${t.nombre}</p>
        </div>
        <button class="modal-close" onclick="closeModal()">×</button>
      </div>

      <div style="padding:16px 24px;overflow-y:auto;">
        <div class="alert alert-info" style="margin-bottom:14px;"><svg class="ic" style="flex-shrink:0;"><use href="#i-info"></use></svg>
          <span style="font-size:.82rem;">En un juicio laboral <strong>la carga de la prueba es tuya</strong> (Art. 784 LFT):
          tú debes demostrar ingreso, salario, jornada y pagos. Esto arma un ZIP con todo lo que tienes
          <strong>y un diagnóstico de lo que falta</strong> según el Art. 804.</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${fila('contrato',  '', 'Contrato de trabajo',    'Art. 804 fr. I — se regenera al momento desde los datos actuales', true)}
          ${fila('recibos',   '', 'Recibos de nómina',      c.recibos ? `Art. 804 fr. II — ${c.recibos} recibo${c.recibos!==1?'s':''}` : 'Art. 804 fr. II — sin recibos generados', c.recibos > 0)}
          ${fila('raya',      '', 'Listas de raya consolidadas', c.recibos ? 'Art. 804 fr. II — nómina por período, en un solo Excel' : 'Sin recibos que consolidar', c.recibos > 0)}
          ${fila('asistencia','', 'Controles de asistencia','Art. 804 fr. III — faltas, retardos e incidencias', true)}
          ${fila('prestaciones','','Vacaciones, prima y aguinaldo', c.recibos || c.vacaciones ? 'Art. 804 fr. IV — comprobantes de prestaciones anuales' : 'Sin registros de prestaciones', (c.recibos + c.vacaciones) > 0)}
          ${fila('ptu',       '', 'Reparto de utilidades',  c.ptu ? `Art. 804 fr. IV — ${c.ptu} ejercicio${c.ptu!==1?'s':''}` : 'Art. 804 fr. IV — sin PTU registrada', c.ptu > 0)}
          ${fila('imss',      '', 'Movimientos ante el IMSS', c.imss ? `Art. 804 fr. IV — ${c.imss} movimiento${c.imss!==1?'s':''} (altas, bajas, modificaciones)` : 'Art. 804 fr. IV — sin movimientos registrados', c.imss > 0)}
          ${fila('actas',     '', 'Actas administrativas',  c.actas ? `${c.actas} acta${c.actas!==1?'s':''}` : 'Sin actas', c.actas > 0)}
          ${fila('resguardos','', 'Cartas responsivas',     c.resguardos ? `${c.resguardos} resguardo${c.resguardos!==1?'s':''} de equipo` : 'Sin resguardos', c.resguardos > 0)}
          ${fila('capacitacion','','Constancias de capacitación', c.capacitacion ? `Art. 153-V LFT — ${c.capacitacion} curso${c.capacitacion!==1?'s':''}` : 'Art. 153-V LFT — sin cursos registrados', c.capacitacion > 0)}
          ${fila('acuses',    '', 'Políticas y acuses de entrega', c.acuses ? `${c.acuses} acuse${c.acuses!==1?'s':''} (RIT, privacidad, protocolo)` : 'Sin acuses registrados', c.acuses > 0)}
          ${fila('docs',      '', 'Documentos del expediente', c.docs ? `${c.docs} archivo${c.docs!==1?'s':''} (INE, comprobantes, contratos firmados…)` : 'Sin documentos subidos', c.docs > 0)}
        </div>

        <div class="form-grid" style="margin-top:16px;">
          <div class="form-group">
            <label class="form-label">Recibos desde</label>
            <input id="kit-desde" type="date" class="form-input" value="${ingreso}" />
          </div>
          <div class="form-group">
            <label class="form-label">Recibos hasta</label>
            <input id="kit-hasta" type="date" class="form-input" value="${hoy}" />
          </div>
        </div>
        <div id="kit-progreso" style="display:none;margin-top:12px;font-size:.82rem;color:var(--text-muted);"></div>
      </div>

      <div class="modal-footer">
        <button class="btn-secondary" onclick="closeModal()">Cancelar</button>
        <button class="btn-primary" id="kit-btn" onclick="_generarKitDefensa()">Generar ZIP</button>
      </div>
    </div>
  `);
}

// ─── Generación del ZIP ──────────────────────────────────────────────────────

/**
 * Las secciones del kit, en el orden en que se empaquetan.
 *
 * Antes esto eran doce bloques con exactamente la misma forma copiada
 * (`if (casilla) { paso(); try { … } catch(e) { errores.push(etiqueta + e) } }`),
 * lo que dejaba a _generarKitDefensa en 348 líneas y 19 `catch`. La forma
 * repetida vive ahora una sola vez, en el bucle de _generarKitDefensa, y aquí
 * queda únicamente lo que cada sección tiene de propio.
 *
 * `clave`    id de la casilla del modal, sin el prefijo `kit-`.
 * `paso`     texto de progreso mientras corre.
 * `etiqueta` prefijo del mensaje de error si la sección entera falla; se
 *            conserva el texto exacto de antes porque sale impreso en el
 *            índice del ZIP, que es lo que el abogado acaba leyendo.
 * `recolectar(k)` mete lo suyo al ZIP. Recibe el contexto compartido y puede
 *            atrapar errores POR PIEZA: que un recibo salga mal no debe tirar
 *            los otros veinte. Si deja escapar la excepción, el bucle la
 *            registra y sigue con la siguiente sección.
 */
const _KIT_SECCIONES = [

  // 1. Contrato
  {
    clave: 'contrato', etiqueta: 'Contrato', paso: 'Generando el contrato…',
    async recolectar(k) {
      // El mismo generador que usa el tab Contratos. Antes se empaquetaba
      // aquí una versión legada más pobre, de modo que el expediente de
      // defensa archivaba un contrato distinto del que se le entregó al
      // trabajador — la peor de las contradicciones posibles en un juicio.
      const blobContrato = await generateContrato(k.t.id, k.t.tipo_contrato, { asBlob: true });
      k.zip.file('01-contrato/contrato-de-trabajo.pdf', blobContrato);
      k.indice.push(['Contrato de trabajo', '01-contrato/', '1 archivo']);
      k.hallado.contrato = 1;
    },
  },

  // 2. Recibos de nómina (prueba de pago)
  {
    clave: 'recibos', etiqueta: 'Recibos', paso: 'Juntando los recibos de nómina…',
    async recolectar(k) {
      const { data: recibos } = await k.sb.from('recibos_nomina')
        .select('id, folio, periodos_nomina(nombre, fecha_inicio, fecha_fin)')
        .eq('trabajador_id', k.trabajadorId)
        .order('created_at');
      const enRango = (recibos || []).filter(r => k.enRango(r.periodos_nomina?.fecha_fin));
      let n = 0;
      for (const r of enRango) {
        k.paso(`Recibos de nómina… (${++n} de ${enRango.length})`);
        try {
          const blob = await generarReciboNominaBlob(r.id);
          if (blob) {
            const nom = (r.periodos_nomina?.nombre || r.folio || r.id).replace(/[^\w\s-]/g,'').replace(/\s+/g,'-').toLowerCase();
            k.zip.file(`02-recibos-de-nomina/${nom}.pdf`, blob);
          }
        } catch(e) { k.errores.push(`Recibo ${r.folio || r.id}: ${e.message}`); }
      }
      if (enRango.length) {
        k.indice.push(['Recibos de nómina', '02-recibos-de-nomina/', `${enRango.length} archivo(s)`]);
        k.hallado.recibos = enRango.length;
      }
    },
  },

  // 3. Asistencia (Excel)
  {
    clave: 'asistencia', etiqueta: 'Asistencia', paso: 'Exportando el historial de asistencia…',
    async recolectar(k) {
      const { data: asist } = await k.sb.from('asistencia')
        .select('fecha, tipo, justificada, observaciones, hora_entrada, hora_salida, minutos_retardo, horas_extra, origen')
        .eq('trabajador_id', k.trabajadorId)
        .order('fecha', { ascending: false });
      if (!asist?.length) return;
      const puesto = _kitExcel(k.zip, '03-asistencia/historial-de-asistencia.xlsx', 'Asistencia', asist.map(a => ({
        'Fecha': a.fecha, 'Tipo': a.tipo, 'Justificada': a.justificada ? 'Sí' : 'No',
        'Hora entrada': a.hora_entrada || '', 'Hora salida': a.hora_salida || '',
        'Minutos de retardo': a.minutos_retardo ?? '', 'Horas extra': a.horas_extra ?? '',
        'Origen del registro': a.origen || 'manual', 'Observaciones': a.observaciones || '',
      })));
      if (!puesto) return;
      k.indice.push(['Historial de asistencia', '03-asistencia/', `${asist.length} registro(s)`]);
      k.hallado.asistencia = asist.length;
    },
  },

  // 4. Actas administrativas
  {
    clave: 'actas', etiqueta: 'Actas', paso: 'Generando las actas…',
    async recolectar(k) {
      const { data: actas } = await k.sb.from('actas').select('*')
        .eq('trabajador_id', k.trabajadorId).order('creado_en');
      for (const a of (actas || [])) {
        try {
          const f = (a.creado_en || '').split('T')[0];
          k.zip.file(`04-actas/${f}-${a.tipo || 'acta'}.pdf`, generateActaPDF(a, k.empresa, k.t, k.sucursal, { asBlob: true }));
        } catch(e) { k.errores.push(`Acta ${a.id}: ${e.message}`); }
      }
      if (actas?.length) {
        k.indice.push(['Actas administrativas', '04-actas/', `${actas.length} archivo(s)`]);
        k.hallado.actas = actas.length;
      }

      // Notificaciones de sanción (migración 55). Van junto a las actas
      // porque son su consecuencia: el acta prueba la falta, la
      // notificación prueba que la sanción se impuso y se comunicó. Sin
      // ella, la progresividad disciplinaria no se puede acreditar.
      const { data: medidas } = await k.sb.from('medidas_disciplinarias')
        .select('*, actas(id, fecha, tipo_falta, tipo_falta_label, causal)')
        .eq('trabajador_id', k.trabajadorId).order('creado_en');
      let nSanciones = 0;
      for (const m of (medidas || [])) {
        try {
          const f = (m.notificada_en || m.creado_en || '').split('T')[0];
          k.zip.file(`04-actas/sanciones/${f}-${m.tipo}.pdf`,
            generateNotificacionSancion(k.empresa, k.t, m, k.sucursal, { asBlob: true }));
          nSanciones++;
        } catch(e) { k.errores.push(`Sanción ${m.id}: ${e.message}`); }
      }
      if (nSanciones) k.indice.push(['Notificaciones de sanción', '04-actas/sanciones/', `${nSanciones} archivo(s)`]);
    },
  },

  // 5. Cartas responsivas de resguardo
  {
    clave: 'resguardos', etiqueta: 'Resguardos', paso: 'Generando las cartas responsivas…',
    async recolectar(k) {
      const { data: res } = await k.sb.from('resguardos').select('*')
        .eq('trabajador_id', k.trabajadorId).order('fecha_entrega');
      if (!res?.length || typeof generarCartaResponsivaPDF !== 'function') return;
      k.zip.file('05-resguardos/carta-responsiva.pdf', generarCartaResponsivaPDF(k.empresa, k.t, res, { asBlob: true }));
      k.indice.push(['Cartas responsivas de equipo', '05-resguardos/', `${res.length} artículo(s)`]);
      k.hallado.resguardos = res.length;
    },
  },

  // 6. Documentos del expediente digital (Storage)
  {
    clave: 'docs', etiqueta: 'Expediente', paso: 'Descargando los documentos del expediente…',
    async recolectar(k) {
      const { data: docs } = await k.sb.from('documentos_trabajador').select('*')
        .eq('trabajador_id', k.trabajadorId).order('subido_en', { ascending:false });
      let n = 0, bajados = 0;
      for (const d of (docs || [])) {
        k.paso(`Documentos del expediente… (${++n} de ${docs.length})`);
        try {
          const { data: blob, error } = await window.supabase.storage
            .from('expedientes').download(d.storage_path);
          if (error || !blob) { k.errores.push(`${d.nombre_archivo}: no se pudo descargar`); continue; }
          k.zip.file(`06-expediente/${d.tipo_documento}/${d.nombre_archivo}`, blob);
          bajados++;
        } catch(e) { k.errores.push(`${d.nombre_archivo}: ${e.message}`); }
      }
      if (bajados) {
        k.indice.push(['Documentos del expediente', '06-expediente/', `${bajados} archivo(s)`]);
        k.hallado.docs = bajados;
      }
    },
  },

  // 2b. Listas de raya (Art. 804 fr. II). El artículo distingue "listas de
  // raya o nómina de personal" de los "recibos de pagos de salarios": son
  // dos supuestos, y exhibir sólo los recibos individuales deja al patrón
  // discutiendo si cumplió o no. El consolidado por período los cubre.
  {
    clave: 'raya', etiqueta: 'Listas de raya', paso: 'Consolidando las listas de raya…',
    async recolectar(k) {
      const { data: filas } = await k.sb.from('recibos_nomina')
        .select('folio, dias_laborados, total_percepciones, total_deducciones, neto_pagar, fecha_pago, estado, periodos_nomina(nombre, fecha_inicio, fecha_fin, tipo)')
        .eq('trabajador_id', k.trabajadorId)
        .order('created_at');
      const enRango = (filas || []).filter(r => k.enRango(r.periodos_nomina?.fecha_fin));
      if (!enRango.length) return;
      _kitExcel(k.zip, '02b-listas-de-raya/lista-de-raya.xlsx', 'Lista de raya', enRango.map(r => ({
        'Período':        r.periodos_nomina?.nombre || '',
        'Tipo':           r.periodos_nomina?.tipo || '',
        'Del':            r.periodos_nomina?.fecha_inicio || '',
        'Al':             r.periodos_nomina?.fecha_fin || '',
        'Folio':          r.folio || '',
        'Días laborados': r.dias_laborados ?? '',
        'Percepciones':   r.total_percepciones ?? '',
        'Deducciones':    r.total_deducciones ?? '',
        'Neto pagado':    r.neto_pagar ?? '',
        'Fecha de pago':  r.fecha_pago || '',
        'Estado':         r.estado || '',
      })));
      k.indice.push(['Listas de raya (Art. 804 fr. II)', '02b-listas-de-raya/', `${enRango.length} período(s)`]);
      k.hallado.raya = enRango.length;
    },
  },

  // 7. PTU (Art. 804 fr. IV)
  {
    clave: 'ptu', etiqueta: 'PTU', paso: 'Reuniendo el reparto de utilidades…',
    async recolectar(k) {
      const { data: filas } = await k.sb.from('ptu_detalle')
        .select('dias_trabajados, salario_promedio, parte_dias, parte_salario, total_ptu, ptu_ejercicios(ejercicio, utilidad_repartible, estado)')
        .eq('trabajador_id', k.trabajadorId);
      if (!filas?.length) return;
      _kitExcel(k.zip, '07-ptu/reparto-de-utilidades.xlsx', 'PTU', filas.map(r => ({
        'Ejercicio':            r.ptu_ejercicios?.ejercicio ?? '',
        'Utilidad repartible':  r.ptu_ejercicios?.utilidad_repartible ?? '',
        'Estado del ejercicio': r.ptu_ejercicios?.estado || '',
        'Días trabajados':      r.dias_trabajados ?? '',
        'Salario promedio':     r.salario_promedio ?? '',
        'Parte por días':       r.parte_dias ?? '',
        'Parte por salario':    r.parte_salario ?? '',
        'PTU total':            r.total_ptu ?? '',
      })));
      k.indice.push(['Reparto de utilidades (Art. 804 fr. IV)', '07-ptu/', `${filas.length} ejercicio(s)`]);
      k.hallado.ptu = filas.length;
    },
  },

  // 8. Prestaciones anuales (Art. 804 fr. IV)
  {
    clave: 'prestaciones', etiqueta: 'Prestaciones anuales', paso: 'Reuniendo vacaciones, prima y aguinaldo…',
    async recolectar(k) {
      const [{ data: vac }, { data: rec }] = await Promise.all([
        // OJO: la columna es `dias`, sin acento (migración 08). Pedirla como
        // `días` hacía que PostgREST rechazara el SELECT completo y, como el
        // error se descartaba, la hoja de vacaciones desaparecía del kit sin
        // avisar. Justo la prueba del Art. 804 fr. IV que el ZIP existe para dar.
        k.sb.from('vacaciones')
          .select('tipo, fecha_inicio, fecha_fin, dias, estado, prima_vacacional, notas')
          .eq('trabajador_id', k.trabajadorId).order('fecha_inicio'),
        k.sb.from('recibos_nomina')
          .select('folio, fecha_pago, aguinaldo_prop, prima_vacacional, periodos_nomina(nombre, fecha_fin)')
          .eq('trabajador_id', k.trabajadorId).order('created_at'),
      ]);
      const pagos = (rec || []).filter(r => (r.aguinaldo_prop || 0) > 0 || (r.prima_vacacional || 0) > 0);
      let n = 0;
      if (vac?.length) {
        _kitExcel(k.zip, '08-prestaciones-anuales/vacaciones.xlsx', 'Vacaciones', vac.map(v => ({
          'Tipo': v.tipo || '', 'Del': v.fecha_inicio || '', 'Al': v.fecha_fin || '',
          'Días': v.dias ?? '', 'Estado': v.estado || '',
          'Prima vacacional': v.prima_vacacional ?? '', 'Notas': v.notas || '',
        })));
        n += vac.length;
      }
      if (pagos.length) {
        _kitExcel(k.zip, '08-prestaciones-anuales/aguinaldo-y-prima.xlsx', 'Aguinaldo y prima', pagos.map(r => ({
          'Período': r.periodos_nomina?.nombre || '', 'Fecha de pago': r.fecha_pago || r.periodos_nomina?.fecha_fin || '',
          'Folio': r.folio || '', 'Aguinaldo': r.aguinaldo_prop ?? '', 'Prima vacacional': r.prima_vacacional ?? '',
        })));
        n += pagos.length;
      }
      if (!n) return;
      k.indice.push(['Vacaciones, prima y aguinaldo (Art. 804 fr. IV)', '08-prestaciones-anuales/', `${n} registro(s)`]);
      k.hallado.prestaciones = n;
    },
  },

  // 9. Movimientos IMSS (Art. 804 fr. IV: "pagos, aportaciones y cuotas de
  //    seguridad social")
  {
    clave: 'imss', etiqueta: 'IMSS', paso: 'Reuniendo los movimientos del IMSS…',
    async recolectar(k) {
      const { data: mov } = await k.sb.from('movimientos_imss')
        .select('tipo, fecha_movimiento, sbc_anterior, sbc_nuevo, causa_baja, estatus, exportado_at')
        .eq('trabajador_id', k.trabajadorId).order('fecha_movimiento');
      if (!mov?.length) return;
      _kitExcel(k.zip, '09-imss/movimientos-afiliatorios.xlsx', 'IMSS', mov.map(m => ({
        'Tipo': m.tipo || '', 'Fecha del movimiento': m.fecha_movimiento || '',
        'SBC anterior': m.sbc_anterior ?? '', 'SBC nuevo': m.sbc_nuevo ?? '',
        'Causa de baja': m.causa_baja || '', 'Estatus': m.estatus || '',
        'Exportado': m.exportado_at || '',
      })));
      k.indice.push(['Movimientos ante el IMSS (Art. 804 fr. IV)', '09-imss/', `${mov.length} movimiento(s)`]);
      k.hallado.imss = mov.length;
    },
  },

  // 10. Capacitación (Art. 153-V LFT, exigible por la fr. V del 804)
  {
    clave: 'capacitacion', etiqueta: 'Capacitación', paso: 'Reuniendo las constancias de capacitación…',
    async recolectar(k) {
      const { data: cursos } = await k.sb.from('capacitaciones').select('*')
        .eq('trabajador_id', k.trabajadorId).order('fecha_inicio');
      if (!cursos?.length) return;
      _kitExcel(k.zip, '10-capacitación/cursos.xlsx', 'Capacitación', cursos.map(c => ({
        'Curso': c.nombre_curso || '', 'Tipo': c.tipo || '', 'Área temática': c.area_tematica || '',
        'Horas': c.horas ?? '', 'Inicio': c.fecha_inicio || '', 'Fin': c.fecha_fin || '',
        'Instructor': c.instructor_nombre || '', 'Registro STPS': c.instructor_registro_stps || '',
        'Aprobado': c.aprobado ? 'Sí' : 'No',
      })));
      for (const c of cursos.filter(x => x.aprobado)) {
        try {
          const nom = (c.nombre_curso || c.id).replace(/[^\w\s-]/g,'').replace(/\s+/g,'-').toLowerCase().slice(0, 60);
          k.zip.file(`10-capacitación/constancia-${nom}.pdf`,
            generateConstanciaDC3(k.empresa, k.t, c, k.sucursal, { asBlob: true }));
        } catch(e) { k.errores.push(`Constancia "${c.nombre_curso}": ${e.message}`); }
      }
      k.indice.push(['Constancias de capacitación (Art. 153-V LFT)', '10-capacitación/', `${cursos.length} curso(s)`]);
      k.hallado.capacitacion = cursos.length;
    },
  },

  // 11. Políticas y acuses de entrega
  {
    clave: 'acuses', etiqueta: 'Acuses', paso: 'Reuniendo los acuses de políticas…',
    async recolectar(k) {
      // `version` va sin acento (migración 44). Mismo caso que `dias` en
      // vacaciones: el SELECT entero fallaba y los acuses no llegaban al ZIP.
      const { data: ac } = await k.sb.from('acuses_documentos')
        .select('documento, version, fecha_entrega, medio, observaciones')
        .eq('trabajador_id', k.trabajadorId).order('fecha_entrega');
      if (!ac?.length) return;
      _kitExcel(k.zip, '11-politicas-y-acuses/acuses.xlsx', 'Acuses', ac.map(a => ({
        'Documento': _KIT_ETIQUETA_DOC[a.documento] || a.documento,
        'Versión': a.version || '', 'Fecha de entrega': a.fecha_entrega || '',
        'Medio': a.medio || '', 'Observaciones': a.observaciones || '',
      })));
      k.indice.push(['Políticas y acuses de entrega', '11-politicas-y-acuses/', `${ac.length} acuse(s)`]);
      k.hallado.acuses = ac.length;
      k.hallado.acusesPorDoc = ac.map(a => a.documento);
    },
  },
];

async function _generarKitDefensa() {
  const sel = id => document.getElementById('kit-' + id)?.checked;
  const btn = document.getElementById('kit-btn');
  const prog = document.getElementById('kit-progreso');
  const paso = txt => { if (prog) { prog.style.display = ''; prog.textContent = '' + txt; } };

  btnCargando(btn, 'Generando…');

  const t   = _KIT.trab;
  const sb  = window.supabase;
  const zip = new JSZip();
  const indice = [];   // renglones para el PDF índice
  const errores = [];
  // Qué se encontró realmente. Alimenta el diagnóstico del Art. 804 del
  // índice: la lista de huecos vale más que el ZIP, porque es lo único que
  // se puede corregir ANTES de que llegue el citatorio.
  const hallado = {};

  try {
    const empresa  = CTX.empresa;
    const sucursal = t.sucursal_id ? await db.getSucursal(t.sucursal_id) : null;
    const desde = document.getElementById('kit-desde')?.value;
    const hasta = document.getElementById('kit-hasta')?.value;

    // Contexto compartido por todas las secciones.
    const k = {
      zip, t, sb, empresa, sucursal, desde, hasta, indice, errores, hallado, paso,
      trabajadorId: _KIT.trabajadorId,
      // El filtro de fechas lo usan recibos y listas de raya con la misma
      // regla: sin fecha de fin del período, el renglón se conserva (no se
      // puede probar que quede fuera del rango, y omitir prueba propia es
      // peor que incluirla de más).
      enRango: f => !f || ((!desde || f >= desde) && (!hasta || f <= hasta)),
    };

    for (const seccion of _KIT_SECCIONES) {
      if (!sel(seccion.clave)) continue;
      paso(seccion.paso);
      try {
        await seccion.recolectar(k);
      } catch(e) { errores.push(seccion.etiqueta + ': ' + e.message); }
    }

    // Índice de contenido con el diagnóstico del Art. 804
    paso('Armando el índice…');
    try {
      zip.file('00-INDICE.pdf', _generarIndiceKit(t, indice, errores, hallado).output('blob'));
    } catch(e) { console.warn('índice:', e.message); }

    // Descargar
    paso('Comprimiendo…');
    const blob = await zip.generateAsync({ type:'blob' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `expediente-defensa-${(t.nombre||'trabajador').replace(/\s+/g,'-').toLowerCase()}-${new Date().toISOString().split('T')[0]}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    closeModal();
    showToast(errores.length
      ? `Kit generado con ${errores.length} elemento(s) que no se pudieron incluir. Revisa el índice del ZIP.`
      : 'Kit de expediente generado.', errores.length ? 'warn' : 'success', 6000);
    if (errores.length) console.warn('Kit de defensa — omitidos:', errores);

  } catch(e) {
    showToast('Error al generar el kit: ' + e.message, 'error');
    btnRestaurar(btn);
  }
}

/** Etiquetas legibles de los acuses guardados en `acuses_documentos`. */
const _KIT_ETIQUETA_DOC = {
  rit: 'Reglamento Interior de Trabajo',
  protocolo_violencia: 'Protocolo de violencia laboral',
  aviso_privacidad: 'Aviso de privacidad',
  consentimiento_sensibles: 'Consentimiento de datos sensibles',
  consentimiento_monitoreo: 'Consentimiento de monitoreo',
  politica_nom035: 'Política NOM-035',
  anexo_teletrabajo: 'Anexo de teletrabajo',
  otro: 'Otro documento',
};

/** Escribe un arreglo de objetos como hoja de cálculo dentro del ZIP. */
function _kitExcel(zip, ruta, hoja, filas) {
  if (!window.XLSX || !filas?.length) return false;
  const ws = XLSX.utils.json_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, hoja.slice(0, 31));
  zip.file(ruta, XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
  return true;
}

/**
 * Diagnóstico del Art. 804 LFT.
 *
 * El artículo enumera lo que el patrón está obligado a conservar y exhibir en
 * juicio, y el 805 sanciona la falta con la presunción de ser ciertos los
 * hechos que el trabajador afirme "en relación con tales documentos, salvo la
 * prueba en contrario". Ese "salvo prueba en contrario" importa: la presunción
 * admite desvirtuarse, pero el patrón entra al juicio con ella en contra.
 *
 * Devuelve una fila por fracción, diciendo si el ZIP la cubre y con qué.
 */
function _diagnostico804(hallado) {
  const si = (n) => (n ? `Sí — ${n}` : 'NO');
  return [
    {
      fraccion: 'I',
      documento: 'Contratos individuales de trabajo',
      cubierto: !!hallado.contrato,
      detalle: si(hallado.contrato ? '1 contrato' : 0),
      conservacion: 'Mientras dure la relación y hasta un año después.',
    },
    {
      fraccion: 'II',
      documento: 'Listas de raya o nómina, o recibos de pago de salarios',
      cubierto: !!(hallado.raya || hallado.recibos),
      detalle: [hallado.raya ? `lista de raya: ${hallado.raya} período(s)` : null,
                hallado.recibos ? `recibos: ${hallado.recibos}` : null]
                .filter(Boolean).join(' · ') || 'NO',
      conservacion: 'Último año y un año después de extinguida la relación.',
    },
    {
      fraccion: 'III',
      documento: 'Controles de asistencia',
      cubierto: !!hallado.asistencia,
      detalle: si(hallado.asistencia ? `${hallado.asistencia} registro(s)` : 0),
      conservacion: 'Último año y un año después de extinguida la relación.',
    },
    {
      fraccion: 'IV',
      documento: 'Comprobantes de PTU',
      cubierto: !!hallado.ptu,
      detalle: si(hallado.ptu ? `${hallado.ptu} ejercicio(s)` : 0),
      conservacion: 'Último año y un año después de extinguida la relación.',
    },
    {
      fraccion: 'IV',
      documento: 'Comprobantes de vacaciones, prima vacacional y aguinaldo',
      cubierto: !!hallado.prestaciones,
      detalle: si(hallado.prestaciones ? `${hallado.prestaciones} registro(s)` : 0),
      conservacion: 'Último año y un año después de extinguida la relación.',
    },
    {
      fraccion: 'IV',
      documento: 'Pagos, aportaciones y cuotas de seguridad social',
      cubierto: !!hallado.imss,
      detalle: si(hallado.imss ? `${hallado.imss} movimiento(s)` : 0),
      conservacion: 'Último año y un año después de extinguida la relación.',
    },
    {
      fraccion: 'V',
      documento: 'Constancias de capacitación (art. 153-V LFT)',
      cubierto: !!hallado.capacitacion,
      detalle: si(hallado.capacitacion ? `${hallado.capacitacion} curso(s)` : 0),
      conservacion: 'Conforme a las leyes que los rijan.',
    },
    {
      fraccion: 'V',
      documento: 'Acuses del RIT, protocolo y consentimientos de datos',
      cubierto: !!hallado.acuses,
      detalle: si(hallado.acuses ? `${hallado.acuses} acuse(s)` : 0),
      conservacion: 'Conforme a las leyes que los rijan.',
    },
  ];
}

/** PDF índice: qué trae el ZIP, qué falta según el Art. 804 y qué no se pudo incluir. */
function _generarIndiceKit(trab, filas, errores, hallado = {}) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation:'portrait', unit:'mm', format:'letter' });
  _registrarFuenteRoboto(doc);
  const ml = 25, mr = 25;
  let y = 25;

  const salto = (necesario = 20) => {
    if (y + necesario > doc.internal.pageSize.getHeight() - 20) { doc.addPage(); y = 22; }
  };

  if (typeof pdfHeader === 'function') {
    y = pdfHeader(doc, 'EXPEDIENTE DE DEFENSA', CTX.empresa?.nombre || '', ml, mr) || 45;
  } else {
    doc.setFontSize(14); doc.text('EXPEDIENTE DE DEFENSA', ml, y); y += 10;
  }

  doc.setFontSize(10);
  doc.text(`Trabajador: ${trab.nombre}`, ml, y); y += 6;
  doc.text(`Puesto: ${trab.puesto || '—'}`, ml, y); y += 6;
  doc.text(`Fecha de ingreso: ${trab.fecha_ingreso ? formatDateLong(new Date(trab.fecha_ingreso + 'T00:00:00')) : '—'}`, ml, y); y += 6;
  doc.text(`Expediente generado el: ${formatDateLong(new Date())}`, ml, y); y += 10;

  doc.setFontSize(9);
  doc.setTextColor(90);
  const nota = doc.splitTextToSize(
    'Este expediente reúne la documentación laboral del trabajador. Conforme al Art. 784 de la Ley Federal ' +
    'del Trabajo, corresponde al patrón acreditar, entre otros, la fecha de ingreso, el salario, la jornada y ' +
    'el pago de las prestaciones. Los archivos se organizan en carpetas numeradas.', 165);
  doc.text(nota, ml, y); y += nota.length * 4.5 + 6;
  doc.setTextColor(0);

  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      startY: y, margin: { left: ml, right: mr },
      head: [['Contenido', 'Carpeta', 'Detalle']],
      body: filas.length ? filas : [['(sin contenido seleccionado)', '', '']],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [26, 34, 48] },
    });
    y = doc.lastAutoTable.finalY + 12;
  }

  // ── Diagnóstico del Art. 804 ────────────────────────────────────────────
  // Va después del índice y antes de los errores: es lo que el patrón todavía
  // puede corregir. Los huecos se listan aunque el ZIP esté completo, porque
  // "completo" aquí significa "todo lo que hay", no "todo lo que se exige".
  const diag = _diagnostico804(hallado);
  const huecos = diag.filter(d => !d.cubierto);

  salto(40);
  doc.setFontSize(11); doc.setFont('Roboto', 'bold'); doc.setTextColor(26, 34, 48);
  doc.text('Diagnóstico del Art. 804 LFT', ml, y); y += 7;
  doc.setFont('Roboto', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90);
  const intro = doc.splitTextToSize(
    'El Art. 804 obliga al patrón a conservar y exhibir en juicio los documentos que se listan. El Art. 805 ' +
    'establece que su incumplimiento presume ciertos los hechos que el trabajador exprese en su demanda en ' +
    'relación con tales documentos, salvo prueba en contrario.', 165);
  doc.text(intro, ml, y); y += intro.length * 4.3 + 5;
  doc.setTextColor(0);

  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      startY: y, margin: { left: ml, right: mr },
      head: [['Fr.', 'Documento exigido', '¿En el expediente?', 'Plazo de conservación']],
      body: diag.map(d => [d.fraccion, d.documento, d.detalle, d.conservacion]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 34 }, 3: { cellWidth: 46 } },
      headStyles: { fillColor: [26, 34, 48] },
      // Se pinta la fila, no sólo la celda: el hueco tiene que saltar a la
      // vista de quien hojea el índice con el citatorio en la mano.
      didParseCell: (data) => {
        if (data.section === 'body' && !diag[data.row.index].cubierto) {
          data.cell.styles.fillColor = [255, 235, 230];
          data.cell.styles.textColor = [150, 45, 30];
        }
      },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  salto(30);
  if (huecos.length) {
    doc.setFont('Roboto', 'bold'); doc.setFontSize(10); doc.setTextColor(180, 60, 40);
    doc.text(`Faltan ${huecos.length} de ${diag.length} documentos exigidos`, ml, y); y += 6;
    doc.setFont('Roboto', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90);
    const adv = doc.splitTextToSize(
      'Sobre cada uno de los documentos faltantes opera la presunción del Art. 805: se tendrán por ciertos los ' +
      'hechos que el trabajador afirme respecto de ellos, salvo que se acrediten por otro medio. Reunirlos ahora ' +
      'cuesta días; hacerlo después del citatorio, normalmente ya no se puede.', 165);
    doc.text(adv, ml, y); y += adv.length * 4.3 + 6;
    doc.setTextColor(0);
  } else {
    doc.setFont('Roboto', 'bold'); doc.setFontSize(10); doc.setTextColor(21, 128, 61);
    doc.text('El expediente cubre los documentos del Art. 804.', ml, y); y += 8;
    doc.setFont('Roboto', 'normal'); doc.setTextColor(0);
  }

  if (errores.length) {
    salto(20);
    doc.setFontSize(10);
    doc.setTextColor(180, 60, 40);
    doc.text('No se pudo incluir:', ml, y); y += 6;
    doc.setFontSize(8);
    for (const e of errores.slice(0, 20)) {
      salto(8);
      doc.text('• ' + String(e).slice(0, 95), ml + 2, y); y += 4.5;
    }
    doc.setTextColor(0);
  }

  return doc;
}
