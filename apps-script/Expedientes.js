function getExpedienteByRmc_(rmc) {
  const sh = getExpedientesSheet_();
  ensureHeaders_(sh, CANONICAL_HEADERS.EXPEDIENTES);
  return findFirstRowByColumnValue_(sh, ['RMC'], normalizeRmc_(rmc), { matchEntireCell: true });
}

function consultarExpedientePorRmc(sessionToken, rmc) {
  try {
    getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');

    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) return errorResponse_('No existe un expediente para este RMC.');
    return successResponse_({ source: 'EXPEDIENTE', expediente: expediente.data }, 'Expediente encontrado.');
  } catch (e) { return errorResponse_('No se pudo consultar el expediente', e.message); }
}

function prepararCreacionExpediente(sessionToken, rmc) {
  try {
    getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');

    const expediente = getExpedienteByRmc_(rmc);
    if (expediente) return successResponse_({ source: 'EXPEDIENTE', expediente: expediente.data }, 'El expediente ya existe.');

    const cartera = findRowsByColumnValue_(getCarteraSheet_(), ['RMC'], rmc, {
      maxMatches: APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES,
      matchEntireCell: true
    });
    if (!cartera.rows.length) return successResponse_({ source: 'NONE', rmc: rmc, carteraRows: [] }, 'RMC no encontrado.');
    return successResponse_({
      source: 'CARTERA',
      rmc: rmc,
      carteraRows: cartera.rows,
      totalMatches: cartera.totalMatches,
      truncated: cartera.truncated
    }, 'RMC disponible para crear expediente.');
  } catch (e) { return errorResponse_('No se pudo preparar la creación del expediente', e.message); }
}

function getExpedienteOrCartera(sessionToken, rmc) {
  try {
    getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');

    const cartera = findRowsByColumnValue_(getCarteraSheet_(), ['RMC'], rmc, {
      maxMatches: APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES,
      matchEntireCell: true
    });
    if (!cartera.rows.length) return successResponse_({ source: 'NONE', rmc: rmc, carteraRows: [] }, 'RMC no encontrado.');

    const expediente = getExpedienteByRmc_(rmc);
    if (expediente) return successResponse_({ source: 'EXPEDIENTE', expediente: expediente.data }, 'Expediente encontrado.');

    return successResponse_({
      source: 'CARTERA',
      rmc: rmc,
      carteraRows: cartera.rows,
      totalMatches: cartera.totalMatches,
      truncated: cartera.truncated
    }, 'RMC disponible para crear expediente.');
  } catch (e) { return errorResponse_('No se pudo consultar el expediente', e.message); }
}

function createExpediente(sessionToken, payload) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    payload = sanitizePayloadObject_(payload || {});
    const rmc = normalizeRmc_(payload.RMC);
    assertNotEmpty_(rmc, 'RMC');

    if (getExpedienteByRmc_(rmc)) return errorResponse_('Ya existe un expediente para este RMC.');

    let carteraItem = null;
    if (payload.CARTERA_SHEET_ROW) {
      carteraItem = getCarteraRowByIndex_(payload.CARTERA_SHEET_ROW, rmc);
    } else {
      const found = findRowsByColumnValue_(getCarteraSheet_(), ['RMC'], rmc, { maxMatches: 2, matchEntireCell: true });
      if (!found.rows.length) return errorResponse_('RMC no encontrado en Cartera de Morosidad.');
      if (found.rows.length > 1) return errorResponse_('Este RMC tiene varias propiedades. Seleccione una fila de cartera antes de crear el expediente.');
      carteraItem = found.rows[0];
    }

    const sh = getExpedientesSheet_();
    ensureHeaders_(sh, CANONICAL_HEADERS.EXPEDIENTES);
    const headers = getHeadersFromSheet_(sh);
    const cartera = carteraItem.data || {};
    const rowObj = {};
    headers.forEach(h => {
      rowObj[h] = '';
      const inherited = getValueByAliases_(cartera, [h, h === 'NOMBRE' ? 'NOMBRE CONTRIBUYENTE' : '', h === 'CATASTRAL' ? 'CLAVE CATASTRAL' : '']);
      if (normalizeText_(inherited) !== '') rowObj[h] = inherited;
      if (Object.prototype.hasOwnProperty.call(payload, h) && normalizeText_(payload[h]) !== '') rowObj[h] = payload[h];
    });
    putByAliases_(rowObj, headers, ['RMC'], rmc);
    putByAliases_(rowObj, headers, ['ESTADO ADMINISTRATIVO'], payload['ESTADO ADMINISTRATIVO'] || '');
    putByAliases_(rowObj, headers, ['CREADOR EXPEDIENTE'], sdata.user.usuario);
    normalizeSaldoValuesV315_(rowObj, headers);
    sh.appendRow(rowFromObject_(headers, rowObj));
    const initialGestion = createGestion(sessionToken, { RMC: rmc, __CREACION_INICIAL_EXPEDIENTE: 'SI' });
    if (!initialGestion || !initialGestion.ok) throw new Error((initialGestion && (initialGestion.detail || initialGestion.message)) || 'No se pudo crear la gestión inicial del expediente.');

    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'EXPEDIENTES', accion: 'CREAR_EXPEDIENTE', registroId: rmc, detalle: 'Expediente creado desde Cartera de Morosidad.' });
    return successResponse_({ expediente: rowObj }, 'Expediente creado correctamente.');
  } catch (e) { return errorResponse_('No se pudo crear el expediente', e.message); }
}

