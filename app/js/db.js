/**
 * Capital Humano MX — Capa de Datos (Supabase)
 * Todas las operaciones CRUD con aislamiento por empresa
 */

// Acceso seguro al cliente (siempre lee window.supabase para evitar conflictos)
const _q = () => window.supabase;

// ─── TRABAJADORES ─────────────────────────────────────────────────────────────
const db = {

  // Trabajadores
  async getTrabajadores(filtros = {}) {
    let q = _q().from('trabajadores').select('*, sucursales(id,nombre)').order('nombre');
    if (filtros.estado)     q = q.eq('estado', filtros.estado);
    if (filtros.search)     q = q.ilike('nombre', `%${filtros.search}%`);
    if (filtros.sucursalId !== undefined) {
      if (filtros.sucursalId === null) q = q.is('sucursal_id', null);
      else q = q.eq('sucursal_id', filtros.sucursalId);
    }
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getTrabajador(id) {
    const { data, error } = await _q().from('trabajadores').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  async createTrabajador(datos, empresaId) {
    const { data, error } = await _q().from('trabajadores')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  // `expectedUpdatedAt` es opcional: si se pasa, el UPDATE sólo aplica si
  // nadie más modificó el registro desde que se leyó (optimistic locking).
  // Si el registro cambió mientras tanto, no se sobreescribe en silencio —
  // se lanza un error claro para que el usuario recargue y reintente.
  async updateTrabajador(id, datos, expectedUpdatedAt) {
    let q = _q().from('trabajadores').update(datos).eq('id', id);
    if (expectedUpdatedAt) q = q.eq('updated_at', expectedUpdatedAt);
    const { data, error } = await q.select('id');
    if (error) throw error;
    if (expectedUpdatedAt && (!data || data.length === 0)) {
      throw new Error('Alguien más editó a este trabajador mientras tanto. Recarga la página e intenta de nuevo.');
    }
  },

  async darDeBaja(id, tipoBaja, fechaBaja, expectedUpdatedAt) {
    let q = _q().from('trabajadores')
      .update({ estado:'baja', tipo_baja: tipoBaja, fecha_baja: fechaBaja }).eq('id', id);
    if (expectedUpdatedAt) q = q.eq('updated_at', expectedUpdatedAt);
    const { data, error } = await q.select('id');
    if (error) throw error;
    if (expectedUpdatedAt && (!data || data.length === 0)) {
      throw new Error('Alguien más editó a este trabajador mientras tanto (puede que ya se haya dado de baja). Recarga la página e intenta de nuevo.');
    }
  },

  // Asistencia
  async getAsistencia(trabajadorId, mes) {
    const inicio = `${mes}-01`;
    const fin = new Date(mes + '-01');
    fin.setMonth(fin.getMonth() + 1);
    fin.setDate(fin.getDate() - 1);
    const finStr = fin.toISOString().split('T')[0];

    const { data, error } = await _q().from('asistencia')
      .select('*').eq('trabajador_id', trabajadorId)
      .gte('fecha', inicio).lte('fecha', finStr).order('fecha');
    if (error) throw error;
    return data || [];
  },

  async getAsistenciaTodos(mes) {
    const inicio = `${mes}-01`;
    const fin = new Date(mes + '-01');
    fin.setMonth(fin.getMonth() + 1);
    fin.setDate(fin.getDate() - 1);
    const { data, error } = await _q().from('asistencia')
      .select('*, trabajadores(nombre, puesto)')
      .gte('fecha', inicio).lte('fecha', fin.toISOString().split('T')[0])
      .order('fecha', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async createAsistencia(datos, empresaId) {
    const { data, error } = await _q().from('asistencia')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async deleteAsistencia(id) {
    const { error } = await _q().from('asistencia').delete().eq('id', id);
    if (error) throw error;
  },

  /**
   * Causal de rescisión por faltas injustificadas (Art. 47 Fracc. X LFT):
   * 3 o más inasistencias dentro de un periodo de 30 días naturales.
   * El aviso solo debe mostrarse mientras el derecho del patrón a rescindir
   * sin responsabilidad siga vigente — Art. 517 Fracc. I LFT le da 30 días
   * naturales contados a partir de la 3ra inasistencia (fecha en que se
   * conoce la causa) para ejercerlo; pasado ese plazo, prescribe.
   * Devuelve null si no hay causal vigente, o { faltas, fechaTercera,
   * fechaLimite, diasRestantes } si sí la hay.
   */
  async getCausalFaltas47X(trabajadorId) {
    // tipo='falta' es, por definición desde la migración 36, la falta
    // INJUSTIFICADA (la justificada tiene su propio tipo 'falta_justif') —
    // mismo criterio que usan asistencia.js y el resto del motor de alertas.
    const { data, error } = await _q().from('asistencia')
      .select('id, fecha')
      .eq('trabajador_id', trabajadorId)
      .eq('tipo', 'falta')
      .order('fecha');
    if (error) throw error;
    const faltas = data || [];
    if (faltas.length < 3) return null;

    // Ventana de 3 faltas más reciente que cabe dentro de 30 días naturales
    // (de la 1ra a la 3ra de ese grupo) — puede haber varias, se usa la última.
    let idxTercera = -1;
    for (let i = 2; i < faltas.length; i++) {
      const d1 = new Date(faltas[i - 2].fecha + 'T00:00:00');
      const d3 = new Date(faltas[i].fecha + 'T00:00:00');
      const dias = Math.round((d3 - d1) / 86400000);
      if (dias <= 30) idxTercera = i;
    }
    if (idxTercera === -1) return null;

    const fechaTercera = new Date(faltas[idxTercera].fecha + 'T00:00:00');
    const fechaLimite = new Date(fechaTercera);
    fechaLimite.setDate(fechaLimite.getDate() + 30);

    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    if (fechaLimite < hoy) return null; // prescribió el derecho a rescindir

    return {
      // Solo las faltas de la ventana causal (de la 1ra a la 3ra de ese grupo)
      // — no todo el historial, que puede incluir faltas fuera de los 30 días.
      faltas: faltas.slice(idxTercera - 2, idxTercera + 1),
      fechaTercera,
      fechaLimite,
      diasRestantes: Math.ceil((fechaLimite - hoy) / 86400000),
    };
  },

  // Actas
  async getActas(filtros = {}) {
    let q = _q().from('actas').select('*, trabajadores(nombre, puesto, telefono)').order('creado_en', { ascending:false });
    if (filtros.trabajadorId) q = q.eq('trabajador_id', filtros.trabajadorId);
    if (filtros.tipo)         q = q.eq('tipo', filtros.tipo);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getActa(id) {
    const { data, error } = await _q().from('actas').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  async createActa(datos, empresaId) {
    const { data, error } = await _q().from('actas')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  // Medidas disciplinarias (migración 55) — suspensiones y amonestaciones
  // impuestas mediante acta administrativa (art. 423 fr. X LFT).
  async getMedidasDisciplinarias(filtros = {}) {
    let q = _q().from('medidas_disciplinarias')
      .select('*, trabajadores(nombre, puesto, telefono), ' +
              'actas(id, fecha, tipo, tipo_falta, tipo_falta_label, causal, manifestacion_trabajador)')
      .order('creado_en', { ascending:false });
    if (filtros.trabajadorId) q = q.eq('trabajador_id', filtros.trabajadorId);
    if (filtros.tipo)         q = q.eq('tipo', filtros.tipo);
    if (filtros.estado)       q = q.eq('estado', filtros.estado);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getMedidaDisciplinaria(id) {
    const { data, error } = await _q().from('medidas_disciplinarias')
      .select('*, trabajadores(nombre, puesto, telefono), actas(*)')
      .eq('id', id).single();
    if (error) throw error;
    return data;
  },

  /**
   * Actas que todavía no tienen una sanción vigente registrada.
   *
   * Es la lista que alimenta "+ Registrar sanción": el módulo sólo permite
   * sancionar a partir de un acta ya levantada, y una misma acta no puede
   * sostener dos castigos vigentes por los mismos hechos.
   */
  async getActasSinMedida() {
    const [actasRes, medidasRes] = await Promise.all([
      _q().from('actas')
        .select('id, trabajador_id, fecha, tipo, tipo_falta, tipo_falta_label, causal, descripcion, manifestacion_trabajador, trabajadores(nombre, puesto)')
        .order('fecha', { ascending:false }),
      _q().from('medidas_disciplinarias').select('acta_id').eq('estado', 'vigente'),
    ]);
    if (actasRes.error)   throw actasRes.error;
    if (medidasRes.error) throw medidasRes.error;
    const conMedida = new Set((medidasRes.data || []).map(m => m.acta_id));
    return (actasRes.data || []).filter(a => !conMedida.has(a.id));
  },

  async createMedidaDisciplinaria(datos, empresaId) {
    const { data, error } = await _q().from('medidas_disciplinarias')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async updateMedidaDisciplinaria(id, datos) {
    const { data, error } = await _q().from('medidas_disciplinarias')
      .update(datos).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  /**
   * Días de suspensión ya escritos en asistencia para un rango.
   * Sirve para no duplicarlos al reintentar y para poder retirarlos si la
   * medida se cancela antes de ejecutarse.
   */
  async getAsistenciaRango(trabajadorId, desde, hasta) {
    const { data, error } = await _q().from('asistencia')
      .select('*').eq('trabajador_id', trabajadorId)
      .gte('fecha', desde).lte('fecha', hasta).order('fecha');
    if (error) throw error;
    return data || [];
  },

  /**
   * Marca (upsert) los días de una suspensión en el control de asistencia.
   * Va por `trabajador_id,fecha`, que es el UNIQUE de la tabla (migración 03),
   * así que sobrescribe el registro previo del día en vez de duplicarlo.
   */
  async marcarDiasSuspension(trabajadorId, fechas, empresaId, observaciones) {
    if (!fechas || !fechas.length) return [];
    const filas = fechas.map(f => ({
      empresa_id: empresaId, trabajador_id: trabajadorId, fecha: f,
      tipo: 'suspension', observaciones: observaciones || null,
    }));
    const { data, error } = await _q().from('asistencia')
      .upsert(filas, { onConflict: 'trabajador_id,fecha' }).select();
    if (error) throw error;
    return data || [];
  },

  /** Retira los días de suspensión de asistencia (al cancelar la medida). */
  async borrarDiasSuspension(trabajadorId, fechas) {
    if (!fechas || !fechas.length) return;
    const { error } = await _q().from('asistencia')
      .delete().eq('trabajador_id', trabajadorId)
      .eq('tipo', 'suspension').in('fecha', fechas);
    if (error) throw error;
  },

  // Contratos
  async getContratos(trabajadorId) {
    const { data, error } = await _q().from('contratos')
      .select('*').eq('trabajador_id', trabajadorId).order('fecha_generacion', { ascending:false });
    if (error) throw error;
    return data || [];
  },

  async createContrato(datos, empresaId) {
    const { data, error } = await _q().from('contratos')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  // Bajas
  async createBaja(datos, empresaId) {
    const { data, error } = await _q().from('bajas')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async getBajas(filtros = {}) {
    let q = _q().from('bajas').select('*, trabajadores(nombre, puesto)').order('creado_en', { ascending:false });
    if (filtros.trabajadorId) q = q.eq('trabajador_id', filtros.trabajadorId);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  // ─── Propuestas de baja (migración 38) ────────────────────────────────────
  // Borrador de negociación de un trabajador TODAVÍA ACTIVO. Solo puede haber
  // uno en estado 'borrador' por trabajador (índice único parcial en la BD).

  async getPropuestaBaja(trabajadorId) {
    if (!trabajadorId) return null;
    const { data, error } = await _q().from('propuestas_baja')
      .select('*').eq('trabajador_id', trabajadorId).eq('estado', 'borrador').maybeSingle();
    if (error) throw error;
    return data || null;
  },

  async guardarPropuestaBaja(datos, empresaId) {
    const existente = await this.getPropuestaBaja(datos.trabajador_id);
    if (existente) {
      const { data, error } = await _q().from('propuestas_baja')
        .update(datos).eq('id', existente.id).select().single();
      if (error) throw error;
      return data;
    }
    const { data, error } = await _q().from('propuestas_baja')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async marcarPropuestaAplicada(id, bajaId) {
    if (!id) return null;
    const { data, error } = await _q().from('propuestas_baja')
      .update({ estado: 'aplicada', baja_id: bajaId || null }).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async descartarPropuestaBaja(id) {
    if (!id) return null;
    const { error } = await _q().from('propuestas_baja')
      .update({ estado: 'descartada' }).eq('id', id);
    if (error) throw error;
  },

  // ─── Sucursales ───────────────────────────────────────────────────────────
  async getSucursales(soloActivas = false) {
    let q = _q().from('sucursales').select('*').order('tipo').order('nombre');
    if (soloActivas) q = q.eq('activa', true);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getSucursal(id) {
    if (!id) return null;
    const { data, error } = await _q().from('sucursales').select('*').eq('id', id).single();
    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  },

  async getMatriz() {
    const { data, error } = await _q().from('sucursales').select('*').eq('tipo','matriz').maybeSingle();
    if (error) throw error;
    return data || null;
  },

  async createSucursal(datos, empresaId) {
    const { data, error } = await _q().from('sucursales')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async updateSucursal(id, datos) {
    const { error } = await _q().from('sucursales').update(datos).eq('id', id);
    if (error) throw error;
  },

  async toggleSucursal(id, activa) {
    const { error } = await _q().from('sucursales').update({ activa }).eq('id', id);
    if (error) throw error;
  },

  async countTrabajadoresBySucursal(sucursalId) {
    const q = sucursalId
      ? _q().from('trabajadores').select('id', { count:'exact', head:true }).eq('sucursal_id', sucursalId).eq('estado','activo')
      : _q().from('trabajadores').select('id', { count:'exact', head:true }).is('sucursal_id', null).eq('estado','activo');
    const { count } = await q;
    return count || 0;
  },

  async ensureMatriz(empresa) {
    const { data } = await _q().rpc('get_or_create_matriz');
    return data;
  },

  // ─── Puestos (plantillas de puesto) ───────────────────────────────────────
  async getPuestos(soloActivos = true) {
    let q = _q().from('puestos').select('*').order('nombre');
    if (soloActivos) q = q.eq('activo', true);
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  async getPuesto(id) {
    if (!id) return null;
    const { data, error } = await _q().from('puestos').select('*').eq('id', id).single();
    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  },

  async createPuesto(datos, empresaId) {
    const { data, error } = await _q().from('puestos')
      .insert({ ...datos, empresa_id: empresaId }).select().single();
    if (error) throw error;
    return data;
  },

  async updatePuesto(id, datos) {
    const { error } = await _q().from('puestos').update(datos).eq('id', id);
    if (error) throw error;
  },

  async togglePuesto(id, activo) {
    const { error } = await _q().from('puestos').update({ activo }).eq('id', id);
    if (error) throw error;
  },

  async countTrabajadoresByPuesto(puestoId) {
    const { count } = await _q().from('trabajadores')
      .select('id', { count:'exact', head:true })
      .eq('puesto_id', puestoId).eq('estado','activo');
    return count || 0;
  },

  // ─── Dashboard KPIs ───────────────────────────────────────────────────────
  async getKPIs() {
    const empresaId = CTX?.empresa?.id;
    if (!empresaId) return { empleadosActivos: 0, faltasMes: 0, actasMes: 0, bajasMes: 0, nominaMes: null };

    const now = new Date();
    const mesStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const inicio = `${mesStr}-01`;
    const fin    = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];

    const [tActivos, fMes, aMes, bMes, nomina] = await Promise.all([
      _q().from('trabajadores').select('id', { count:'exact', head:true }).eq('empresa_id', empresaId).eq('estado','activo'),
      // Solo faltas: antes contaba TODOS los registros de asistencia del mes
      // (asistencias, retardos, vacaciones…), así que el KPI "Faltas este mes"
      // mostraba el total de incidencias capturadas, no las faltas.
      _q().from('asistencia').select('id', { count:'exact', head:true }).eq('empresa_id', empresaId).eq('tipo','falta').gte('fecha', inicio),
      _q().from('actas').select('id', { count:'exact', head:true }).eq('empresa_id', empresaId).gte('creado_en', inicio),
      _q().from('trabajadores').select('id', { count:'exact', head:true }).eq('empresa_id', empresaId).eq('estado','baja').gte('fecha_baja', inicio),
      this.getCostoNominaMes(empresaId, inicio, fin).catch(() => null),
    ]);

    return {
      empleadosActivos: tActivos.count || 0,
      faltasMes:        fMes.count || 0,
      actasMes:         aMes.count || 0,
      bajasMes:         bMes.count || 0,
      nominaMes:        nomina,
    };
  },

  /**
   * Costo de la nómina del mes: neto pagado + lo que la empresa paga encima
   * (cuotas patronales IMSS, INFONAVIT 5% e ISN — migración 32).
   * Devuelve null si no hay períodos del mes.
   */
  async getCostoNominaMes(empresaId, inicio, fin) {
    const { data: periodos } = await _q().from('periodos_nomina')
      .select('id').eq('empresa_id', empresaId)
      .gte('fecha_fin', inicio).lte('fecha_fin', fin);
    if (!periodos?.length) return null;

    const { data: recibos, error } = await _q().from('recibos_nomina')
      .select('total_percepciones, neto_pagar, imss_patronal, infonavit_patronal, isn')
      .in('periodo_id', periodos.map(p => p.id));
    // Tolerancia: sin la migración 32 no existen las columnas patronales
    if (error) {
      if (!/imss_patronal|infonavit_patronal|isn/i.test(error.message || '')) throw error;
      console.warn('Columnas patronales no disponibles — aplica la migración 32_migration_fiscal_patronal.sql');
      const { data: base } = await _q().from('recibos_nomina')
        .select('total_percepciones, neto_pagar').in('periodo_id', periodos.map(p => p.id));
      const bruto = (base || []).reduce((s, r) => s + parseFloat(r.total_percepciones || 0), 0);
      return { neto: (base || []).reduce((s, r) => s + parseFloat(r.neto_pagar || 0), 0),
               bruto, patronal: 0, total: bruto, recibos: (base || []).length, parcial: true };
    }

    const num = (r, k) => parseFloat(r[k] || 0);
    const bruto    = (recibos || []).reduce((s, r) => s + num(r, 'total_percepciones'), 0);
    const neto     = (recibos || []).reduce((s, r) => s + num(r, 'neto_pagar'), 0);
    const patronal = (recibos || []).reduce((s, r) =>
      s + num(r, 'imss_patronal') + num(r, 'infonavit_patronal') + num(r, 'isn'), 0);

    return {
      neto:     parseFloat(neto.toFixed(2)),
      bruto:    parseFloat(bruto.toFixed(2)),
      patronal: parseFloat(patronal.toFixed(2)),
      total:    parseFloat((bruto + patronal).toFixed(2)),
      recibos:  (recibos || []).length,
      parcial:  false,
    };
  },

  async getIncidenciasRecientes() {
    const empresaId = CTX?.empresa?.id;
    const q = empresaId
      ? _q().from('asistencia').select('*, trabajadores(nombre)').eq('empresa_id', empresaId)
      : _q().from('asistencia').select('*, trabajadores(nombre)');
    const { data } = await q.order('creado_en', { ascending:false }).limit(10);
    return data || [];
  },

  async getNominaPendiente(empresaId) {
    const hoy = new Date();
    const limite = new Date(hoy); limite.setDate(hoy.getDate() + 3);
    const limiteStr = limite.toISOString().split('T')[0];
    const { data } = await _q().from('periodos_nomina')
      .select('nombre, fecha_fin, tipo, cerrado')
      .eq('empresa_id', empresaId)
      .eq('cerrado', false)
      .lte('fecha_fin', limiteStr)
      .order('fecha_fin')
      .limit(1)
      .maybeSingle();
    return data || null;
  },

  // ─── Historial de salarios ────────────────────────────────────────────────
  async getHistorialSalarios(trabajadorId) {
    const { data, error } = await _q().from('historial_salarios')
      .select('*').eq('trabajador_id', trabajadorId)
      .order('fecha_cambio', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async registrarCambioSalario(trabajadorId, salarioAnterior, salarioNuevo, motivo, empresaId) {
    const { error } = await _q().from('historial_salarios').insert({
      trabajador_id: trabajadorId, empresa_id: empresaId,
      salario_anterior: salarioAnterior, salario_nuevo: salarioNuevo,
      motivo: motivo || null,
      fecha_cambio: new Date().toISOString().split('T')[0],
    });
    if (error) throw error;
  },
};
