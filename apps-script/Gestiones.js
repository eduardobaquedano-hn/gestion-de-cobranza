function createGestion(sessionToken, payload) {
  let traceStage = 'SESION';
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    traceStage = 'VALIDANDO_ENTRADA';
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    payload = sanitizePayloadObject_(payload || {});
    const rmc = normalizeRmc_(payload.RMC || payload['RMC']);
    const isInitialExpedienteGestion = normalizeUpper_(payload.__CREACION_INICIAL_EXPEDIENTE) === 'SI';
    assertNotEmpty_(rmc, 'RMC');
    if (!isInitialExpedienteGestion) {
      assertNotEmpty_(payload['TIPO DE COBRANZA'], 'Tipo de cobranza');
      assertNotEmpty_(payload.ESTADO, 'Estado');
      assertNotEmpty_(payload.RESULTADO, 'Resultado');
    }

    traceStage = 'BUSCANDO_EXPEDIENTE';
    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) {
      return errorResponse_('El RMC no posee un expediente activo. Debe crear el expediente antes de registrar gestiones.');
    }
    const expedienteData = expediente.data || {};

    traceStage = 'PREPARANDO_HISTORICO';
    const sh = getCobranzaSheet_();
    ensureHeaders_(sh, CANONICAL_HEADERS.COBRANZA);
    const headers = getHeadersFromSheet_(sh);
    const gestionId = generateGestionId_();
    const now = new Date();
    traceStage = 'CONSTRUYENDO_REGISTRO';
    const rowObj = {};
    headers.forEach(h => rowObj[h] = '');

    putByAliases_(rowObj, headers, ['ID GESTIÓN','ID GESTION'], String(gestionId));
    putByAliases_(rowObj, headers, ['ESTATUS GESTIÓN','ESTATUS GESTION'], 'ACTIVO');
    putByAliases_(rowObj, headers, ['FECHA DE MODIFICACIÓN'], '');
    putByAliases_(rowObj, headers, ['HORA DE MODIFICACIÓN'], '');
    putByAliases_(rowObj, headers, ['CAMBIOS REALIZADOS'], 'ALTA INICIAL DESDE EXPEDIENTE');
    putByAliases_(rowObj, headers, ['USUARIO QUE MODIFICÓ'], sdata.user.usuario);
    putByAliases_(rowObj, headers, ['RMC'], rmc);
    putByAliases_(rowObj, headers, ['NOMBRE CONTRIBUYENTE'], getValueByAliases_(expedienteData, ['NOMBRE','NOMBRE CONTRIBUYENTE']) || payload['NOMBRE CONTRIBUYENTE'] || '');
    putByAliases_(rowObj, headers, ['COLONIA'], getValueByAliases_(expedienteData, ['COLONIA']) || payload.COLONIA || '');
    putByAliases_(rowObj, headers, ['CLAVE CATASTRAL VISITADA'], getValueByAliases_(expedienteData, ['CLAVE CATASTRAL','CATASTRAL','CLAVE CATASTRAL VISITADA']) || payload['CLAVE CATASTRAL VISITADA'] || '');
    copyDebtFromExpedienteToGestion_(headers, rowObj, expedienteData);
    putByAliases_(rowObj, headers, ['FECHA'], formatDate_(now));
    putByAliases_(rowObj, headers, ['HORA'], formatTime_(now));
    putByAliases_(rowObj, headers, ['GESTOR'], sdata.user.usuario);
    putByAliases_(rowObj, headers, ['MÉTODO DE COBRANZA', 'METODO DE COBRANZA'], payload['MÉTODO DE COBRANZA'] || payload['METODO DE COBRANZA'] || '');
    putByAliases_(rowObj, headers, ['TIPO DE COBRANZA'], payload['TIPO DE COBRANZA']);
    putByAliases_(rowObj, headers, ['ESTADO'], payload.ESTADO);
    putByAliases_(rowObj, headers, ['RESULTADO'], payload.RESULTADO);
    putByAliases_(rowObj, headers, ['PRÓXIMA GESTIÓN'], payload['PRÓXIMA GESTIÓN'] || '');
    putByAliases_(rowObj, headers, ['FECHA PRÓXIMA GESTIÓN'], fromDateInput_(payload['FECHA PRÓXIMA GESTIÓN'] || ''));
    putByAliases_(rowObj, headers, ['PROBABILIDAD DE RECUPERACIÓN'], payload['PROBABILIDAD DE RECUPERACIÓN'] || '');
    putByAliases_(rowObj, headers, ['SE TUVO RESPUESTA DE PAGO DE VECINO'], payload['SE TUVO RESPUESTA DE PAGO DE VECINO'] || '');
    putByAliases_(rowObj, headers, ['TIPO ACUERDO DE PAGO'], payload['TIPO ACUERDO DE PAGO'] || '');
    putByAliases_(rowObj, headers, ['DEUDA CAPITAL PAGADA'], sanitizeNumberLike_(payload['DEUDA CAPITAL PAGADA']));
    putByAliases_(rowObj, headers, ['DEUDA INTERESES PAGADA'], sanitizeNumberLike_(payload['DEUDA INTERESES PAGADA']));
    putByAliases_(rowObj, headers, ['DEUDA TOTAL PAGADA'], sanitizeNumberLike_(payload['DEUDA TOTAL PAGADA']));
    putByAliases_(rowObj, headers, ['FECHA DE PAGO'], fromDateInput_(payload['FECHA DE PAGO'] || ''));
    putByAliases_(rowObj, headers, ['ETAPA CRM'], payload['ETAPA CRM'] || '');
    putByAliases_(rowObj, headers, ['CANAL DE COMUNICACIÓN','CANAL DE COMUNICACION'], payload['CANAL DE COMUNICACIÓN'] || '');
    putByAliases_(rowObj, headers, ['ACTIVO_LÓGICO','ACTIVO_LOGICO'], 'SI');
    putByAliases_(rowObj, headers, ['ELIMINADO_POR'], '');
    putByAliases_(rowObj, headers, ['MES EN CURSO'], payload['MES EN CURSO'] || currentMonthFolderName_());
    putByAliases_(rowObj, headers, ['TIPO REQUERIMIENTO'], payload['TIPO REQUERIMIENTO'] || payload['TIPO DE COBRANZA'] || '');
    putByAliases_(rowObj, headers, ['OBSERVACIONES'], payload.OBSERVACIONES || payload['OBSERVACIÓN / COMENTARIO DE GESTIÓN'] || '');

    // Las evidencias se suben en una segunda llamada con appendEvidenciasGestion().
    // Esto evita que un archivo pesado haga fallar o reinicie el guardado principal.
    putByAliases_(rowObj, headers, ['LINK CARPETA DRIVE'], '');

    traceStage = 'ESCRIBIENDO_HISTORICO';
    sh.appendRow(rowFromObject_(headers, rowObj));
    traceStage = 'FINALIZANDO';
    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'REGISTRO_COBRANZA', accion: 'CREAR_GESTION', registroId: gestionId, detalle: 'RMC ' + rmc });
    return successResponse_({ gestionId, folderUrl: '', evidenciasPendientes: false }, 'Gestión registrada correctamente.');
  } catch (e) {
    Logger.log('GESTION_TRACE_ERROR [' + traceStage + ']: ' + e.message);
    return errorResponse_('No se pudo guardar la gestión [' + traceStage + ']', e.message);
  }
}