function getSaldoHeadersV315_() {
  return ['BIENES INMUEBLES SALDO ANTERIOR','BIENES INMUEBLES RECARGO ANTERIOR','SERVICIOS PÚBLICOS SALDO ANTERIOR','SERVICIOS PÚBLICOS RECARGO ANTERIOR','CONTRIBUCIÓN POR MEJORAS SALDO ANTERIOR','CONTRIBUCIÓN POR MEJORAS RECARGO ANTERIOR','INDUSTRIA Y COMERCIO SALDO ANTERIOR','INDUSTRIA Y COMERCIO RECARGO ANTERIOR','REPARO INDUSTRIA Y COMERCIO SALDO ANTERIOR','REPARO INDUSTRIA Y COMERCIO RECARGO ANTERIOR','IMPUESTO PERSONAL SALDO ANTERIOR','IMPUESTO PERSONAL RECARGO ANTERIOR','REPARO IMPUESTO PERSONAL SALDO ANTERIOR','REPARO IMPUESTO PERSONAL RECARGO ANTERIOR','GESTIÓN DE LA MORA SALDO ANTERIOR','GESTIÓN DE LA MORA RECARGO ANTERIOR','RÓTULOS SALDO ANTERIOR','RÓTULOS RECARGO ANTERIOR','TOTAL SALDO ANTERIOR','TOTAL RECARGO ANTERIOR','DEUDA TOTAL'];
}

function parseSaldoHnlV315_(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  const numeric = Number(raw.replace(/[^0-9,.-]/g, '').replace(/,/g, ''));
  return Number.isFinite(numeric) ? numeric : value;
}

function normalizeSaldoValuesV315_(rowObj, headers) {
  getSaldoHeadersV315_().forEach(field => {
    const header = pickHeader_(headers, [field]);
    if (header && normalizeText_(rowObj[header]) !== '') rowObj[header] = parseSaldoHnlV315_(rowObj[header]);
  });
}

