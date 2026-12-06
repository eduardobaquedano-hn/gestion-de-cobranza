/**
 * ============================================================
 * DASHBOARD.GS — PREMIUM v2.0
 * Indicadores y estadísticas del Módulo de Gestión de Cobranza.
 *
 * En el MVP este archivo estaba vacío, por lo que la vista
 * "Dashboard" fallaba al invocar google.script.run.getDashboardData().
 * Esta implementación respeta íntegramente los contratos actuales:
 *   - successResponse_ / errorResponse_
 *   - getSessionOrThrow_ / auditFromSession_ / canAccessView_
 *   - Encabezados canónicos de "Histórico de Cobranza"
 *   - Límites de rendimiento de APP_CONFIG.PERFORMANCE
 *
 * Contrato esperado por Scripts.html (no modificar):
 *   data.totalGestiones   -> número
 *   data.deudaRelacionada -> texto/valor mostrable
 *   data.porGestor        -> [{ label, value }]
 *   data.porResultado     -> [{ label, value }]
 * Campos adicionales (premium) son retrocompatibles.
 * ============================================================
 */

function getDashboardData(sessionToken, filters) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const rol = normalizeUpper_(sdata.user.rol);

    // Mismo criterio de permisos que el menú por rol.
    if (!canAccessView_(sdata.user.rol, 'dashboard')) {
      return errorResponse_('No tiene permisos para consultar el dashboard.', '', 'FORBIDDEN');
    }

    filters = sanitizePayloadObject_(filters || {});
    const cacheKey = getDashboardCacheKey_(rol, filters);
    const cached = cacheGetJson_(cacheKey);
    if (cached) return successResponse_(cached, 'Indicadores cargados desde caché.');

    const sh = getCobranzaSheet_();
    const headers = getHeadersFromSheet_(sh);
    const totalRows = getDataRowCount_(sh);

    if (totalRows <= 0) {
      const empty = emptyDashboardPayload_();
      const expedientes = getDashboardExpedientesSummary_();
      const pagos = getDashboardPagosSummary_();
      empty.totalExpedientes = expedientes.total;
      empty.expedientesPorEstado = expedientes.porEstado;
      empty.pagosRegistrados = pagos.total;
      empty.pagosRegistradosMonto = formatMoneyHnl_(pagos.monto);
      empty.pagosRegistradosMontoNumero = round2_(pagos.monto);
      empty.fuentes = { expedientes: expedientes.alcance, pagos: pagos.alcance };
      return successResponse_(empty, 'Sin gestiones registradas.');
    }

    // Ventana de análisis: últimas N filas (las más recientes) para no exceder cuotas.
    const maxScan = Number((APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS) || 2500);
    const readRows = Math.min(totalRows, maxScan);
    const startRow = APP_CONFIG.DATA_START_ROW + (totalRows - readRows);
    const values = sh.getRange(startRow, 1, readRows, headers.length).getDisplayValues();

    const idx = {
      gestor: getColumnIndexByAliases_(headers, ['GESTOR']) - 1,
      resultado: getColumnIndexByAliases_(headers, ['RESULTADO']) - 1,
      estado: getColumnIndexByAliases_(headers, ['ESTADO']) - 1,
      tipo: getColumnIndexByAliases_(headers, ['MÉTODO DE COBRANZA', 'METODO DE COBRANZA', 'TIPO DE COBRANZA']) - 1,
      etapa: getColumnIndexByAliases_(headers, ['ETAPA CRM']) - 1,
      deuda: getColumnIndexByAliases_(headers, ['DEUDA TOTAL']) - 1,
      pagado: getColumnIndexByAliases_(headers, ['DEUDA TOTAL PAGADA']) - 1,
      prob: getColumnIndexByAliases_(headers, ['PROBABILIDAD DE RECUPERACIÓN', 'PROBABILIDAD DE RECUPERACION']) - 1,
      fecha: getColumnIndexByAliases_(headers, ['FECHA']) - 1,
      mes: getColumnIndexByAliases_(headers, ['MES EN CURSO']) - 1,
      activo: getColumnIndexByAliases_(headers, ['ACTIVO_LÓGICO', 'ACTIVO_LOGICO']) - 1,
      rmc: getColumnIndexByAliases_(headers, ['RMC']) - 1
    };

    const fGestor = normalizeUpper_(filters.gestor || filters.GESTOR || '');
    const fResultado = normalizeUpper_(filters.resultado || filters.RESULTADO || '');
    const fMes = normalizeUpper_(filters.mes || filters['MES EN CURSO'] || '');
    const periodDays = [7,30,90,180,365].indexOf(Number(filters.periodDays)) >= 0 ? Number(filters.periodDays) : 0;
    const since = new Date(); if (periodDays) { since.setHours(0,0,0,0); since.setDate(since.getDate() - (periodDays - 1)); }

    const porGestor = {};
    const porResultado = {};
    const porEstado = {};
    const porTipo = {};
    const porEtapa = {};
    const porDia = {};
    const rmcUnicos = {};

    let analizadas = 0;
    let deudaRelacionada = 0;
    let totalRecuperado = 0;
    let conCompromisoPago = 0;
    let probAcumulada = 0;
    let probConteo = 0; let campo = 0; let electronica = 0;

    for (let i = 0; i < values.length; i++) {
      const r = values[i];

      // Respeta la papelera lógica del módulo.
      if (idx.activo >= 0) {
        const activo = normalizeUpper_(r[idx.activo]);
        if (activo === 'NO' || activo === 'FALSE' || activo === 'ELIMINADO') continue;
      }
      if (fGestor && idx.gestor >= 0 && normalizeUpper_(r[idx.gestor]).indexOf(fGestor) === -1) continue;
      if (fResultado && idx.resultado >= 0 && normalizeUpper_(r[idx.resultado]).indexOf(fResultado) === -1) continue;
      if (fMes && idx.mes >= 0 && normalizeUpper_(r[idx.mes]).indexOf(fMes) === -1) continue;
      if (periodDays && (!gestorProfileDate_(idx.fecha >= 0 ? r[idx.fecha] : '') || gestorProfileDate_(r[idx.fecha]) < since)) continue;

      analizadas++;

      countInto_(porGestor, idx.gestor >= 0 ? r[idx.gestor] : '');
      countInto_(porResultado, idx.resultado >= 0 ? r[idx.resultado] : '');
      countInto_(porEstado, idx.estado >= 0 ? r[idx.estado] : '');
      const metodo = idx.tipo >= 0 ? r[idx.tipo] : ''; countInto_(porTipo, metodo); if (normalizeUpper_(metodo).indexOf('CAMPO') >= 0) campo++; if (normalizeUpper_(metodo).indexOf('ELECTRON') >= 0) electronica++;
      countInto_(porEtapa, idx.etapa >= 0 ? r[idx.etapa] : '');
      countInto_(porDia, idx.fecha >= 0 ? r[idx.fecha] : '');

      if (idx.rmc >= 0) {
        const rmc = normalizeRmc_(r[idx.rmc]);
        if (rmc) rmcUnicos[rmc] = true;
      }
      if (idx.deuda >= 0) deudaRelacionada += safeNumber_(r[idx.deuda]);
      if (idx.pagado >= 0) {
        const pagado = safeNumber_(r[idx.pagado]);
        totalRecuperado += pagado;
        if (pagado > 0) conCompromisoPago++;
      }
      if (idx.prob >= 0) {
        const p = safeNumber_(r[idx.prob]);
        if (p > 0) { probAcumulada += p; probConteo++; }
      }
    }

    const efectividad = analizadas > 0 ? (conCompromisoPago / analizadas) * 100 : 0;
    const recuperacion = deudaRelacionada > 0 ? (totalRecuperado / deudaRelacionada) * 100 : 0;
    const expedientes = getDashboardExpedientesSummary_();
    const pagos = getDashboardPagosSummary_();

    const payload = {
      // ---- Contrato original (no romper) ----
      totalGestiones: analizadas,
      gestionesCampo: campo,
      gestionesElectronica: electronica,
      deudaRelacionada: formatMoneyHnl_(deudaRelacionada),
      porGestor: toRankedArray_(porGestor, 12),
      porResultado: toRankedArray_(porResultado, 12),

      // ---- Extensiones premium (retrocompatibles) ----
      deudaRelacionadaNumero: round2_(deudaRelacionada),
      totalRecuperado: formatMoneyHnl_(totalRecuperado),
      totalRecuperadoNumero: round2_(totalRecuperado),
      saldoPendiente: formatMoneyHnl_(Math.max(0, deudaRelacionada - totalRecuperado)),
      contribuyentesUnicos: Object.keys(rmcUnicos).length,
      totalExpedientes: expedientes.total,
      expedientesPorEstado: expedientes.porEstado,
      pagosRegistrados: pagos.total,
      pagosRegistradosMonto: formatMoneyHnl_(pagos.monto),
      pagosRegistradosMontoNumero: round2_(pagos.monto),
      gestionesConPago: conCompromisoPago,
      efectividadPct: round2_(efectividad),
      recuperacionPct: round2_(recuperacion),
      probabilidadPromedio: probConteo ? round2_(probAcumulada / probConteo) : 0,
      ticketPromedio: analizadas ? formatMoneyHnl_(deudaRelacionada / analizadas) : formatMoneyHnl_(0),
      porEstado: toRankedArray_(porEstado, 12),
      porTipo: toRankedArray_(porTipo, 12),
      porEtapa: toRankedArray_(porEtapa, 12),
      tendencia: toDateSeries_(porDia, 14),
      alcance: {
        totalFilasHoja: totalRows,
        filasAnalizadas: readRows,
        parcial: readRows < totalRows,
        aviso: readRows < totalRows
          ? 'Indicadores calculados sobre las ' + readRows + ' gestiones más recientes por límites de rendimiento.'
          : ''
      },
      fuentes: { expedientes: expedientes.alcance, pagos: pagos.alcance },
      generadoEn: formatDateTime_(new Date()),
      filtros: { gestor: fGestor, resultado: fResultado, mes: fMes, periodDays: periodDays }
    };

    cachePutJson_(cacheKey, payload, (APP_CONFIG.CACHE && APP_CONFIG.CACHE.SHORT_SECONDS) || 300);
    auditFromSession_(sdata, {
      modulo: 'DASHBOARD',
      accion: 'CONSULTAR_INDICADORES',
      resultado: 'OK',
      detalle: 'Gestiones analizadas: ' + analizadas
    });

    return successResponse_(payload, 'Indicadores calculados.');
  } catch (e) {
    return errorResponse_('No se pudieron calcular los indicadores', e.message);
  }
}