function appendEvidenciasGestion(sessionToken, gestionId, rmc, files, mesEnCurso, tipoRequerimiento, metodoCobranza, tipoCobranza) {
  let traceStage = 'SESION';
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    traceStage = 'VALIDANDO_EVIDENCIAS';
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    gestionId = normalizeText_(gestionId);
    if (!gestionId) return errorResponse_('No se recibió ID de gestión para evidencias.');
    files = Array.isArray(files) ? files : [];
    if (!files.length) return successResponse_({ saved: [], folderUrl: '' }, 'Sin evidencias por subir.');

    traceStage = 'BUSCANDO_GESTION';
    const found = findGestionById_(gestionId);
    if (!found) return errorResponse_('Gestión no encontrada para asociar evidencias.');

    const sh = getCobranzaSheet_();
    const headers = getHeadersFromSheet_(sh);
    const rmcFinal = normalizeRmc_(rmc || getValueByAliases_(found.data, ['RMC']));
    if (!rmcFinal) return errorResponse_('La gestión no tiene RMC para crear carpeta de evidencias.');

    const mesFinal = mesEnCurso || getValueByAliases_(found.data, ['MES EN CURSO']) || currentMonthFolderName_();
    const reqFinal = tipoRequerimiento || getValueByAliases_(found.data, ['TIPO REQUERIMIENTO']) || 'Gestión General';
    traceStage = 'RESOLVIENDO_CARPETA';
    const folder = metodoCobranza ? getOrCreateDocumentMethodFolderV315_(rmcFinal, documentDateFromLegacyMonth_(mesFinal), metodoCobranza, tipoCobranza || reqFinal) : buildEvidenceFolder_(rmcFinal, mesFinal, reqFinal);
    traceStage = 'GUARDANDO_EN_DRIVE';
    const saved = saveFilesToDrive_(files, folder);
    const folderUrl = folder.getUrl();

    traceStage = 'ACTUALIZANDO_HISTORICO';
    const linkH = pickHeader_(headers, ['LINK CARPETA DRIVE']);
    if (linkH) setCellByHeader_(sh, headers, found.rowIndex, linkH, folderUrl);
    const mesH = pickHeader_(headers, ['MES EN CURSO']);
    if (mesH) setCellByHeader_(sh, headers, found.rowIndex, mesH, mesFinal);
    const reqH = pickHeader_(headers, ['TIPO REQUERIMIENTO']);
    if (reqH) setCellByHeader_(sh, headers, found.rowIndex, reqH, reqFinal);
    putGestionMetaUpdate_(sh, headers, found.rowIndex, sdata.user.usuario, 'EVIDENCIAS AGREGADAS: ' + saved.length);

    auditFromSession_(sdata, { modulo: 'EVIDENCIAS', accion: 'SUBIR_EVIDENCIAS', registroId: gestionId, detalle: 'Archivos: ' + saved.length });
    return successResponse_({ saved, folderUrl }, 'Evidencias asociadas correctamente.');
  } catch (e) {
    Logger.log('EVIDENCIAS_TRACE_ERROR [' + traceStage + ']: ' + e.message);
    return errorResponse_('No se pudieron subir evidencias [' + traceStage + ']', e.message);
  }
}