function formatSaldoCellsV315_(sheet, headers, startRow, rowCount) {
  getSaldoHeadersV315_().forEach(field => {
    try {
      const header = pickHeader_(headers, [field]);
      if (!header) return;
      const range = sheet.getRange(startRow, headers.indexOf(header) + 1, rowCount, 1);
      const values = range.getValues();
      if (range.getNumberFormat() === '@' || !values.every(row => typeof row[0] === 'number' && Number.isFinite(row[0]))) return;
      range.setNumberFormat('"L" #,##0.00');
    } catch (e) {
      Logger.log('SALDO_FORMAT_SKIPPED: ' + e.message);
    }
  });
}
function updateExpediente(sessionToken, rmc, payload) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    rmc = normalizeRmc_(rmc);
    payload = sanitizePayloadObject_(payload || {});
    if (Object.prototype.hasOwnProperty.call(payload, 'ESTADO ADMINISTRATIVO')) {
      requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    }
    const found = getExpedienteByRmc_(rmc);
    if (!found) return errorResponse_('Expediente no encontrado.');

    const sh = getExpedientesSheet_();
    const headers = getHeadersFromSheet_(sh);
    const editable = ['ESTADO ADMINISTRATIVO'];
    const changes = [];
    editable.forEach(field => {
      if (!Object.prototype.hasOwnProperty.call(payload, field)) return;
      const header = pickHeader_(headers, [field]);
      if (!header) return;
      const before = normalizeText_(found.data[header]);
      const after = normalizeText_(payload[field]);
      if (before !== after) {
        setCellByHeader_(sh, headers, found.rowIndex, header, after);
        changes.push(header + ': ' + before + ' -> ' + after);
      }
    });
    if (changes.length) {
      const now = new Date();
      const dateHeader = pickHeader_(headers, ['FECHA MODIFICACIÓN', 'FECHA MODIFICACION']);
      const timeHeader = pickHeader_(headers, ['HORA MODIFICACIÓN', 'HORA MODIFICACION']);
      const userHeader = pickHeader_(headers, ['MODIFICADO POR']);
      if (dateHeader) setCellByHeader_(sh, headers, found.rowIndex, dateHeader, formatDate_(now));
      if (timeHeader) setCellByHeader_(sh, headers, found.rowIndex, timeHeader, formatTime_(now));
      if (userHeader) setCellByHeader_(sh, headers, found.rowIndex, userHeader, sdata.user.usuario);
    }
    auditFromSession_(sdata, { modulo: 'EXPEDIENTES', accion: 'ACTUALIZAR_EXPEDIENTE', registroId: rmc, detalle: changes.join(' | ') || 'SIN CAMBIOS' });
    const updated = getExpedienteByRmc_(rmc);
    return successResponse_({ expediente: updated ? updated.data : found.data, cambios: changes }, changes.length ? 'Expediente actualizado.' : 'Sin cambios en el expediente.');
  } catch (e) { return errorResponse_('No se pudo actualizar el expediente', e.message); }
}

/**
 * Endpoint exclusivo de carga masiva. Valida el archivo completo antes de
 * escribir Expedientes y Gestiones en operaciones batch.
 */