/** Limpia la caché de indicadores (útil tras cargas masivas). */
function refreshDashboardCache(sessionToken) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'DASHBOARD', accion: 'REFRESCAR_CACHE', resultado: 'OK' });
    return successResponse_({}, 'Caché de indicadores actualizada.');
  } catch (e) {
    return errorResponse_('No se pudo refrescar la caché', e.message);
  }
}

/* ==================== Helpers internos ==================== */

function getDashboardCacheVersion_() {
  return PropertiesService.getScriptProperties().getProperty('DASHBOARD_CACHE_VERSION') || '1';
}
function getDashboardCacheKey_(rol, filters) {
  const filterPart = Utilities.base64EncodeWebSafe(JSON.stringify(filters || {})).substring(0, 80);
  return 'DASHBOARD_V3_1_1_' + getDashboardCacheVersion_() + '_' + rol + '_' + filterPart;
}
function invalidateDashboardCache_() {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(10000);
    locked = true;
    const props = PropertiesService.getScriptProperties();
    const current = Number(props.getProperty('DASHBOARD_CACHE_VERSION') || '1');
    props.setProperty('DASHBOARD_CACHE_VERSION', String(current + 1));
  } catch (e) {
    // La escritura operativa ya fue confirmada; una invalidación fallida no debe
    // convertirla en error. La caché vigente expira por su TTL normal.
    Logger.log('DASHBOARD_CACHE_INVALIDATION_ERROR: ' + e.message);
  } finally {
    if (locked) lock.releaseLock();
  }
}