function copyDebtFromExpedienteToGestion_(headers, rowObj, expedienteData) {
  getSaldoHeadersV315_().forEach(field => {
    putByAliases_(rowObj, headers, [field], parseSaldoHnlV315_(getValueByAliases_(expedienteData, [field])));
  });
}
function copyDebtFromCarteraToGestion_(headers, rowObj, carteraData) {
  const debtFields = ['BIENES INMUEBLES SALDO ANTERIOR','BIENES INMUEBLES RECARGO ANTERIOR','SERVICIOS PÚBLICOS SALDO ANTERIOR','SERVICIOS PÚBLICOS RECARGO ANTERIOR','CONTRIBUCIÓN POR MEJORAS SALDO ANTERIOR','CONTRIBUCIÓN POR MEJORAS RECARGO ANTERIOR','INDUSTRIA Y COMERCIO SALDO ANTERIOR','INDUSTRIA Y COMERCIO RECARGO ANTERIOR','REPARO INDUSTRIA Y COMERCIO SALDO ANTERIOR','REPARO INDUSTRIA Y COMERCIO RECARGO ANTERIOR','IMPUESTO PERSONAL SALDO ANTERIOR','IMPUESTO PERSONAL RECARGO ANTERIOR','REPARO IMPUESTO PERSONAL SALDO ANTERIOR','REPARO IMPUESTO PERSONAL RECARGO ANTERIOR','GESTIÓN DE LA MORA SALDO ANTERIOR','GESTIÓN DE LA MORA RECARGO ANTERIOR','RÓTULOS SALDO ANTERIOR','RÓTULOS RECARGO ANTERIOR','TOTAL SALDO ANTERIOR','TOTAL RECARGO ANTERIOR','DEUDA TOTAL'];
  debtFields.forEach(f => putByAliases_(rowObj, headers, [f], getValueByAliases_(carteraData, [f])));
}
function listGestiones(sessionToken, filters, page, pageSize) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    filters = filters || {};
    if (filters.RMC) filters.RMC = normalizeRmc_(filters.RMC);
    const result = filterRowsPagedLimited_(getCobranzaSheet_(), filters, page, pageSize, {
      reverse: true,
      maxScanRows: APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS
    });
    auditFromSession_(sdata, { modulo: 'HISTORICO_COBRANZA', accion: 'LISTAR_GESTIONES', detalle: JSON.stringify({ filters: filters || {}, warning: result.warning || '' }) });
    return successResponse_({
      headers: result.headers,
      items: result.items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
      warning: result.warning || ''
    }, result.warning || 'Histórico cargado.');
  } catch (e) { return errorResponse_('No se pudo cargar histórico', e.message); }
}
function searchHistoricoByRmc(sessionToken, rmc, page, pageSize) {
  return listGestiones(sessionToken, { RMC: normalizeRmc_(rmc) }, page || 1, pageSize || 100);
}
function getGestionDetail(sessionToken, gestionId) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const found = findGestionById_(gestionId);
    if (!found) return errorResponse_('Gestión no encontrada.');
    auditFromSession_(sdata, { modulo: 'HISTORICO_COBRANZA', accion: 'VER_DETALLE_GESTION', registroId: gestionId });
    return successResponse_(found.data, 'Detalle cargado.');
  } catch (e) { return errorResponse_('No se pudo cargar detalle', e.message); }
}
function findGestionById_(gestionId) {
  const sh = getCobranzaSheet_();
  const found = findFirstRowByColumnValue_(sh, ['ID GESTIÓN','ID GESTION'], gestionId, { matchEntireCell: true });
  return found || null;
}
function updateGestion(sessionToken, gestionId, payload) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    const found = findGestionById_(gestionId);
    if (!found) return errorResponse_('Gestión no encontrada.');
    const sh = getCobranzaSheet_();
    const headers = getHeadersFromSheet_(sh);
    payload = sanitizePayloadObject_(payload || {});
    const forbidden = ['ID GESTIÓN','ID GESTION','RMC','FECHA','HORA'];
    const forbiddenNorm = forbidden.map(normalizeHeaderKey_);
    const changes = [];
    Object.keys(payload).forEach(k => {
      if (forbiddenNorm.indexOf(normalizeHeaderKey_(k)) !== -1) return;
      const h = pickHeader_(headers, [k]);
      if (!h) return;
      const oldV = normalizeText_(found.data[h]);
      const newV = normalizeText_(payload[k]);
      if (oldV !== newV) {
        setCellByHeader_(sh, headers, found.rowIndex, h, newV);
        changes.push(h + ': ' + oldV + ' -> ' + newV);
      }
    });
    putGestionMetaUpdate_(sh, headers, found.rowIndex, sdata.user.usuario, changes.join(' | ') || 'SIN CAMBIOS');
    if (changes.length) invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'HISTORICO_COBRANZA', accion: 'MODIFICAR_GESTION', registroId: gestionId, detalle: changes.join(' | ') });
    return successResponse_({ cambios: changes }, 'Gestión actualizada.');
  } catch (e) { return errorResponse_('No se pudo actualizar gestión', e.message); }
}
function putGestionMetaUpdate_(sh, headers, rowIndex, usuario, cambios) {
  const now = new Date();
  const est = pickHeader_(headers, ['ESTATUS GESTIÓN','ESTATUS GESTION']); if (est) setCellByHeader_(sh, headers, rowIndex, est, 'MODIFICADO');
  const f = pickHeader_(headers, ['FECHA DE MODIFICACIÓN']); if (f) setCellByHeader_(sh, headers, rowIndex, f, formatDate_(now));
  const h = pickHeader_(headers, ['HORA DE MODIFICACIÓN']); if (h) setCellByHeader_(sh, headers, rowIndex, h, formatTime_(now));
  const c = pickHeader_(headers, ['CAMBIOS REALIZADOS']); if (c) setCellByHeader_(sh, headers, rowIndex, c, cambios);
  const u = pickHeader_(headers, ['USUARIO QUE MODIFICÓ']); if (u) setCellByHeader_(sh, headers, rowIndex, u, usuario);
}
function deleteGestionLogically(sessionToken, gestionId, motivo) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    motivo = sanitizeText_(motivo);
    if (!motivo) return errorResponse_('Debe indicar motivo de eliminación.');
    const found = findGestionById_(gestionId);
    if (!found) return errorResponse_('Gestión no encontrada.');
    const sh = getCobranzaSheet_();
    const headers = getHeadersFromSheet_(sh);
    const activo = pickHeader_(headers, ['ACTIVO_LÓGICO','ACTIVO_LOGICO']); if (activo) setCellByHeader_(sh, headers, found.rowIndex, activo, 'NO');
    const elim = pickHeader_(headers, ['ELIMINADO_POR']); if (elim) setCellByHeader_(sh, headers, found.rowIndex, elim, sdata.user.usuario);
    putGestionMetaUpdate_(sh, headers, found.rowIndex, sdata.user.usuario, 'ELIMINACIÓN LÓGICA: ' + motivo);
    saveToPapelera_(gestionId, found.data, sdata.user.usuario, motivo);
    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'HISTORICO_COBRANZA', accion: 'ELIMINAR_LOGICO', registroId: gestionId, detalle: motivo });
    return successResponse_({}, 'Gestión eliminada lógicamente.');
  } catch (e) { return errorResponse_('No se pudo eliminar gestión', e.message); }
}
function saveToPapelera_(registroId, data, usuario, motivo) {
  const sh = getPapeleraSheet_();
  ensureHeaders_(sh, CANONICAL_HEADERS.PAPELERA);
  const headers = getHeadersFromSheet_(sh);
  const rowObj = { 'ID': generateUuid_(), 'TABLA_ORIGEN': 'HISTORICO_COBRANZA', 'REGISTRO_ID': registroId, 'JSON_REGISTRO': JSON.stringify(data), 'USUARIO': usuario, 'FECHA': formatDate_(new Date()), 'HORA': formatTime_(new Date()), 'MOTIVO': motivo };
  sh.appendRow(rowFromObject_(headers, rowObj));
}