function bulkCreateExpedientesAndGestiones(sessionToken, fileHeaders, records, gestionPayload) {
  const result = { status: 'ERROR', received: Array.isArray(records) ? records.length : 0, valid: 0, expedientesCreated: 0, gestionesCreated: 0, errors: [], batchId: '' };
  let lock = null;
  let expStartRow = 0;
  let expCount = 0;
  let cobStartRow = 0;
  let cobCount = 0;
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    if (!Array.isArray(fileHeaders) || !Array.isArray(records) || !records.length) return errorResponse_('La carga masiva requiere encabezados y al menos un registro.');
    if (fileHeaders.length !== 43) return errorResponse_('El archivo debe contener exactamente 43 columnas.');

    const expSheet = getExpedientesSheet_();
    const cobSheet = getCobranzaSheet_();
    const expHeaders = getHeadersFromSheet_(expSheet);
    const cobHeaders = getHeadersFromSheet_(cobSheet);
    const fileKeys = fileHeaders.map(normalizeHeaderKey_);
    const expKeys = expHeaders.map(normalizeHeaderKey_);
    const duplicateHeaders = fileKeys.filter((key, index) => key && fileKeys.indexOf(key) !== index);
    const unexpected = fileKeys.filter(key => key && expKeys.indexOf(key) === -1);
    const missing = expKeys.filter(key => key && fileKeys.indexOf(key) === -1);
    if (duplicateHeaders.length || unexpected.length || missing.length) {
      duplicateHeaders.forEach(key => result.errors.push({ row: 1, field: key, message: 'Encabezado duplicado.' }));
      unexpected.forEach(key => result.errors.push({ row: 1, field: key, message: 'Encabezado no reconocido en Histórico de Expedientes.' }));
      missing.forEach(key => result.errors.push({ row: 1, field: key, message: 'Encabezado requerido ausente.' }));
      return successResponse_(result, 'No se realizaron cambios: la estructura del archivo no coincide con la hoja destino.');
    }

    gestionPayload = sanitizePayloadObject_(gestionPayload || {});
    ['TIPO DE COBRANZA', 'ESTADO', 'RESULTADO'].forEach(field => {
      if (!normalizeText_(gestionPayload[field])) result.errors.push({ row: 0, field: field, message: 'Campo obligatorio de gestión.' });
    });

    // Lectura única de catálogos, sin crear registros ni modificar el catálogo.
    const catalogSheet = getCatalogoSheet_();
    const catalogHeaders = getHeadersFromSheet_(catalogSheet);
    const catalogValues = {};
    const catalogLastRow = catalogSheet.getLastRow();
    if (catalogLastRow >= APP_CONFIG.DATA_START_ROW) {
      const matrix = catalogSheet.getRange(APP_CONFIG.DATA_START_ROW, 1, catalogLastRow - APP_CONFIG.DATA_START_ROW + 1, catalogHeaders.length).getDisplayValues();
      catalogHeaders.forEach((header, column) => { catalogValues[normalizeHeaderKey_(header)] = new Set(matrix.map(row => normalizeText_(row[column])).filter(Boolean)); });
    }
    ['TIPO DE COBRANZA', 'ESTADO', 'RESULTADO', 'ETAPA CRM', 'CANAL DE COMUNICACIÓN'].forEach(field => {
      const value = normalizeText_(gestionPayload[field]);
      const values = catalogValues[normalizeHeaderKey_(field)];
      if (value && values && values.size && !values.has(value)) result.errors.push({ row: 0, field: field, message: 'Valor no válido según Catálogo.' });
    });

    const rmcColumn = getColumnIndexByAliases_(expHeaders, ['RMC']);
    if (!rmcColumn) return errorResponse_('Histórico de Expedientes no contiene el encabezado RMC.');
    const existingRmcs = new Set();
    const expLastRow = expSheet.getLastRow();
    if (expLastRow >= APP_CONFIG.DATA_START_ROW) expSheet.getRange(APP_CONFIG.DATA_START_ROW, rmcColumn, expLastRow - APP_CONFIG.DATA_START_ROW + 1, 1).getDisplayValues().forEach(row => existingRmcs.add(normalizeRmc_(row[0])));

    // Carga masiva autónoma: solo valida RMC contra Histórico de Expedientes y el archivo.

    const inputRmcs = new Set();
    const expedienteRows = [];
    const gestionRows = [];
    const now = new Date();
    records.forEach((source, index) => {
      const rowNumber = index + 2;
      const sourceObject = Array.isArray(source) ? fileHeaders.reduce((obj, header, column) => { obj[header] = source[column]; return obj; }, {}) : (source || {});
      const rmc = normalizeRmc_(getValueByAliases_(sourceObject, ['RMC']));
      let rmcPassesIndividualValidation = true;
      try {
        // Misma regla obligatoria que createExpediente().
        assertNotEmpty_(rmc, 'RMC');
      } catch (validationError) {
        result.errors.push({ row: rowNumber, field: 'RMC', message: validationError.message });
        rmcPassesIndividualValidation = false;
      }
      if (rmcPassesIndividualValidation && inputRmcs.has(rmc)) result.errors.push({ row: rowNumber, field: 'RMC', message: 'RMC duplicado dentro del archivo.' });
      else if (rmcPassesIndividualValidation && existingRmcs.has(rmc)) result.errors.push({ row: rowNumber, field: 'RMC', message: 'El expediente ya existe.' });
      inputRmcs.add(rmc);

      const expediente = {};
      expHeaders.forEach(header => { expediente[header] = getValueByAliases_(sourceObject, [header]); });
      putByAliases_(expediente, expHeaders, ['RMC'], rmc);
      putByAliases_(expediente, expHeaders, ['CREADOR EXPEDIENTE', 'CREADO POR'], sdata.user.usuario);
      putByAliases_(expediente, expHeaders, ['FECHA CREACIÓN', 'FECHA CREACION'], formatDate_(now));
      putByAliases_(expediente, expHeaders, ['HORA CREACIÓN', 'HORA CREACION'], formatTime_(now));
      normalizeSaldoValuesV315_(expediente, expHeaders);
      expedienteRows.push(rowFromObject_(expHeaders, expediente));

      const gestion = {};
      cobHeaders.forEach(header => { gestion[header] = ''; });
      putByAliases_(gestion, cobHeaders, ['ID GESTIÓN', 'ID GESTION'], generateUuid_());
      putByAliases_(gestion, cobHeaders, ['ESTATUS GESTIÓN', 'ESTATUS GESTION'], 'ACTIVO');
      putByAliases_(gestion, cobHeaders, ['RMC'], rmc);
      putByAliases_(gestion, cobHeaders, ['NOMBRE CONTRIBUYENTE'], getValueByAliases_(expediente, ['NOMBRE CONTRIBUYENTE', 'NOMBRE']));
      putByAliases_(gestion, cobHeaders, ['COLONIA'], getValueByAliases_(expediente, ['COLONIA']));
      putByAliases_(gestion, cobHeaders, ['CLAVE CATASTRAL VISITADA'], getValueByAliases_(expediente, ['CLAVE CATASTRAL', 'CATASTRAL']));
      putByAliases_(gestion, cobHeaders, ['FECHA'], formatDate_(now));
      putByAliases_(gestion, cobHeaders, ['HORA'], formatTime_(now));
      putByAliases_(gestion, cobHeaders, ['GESTOR', 'USUARIO QUE MODIFICÓ'], sdata.user.usuario);
      copyDebtFromExpedienteToGestion_(cobHeaders, gestion, expediente);
      Object.keys(gestionPayload).forEach(key => putByAliases_(gestion, cobHeaders, [key], gestionPayload[key]));
      putByAliases_(gestion, cobHeaders, ['ACTIVO_LÓGICO', 'ACTIVO LOGICO'], 'SI');
      putByAliases_(gestion, cobHeaders, ['CAMBIOS REALIZADOS'], 'ALTA MASIVA DESDE EXPEDIENTES');
      gestionRows.push(rowFromObject_(cobHeaders, gestion));
    });

    if (result.errors.length) return successResponse_(result, 'No se realizaron cambios. Corrija los errores del archivo.');
    result.valid = records.length;
    lock = LockService.getScriptLock();
    lock.waitLock(30000);
    expStartRow = Math.max(expSheet.getLastRow() + 1, APP_CONFIG.DATA_START_ROW);
    cobStartRow = Math.max(cobSheet.getLastRow() + 1, APP_CONFIG.DATA_START_ROW);
    expCount = expedienteRows.length;
    cobCount = gestionRows.length;
    expSheet.getRange(expStartRow, 1, expCount, expHeaders.length).setValues(expedienteRows);
    cobSheet.getRange(cobStartRow, 1, cobCount, cobHeaders.length).setValues(gestionRows);
    result.status = 'COMPLETED';
    result.batchId = Utilities.getUuid();
    result.expedientesCreated = expCount;
    result.gestionesCreated = cobCount;
    invalidateDashboardCache_();
    auditFromSession_(sdata, { modulo: 'CARGA_MASIVA', accion: 'CREAR_EXPEDIENTES_Y_GESTIONES', registroId: result.batchId, detalle: 'Expedientes: ' + expCount + ' | Gestiones: ' + cobCount });
    return successResponse_(result, 'Carga masiva completada correctamente.');
  } catch (e) {
    // Bajo bloqueo, el rollback solo elimina los rangos que esta ejecución agregó al final.
    try {
      if (expStartRow && expCount) {
        const sheet = getExpedientesSheet_();
        if (sheet.getLastRow() === expStartRow + expCount - 1) sheet.deleteRows(expStartRow, expCount);
      }
      if (cobStartRow && cobCount) {
        const sheet = getCobranzaSheet_();
        if (sheet.getLastRow() === cobStartRow + cobCount - 1) sheet.deleteRows(cobStartRow, cobCount);
      }
    } catch (rollbackError) { Logger.log('BULK_ROLLBACK_ERROR: ' + rollbackError.message); }
    result.errors.push({ row: 0, field: 'PROCESO', message: e.message });
    return errorResponse_('La carga masiva no pudo completarse. No se confirmaron cambios parciales.', result);
  } finally {
    if (lock) try { lock.releaseLock(); } catch (ignore) {}
  }
}