function emptyDashboardPayload_() {
  return {
    totalGestiones: 0,
    gestionesCampo: 0,
    gestionesElectronica: 0,
    deudaRelacionada: formatMoneyHnl_(0),
    porGestor: [],
    porResultado: [],
    deudaRelacionadaNumero: 0,
    totalRecuperado: formatMoneyHnl_(0),
    totalRecuperadoNumero: 0,
    saldoPendiente: formatMoneyHnl_(0),
    contribuyentesUnicos: 0,
    totalExpedientes: 0,
    expedientesPorEstado: [],
    pagosRegistrados: 0,
    pagosRegistradosMonto: formatMoneyHnl_(0),
    pagosRegistradosMontoNumero: 0,
    gestionesConPago: 0,
    efectividadPct: 0,
    recuperacionPct: 0,
    probabilidadPromedio: 0,
    ticketPromedio: formatMoneyHnl_(0),
    porEstado: [],
    porTipo: [],
    porEtapa: [],
    tendencia: [],
    alcance: { totalFilasHoja: 0, filasAnalizadas: 0, parcial: false, aviso: '' },
    fuentes: { expedientes: {}, pagos: {} },
    generadoEn: formatDateTime_(new Date()),
    filtros: {}
  };
}

function getDashboardSourceSnapshot_(sheet) {
  const headers = getHeadersFromSheet_(sheet);
  const totalRows = getDataRowCount_(sheet);
  const maxScan = Number((APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS) || 2500);
  const readRows = Math.min(totalRows, maxScan);
  const startRow = APP_CONFIG.DATA_START_ROW + Math.max(0, totalRows - readRows);
  return {
    headers: headers,
    totalRows: totalRows,
    readRows: readRows,
    values: readRows ? sheet.getRange(startRow, 1, readRows, headers.length).getDisplayValues() : [],
    alcance: {
      totalFilasHoja: totalRows,
      filasAnalizadas: readRows,
      parcial: readRows < totalRows,
      aviso: readRows < totalRows ? 'Resumen calculado sobre las ' + readRows + ' filas más recientes.' : ''
    }
  };
}