/** Carga masiva aislada de gestiones; no crea ni modifica expedientes. */
function bulkCreateGestiones(sessionToken, fileHeaders, records) {
  const result = { status: 'ERROR', received: Array.isArray(records) ? records.length : 0, valid: 0, gestionesCreated: 0, errors: [], batchId: '' };
  let lock = null;
  let startRow = 0;
  let rowCount = 0;
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    if (!Array.isArray(fileHeaders) || !Array.isArray(records) || !records.length) return errorResponse_('La carga masiva requiere encabezados y al menos un registro.');

    const sh = getCobranzaSheet_();
    const headers = getHeadersFromSheet_(sh);
    const headerKeys = headers.map(normalizeHeaderKey_);
    const fileKeys = fileHeaders.map(normalizeHeaderKey_);
    const duplicateHeaders = fileKeys.filter((key, index) => key && fileKeys.indexOf(key) !== index);
    const unexpected = fileKeys.filter(key => key && headerKeys.indexOf(key) === -1);
    ['RMC', 'TIPO DE COBRANZA', 'ESTADO', 'RESULTADO'].forEach(field => {
      if (fileKeys.indexOf(normalizeHeaderKey_(field)) === -1) result.errors.push({ row: 1, field: field, message: 'Encabezado obligatorio ausente.' });
    });
    duplicateHeaders.forEach(field => result.errors.push({ row: 1, field: field, message: 'Encabezado duplicado.' }));
    unexpected.forEach(field => result.errors.push({ row: 1, field: field, message: 'Encabezado no reconocido en Histórico de Cobranza.' }));
    if (result.errors.length) return successResponse_(result, 'No se realizaron cambios: revise los encabezados del archivo.');

    const catalogSheet = getCatalogoSheet_();
    const catalogHeaders = getHeadersFromSheet_(catalogSheet);
    const catalogValues = {};
    const catalogLastRow = catalogSheet.getLastRow();
    if (catalogLastRow >= APP_CONFIG.DATA_START_ROW) {
      const matrix = catalogSheet.getRange(APP_CONFIG.DATA_START_ROW, 1, catalogLastRow - APP_CONFIG.DATA_START_ROW + 1, catalogHeaders.length).getDisplayValues();
      catalogHeaders.forEach((header, column) => { catalogValues[normalizeHeaderKey_(header)] = new Set(matrix.map(row => normalizeText_(row[column])).filter(Boolean)); });
    }

    const expedienteSheet = getExpedientesSheet_();
    const expedienteHeaders = getHeadersFromSheet_(expedienteSheet);
    const expedienteRmcColumn = getColumnIndexByAliases_(expedienteHeaders, ['RMC']);
    if (!expedienteRmcColumn) return errorResponse_('Histórico de Expedientes no contiene el encabezado RMC.');
    const expedientesByRmc = new Map();
    const expedienteLastRow = expedienteSheet.getLastRow();
    if (expedienteLastRow >= APP_CONFIG.DATA_START_ROW) {
      const matrix = expedienteSheet.getRange(APP_CONFIG.DATA_START_ROW, 1, expedienteLastRow - APP_CONFIG.DATA_START_ROW + 1, expedienteHeaders.length).getDisplayValues();
      matrix.forEach((row, index) => { const data = mapRowToObject_(expedienteHeaders, row); const rmc = normalizeRmc_(row[expedienteRmcColumn - 1]); if (rmc) expedientesByRmc.set(rmc, { rowIndex: APP_CONFIG.DATA_START_ROW + index, data: data }); });
    }

    const rows = [];
    const now = new Date();
    records.forEach((source, index) => {
      const rowNumber = index + 2;
      const sourceObject = Array.isArray(source) ? fileHeaders.reduce((obj, header, column) => { obj[header] = source[column]; return obj; }, {}) : sanitizePayloadObject_(source || {});
      const rmc = normalizeRmc_(getValueByAliases_(sourceObject, ['RMC']));
      if (!rmc) result.errors.push({ row: rowNumber, field: 'RMC', message: 'Campo obligatorio: RMC.' });
      const expediente = expedientesByRmc.get(rmc);
      if (rmc && !expediente) result.errors.push({ row: rowNumber, field: 'RMC', message: 'Debe existir un expediente antes de registrar una gestión.' });
      ['TIPO DE COBRANZA', 'ESTADO', 'RESULTADO'].forEach(field => {
        const value = normalizeText_(getValueByAliases_(sourceObject, [field]));
        if (!value) result.errors.push({ row: rowNumber, field: field, message: 'Campo obligatorio.' });
        const values = catalogValues[normalizeHeaderKey_(field)];
        if (value && values && values.size && !values.has(value)) result.errors.push({ row: rowNumber, field: field, message: 'Valor no válido según Catálogo.' });
      });
      const rowObj = {};
      headers.forEach(header => { rowObj[header] = getValueByAliases_(sourceObject, [header]); });
      putByAliases_(rowObj, headers, ['ID GESTIÓN', 'ID GESTION'], '');
      putByAliases_(rowObj, headers, ['ESTATUS GESTIÓN', 'ESTATUS GESTION'], 'ACTIVO');
      putByAliases_(rowObj, headers, ['RMC'], rmc);
      putByAliases_(rowObj, headers, ['NOMBRE CONTRIBUYENTE'], getValueByAliases_(expediente && expediente.data, ['NOMBRE', 'NOMBRE CONTRIBUYENTE']) || getValueByAliases_(sourceObject, ['NOMBRE CONTRIBUYENTE']));
      putByAliases_(rowObj, headers, ['COLONIA'], getValueByAliases_(expediente && expediente.data, ['COLONIA']) || getValueByAliases_(sourceObject, ['COLONIA']));
      putByAliases_(rowObj, headers, ['CLAVE CATASTRAL VISITADA'], getValueByAliases_(expediente && expediente.data, ['CLAVE CATASTRAL', 'CATASTRAL']) || getValueByAliases_(sourceObject, ['CLAVE CATASTRAL VISITADA']));
      putByAliases_(rowObj, headers, ['FECHA'], formatDate_(now));
      putByAliases_(rowObj, headers, ['HORA'], formatTime_(now));
      putByAliases_(rowObj, headers, ['GESTOR'], sdata.user.usuario);
      putByAliases_(rowObj, headers, ['USUARIO QUE MODIFICÓ', 'USUARIO QUE MODIFICO'], sdata.user.usuario);
      putByAliases_(rowObj, headers, ['ESTATUS GESTIÓN', 'ESTATUS GESTION'], 'ACTIVO');
      putByAliases_(rowObj, headers, ['ACTIVO_LÓGICO', 'ACTIVO LOGICO'], 'SI');
      putByAliases_(rowObj, headers, ['CAMBIOS REALIZADOS'], 'ALTA MASIVA DE COBRANZA');
      putByAliases_(rowObj, headers, ['LINK CARPETA DRIVE'], '');
      rows.push(rowFromObject_(headers, rowObj));
    });

    if (result.errors.length) return successResponse_(result, 'No se realizaron cambios. Corrija los errores del archivo.');
    const gestionIdColumn = getColumnIndexByAliases_(headers, ['ID GESTIÓN', 'ID GESTION']);
    if (!gestionIdColumn) return errorResponse_('Histórico de Cobranza no contiene el encabezado ID GESTIÓN.');
    rows.forEach(row => { row[gestionIdColumn - 1] = generateGestionId_(); });
    result.valid = records.length;
    lock = LockService.getScriptLock();
    lock.waitLock(30000);
    startRow = Math.max(sh.getLastRow() + 1, APP_CONFIG.DATA_START_ROW);
    rowCount = rows.length;
    sh.getRange(startRow, 1, rowCount, headers.length).setValues(rows);
    result.status = 'COMPLETED';
    result.batchId = Utilities.getUuid();
    result.gestionesCreated = rowCount;
    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'CARGA_MASIVA', accion: 'CREAR_GESTIONES', registroId: result.batchId, detalle: 'Gestiones: ' + rowCount });
    return successResponse_(result, 'Carga masiva de gestiones completada correctamente.');
  } catch (e) {
    try { if (startRow && rowCount) { const sh = getCobranzaSheet_(); if (sh.getLastRow() === startRow + rowCount - 1) sh.deleteRows(startRow, rowCount); } } catch (rollbackError) { Logger.log('BULK_GESTIONES_ROLLBACK_ERROR: ' + rollbackError.message); }
    result.errors.push({ row: 0, field: 'PROCESO', message: e.message });
    return errorResponse_('La carga masiva de gestiones no pudo completarse. No se confirmaron cambios parciales.', result);
  } finally { if (lock) try { lock.releaseLock(); } catch (ignore) {} }
}