function getDashboardExpedientesSummary_() {
  try {
    const snapshot = getDashboardSourceSnapshot_(getExpedientesSheet_());
    const estadoIndex = getColumnIndexByAliases_(snapshot.headers, ['ESTADO']) - 1;
    const porEstado = {};
    snapshot.values.forEach(row => countInto_(porEstado, estadoIndex >= 0 ? row[estadoIndex] : ''));
    return { total: snapshot.totalRows, porEstado: toRankedArray_(porEstado, 12), alcance: snapshot.alcance };
  } catch (e) {
    return { total: 0, porEstado: [], alcance: { disponible: false, aviso: 'Histórico de Expedientes no disponible: ' + e.message } };
  }
}

function getDashboardPagosSummary_() {
  try {
    const snapshot = getDashboardSourceSnapshot_(getPagosSheet_());
    const amountIndex = getColumnIndexByAliases_(snapshot.headers, ['MONTO PAGADO', 'VALOR PAGADO', 'TOTAL PAGADO', 'MONTO', 'PAGO']) - 1;
    let monto = 0;
    if (amountIndex >= 0) snapshot.values.forEach(row => { monto += safeNumber_(row[amountIndex]); });
    return { total: snapshot.totalRows, monto: monto, alcance: snapshot.alcance };
  } catch (e) {
    return { total: 0, monto: 0, alcance: { disponible: false, aviso: 'Histórico de Pagos no disponible: ' + e.message } };
  }
}

function getExpedienteDashboard(sessionToken, rmc) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    if (!canAccessView_(session.user.rol, 'expedientes')) return errorResponse_('No tiene permisos para consultar el expediente.', '', 'FORBIDDEN');
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');
    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) return errorResponse_('Expediente no encontrado.');

    const maxMatches = APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES;
    const gestiones = findRowsByColumnValue_(getCobranzaSheet_(), ['RMC'], rmc, { maxMatches: maxMatches, matchEntireCell: true });
    const pagos = findRowsByColumnValue_(getPagosSheet_(), ['RMC'], rmc, { maxMatches: maxMatches, matchEntireCell: true });
    const resumenGestiones = summarizeExpedienteGestiones_(gestiones.rows);
    const resumenPagos = summarizeExpedientePagos_(pagos.rows);
    const estado = getValueByAliases_(expediente.data, ['ESTADO']);

    const payload = {
      rmc: rmc,
      estado: estado,
      totalGestiones: gestiones.totalMatches,
      totalPagos: pagos.totalMatches,
      promesas: resumenGestiones.promesas,
      contactos: resumenGestiones.contactos,
      ultimoPago: resumenPagos.ultimo,
      ultimaGestion: resumenGestiones.ultima,
      deudaRelacionada: resumenGestiones.deudaRelacionada,
      recuperado: resumenGestiones.recuperado,
      saldoPendiente: resumenGestiones.saldoPendiente,
      alcance: {
        gestionesTruncadas: gestiones.truncated,
        pagosTruncados: pagos.truncated,
        aviso: gestiones.truncated || pagos.truncated ? 'Algunos indicadores se calcularon con el límite operativo de registros por RMC.' : ''
      }
    };
    auditFromSession_(session, { modulo: 'EXPEDIENTES', accion: 'CONSULTAR_DASHBOARD_EXPEDIENTE', registroId: rmc, detalle: 'Gestiones: ' + gestiones.totalMatches + ' | Pagos: ' + pagos.totalMatches });
    return successResponse_(payload, 'Indicadores del expediente cargados.');
  } catch (e) { return errorResponse_('No se pudieron calcular los indicadores del expediente', e.message); }
}

function summarizeExpedienteGestiones_(rows) {
  const result = { promesas: 0, contactos: {}, ultimaRow: null, deuda: 0, recuperado: 0 };
  (rows || []).forEach(item => {
    const data = item.data || {};
    const resultado = normalizeUpper_(getValueByAliases_(data, ['RESULTADO']));
    if (resultado.indexOf('PROMESA') >= 0) result.promesas++;
    const contacto = normalizeText_(getValueByAliases_(data, ['CONTACTO', 'NOMBRE CONTACTO']));
    if (contacto) result.contactos[contacto] = true;
    if (!result.ultimaRow || dashboardRowDateValue_(data, ['FECHA'], ['HORA']) >= dashboardRowDateValue_(result.ultimaRow.data, ['FECHA'], ['HORA'])) result.ultimaRow = item;
    result.deuda += safeNumber_(getValueByAliases_(data, ['DEUDA TOTAL']));
    result.recuperado += safeNumber_(getValueByAliases_(data, ['DEUDA TOTAL PAGADA', 'TOTAL PAGADO']));
  });
  return {
    promesas: result.promesas,
    contactos: Object.keys(result.contactos).length,
    ultima: dashboardMilestone_(result.ultimaRow ? result.ultimaRow.data : {}, ['FECHA'], ['HORA']),
    deudaRelacionada: formatMoneyHnl_(result.deuda),
    recuperado: formatMoneyHnl_(result.recuperado),
    saldoPendiente: formatMoneyHnl_(Math.max(0, result.deuda - result.recuperado))
  };
}

function summarizeExpedientePagos_(rows) {
  let latest = null;
  (rows || []).forEach(item => {
    if (!latest || dashboardRowDateValue_(item.data, ['FECHA DE PAGO', 'FECHA PAGO', 'FECHA'], []) >= dashboardRowDateValue_(latest.data, ['FECHA DE PAGO', 'FECHA PAGO', 'FECHA'], [])) latest = item;
  });
  return { ultimo: dashboardMilestone_(latest ? latest.data : {}, ['FECHA DE PAGO', 'FECHA PAGO', 'FECHA'], []) };
}

function dashboardRowDateValue_(data, dateAliases, timeAliases) {
  const date = getValueByAliases_(data || {}, dateAliases || []);
  const time = getValueByAliases_(data || {}, timeAliases || []);
  return dateSortKey_(date) * 1000000 + Number(String(time || '').replace(/\D/g, '').substring(0, 6) || 0);
}

function dashboardMilestone_(data, dateAliases, timeAliases) {
  if (!data || !Object.keys(data).length) return { fecha: '', detalle: '' };
  const fecha = getValueByAliases_(data, dateAliases || []);
  const time = getValueByAliases_(data, timeAliases || []);
  return {
    fecha: normalizeText_(fecha) + (normalizeText_(time) ? ' ' + normalizeText_(time) : ''),
    detalle: getValueByAliases_(data, ['RESULTADO', 'RECIBO', 'MONTO PAGADO', 'VALOR PAGADO', 'TOTAL PAGADO', 'MONTO'])
  };
}

function countInto_(map, rawValue) {
  const key = normalizeText_(rawValue) || 'SIN DATO';
  map[key] = (map[key] || 0) + 1;
}

function toRankedArray_(map, limit) {
  const arr = Object.keys(map).map(function (k) { return { label: k, value: map[k] }; });
  arr.sort(function (a, b) { return b.value - a.value; });
  return limit ? arr.slice(0, limit) : arr;
}

function toDateSeries_(map, limit) {
  const arr = Object.keys(map)
    .filter(function (k) { return k && k !== 'SIN DATO'; })
    .map(function (k) { return { label: k, value: map[k], sort: dateSortKey_(k) }; });
  arr.sort(function (a, b) { return a.sort - b.sort; });
  return arr.slice(-1 * (limit || 14)).map(function (x) { return { label: x.label, value: x.value }; });
}

function dateSortKey_(text) {
  const m = String(text || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return Number(m[3] + m[2] + m[1]);
  const d = new Date(text);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function round2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }

function formatMoneyHnl_(n) {
  const value = Number(n) || 0;
  const fixed = Math.abs(value).toFixed(2);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (value < 0 ? '-L ' : 'L ') + parts.join('.');
}
