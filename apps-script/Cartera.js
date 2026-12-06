function searchRmcBasic(sessionToken, rmc) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    if (!rmc) return errorResponse_('Debe ingresar un RMC.');

    const sh = getCarteraSheet_();
    const found = findRowsByColumnValue_(sh, ['RMC'], rmc, {
      maxMatches: APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES,
      matchEntireCell: true
    });
    const rows = found.rows;

    auditFromSession_(sdata, {
      modulo: 'CARTERA',
      accion: 'CONSULTAR_RMC',
      registroId: rmc,
      detalle: 'Filas encontradas: ' + found.totalMatches + (found.truncated ? ' (truncado)' : '')
    });

    if (!rows.length) return errorResponse_('RMC no encontrado.');
    return successResponse_({
      cartera: rows.length === 1 ? rows[0].data : null,
      filasCartera: rows,
      requiereSeleccionFila: rows.length > 1,
      totalMatches: found.totalMatches,
      truncated: found.truncated
    }, found.truncated ? 'Cartera encontrada con límite de resultados.' : 'Cartera encontrada.');
  } catch (e) { return errorResponse_('No se pudo consultar cartera', e.message); }
}


function searchRmcRegistroFast(sessionToken, rmc) {
  try {
    getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    if (!rmc) return errorResponse_('Debe ingresar un RMC.');

    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) {
      return errorResponse_('El RMC no posee un expediente activo. Debe crear el expediente antes de registrar gestiones.');
    }

    return successResponse_({
      expediente: expediente.data,
      filasExpediente: [expediente],
      totalMatches: 1,
      truncated: false
    }, 'Expediente encontrado para registrar gestión.');
  } catch (e) {
    return errorResponse_('No se pudo consultar el expediente para registro', e.message);
  }
}

function getCarteraRowByIndex_(rowIndex, expectedRmc) {
  rowIndex = Number(rowIndex || 0);
  if (!rowIndex || rowIndex < APP_CONFIG.DATA_START_ROW) throw new Error('Fila de cartera inválida.');
  const sh = getCarteraSheet_();
  const headers = getHeadersFromSheet_(sh);
  if (rowIndex > sh.getLastRow()) throw new Error('Fila de cartera fuera de rango.');
  const item = getRowObjectAt_(sh, headers, rowIndex);
  const rmcHoja = normalizeRmc_(getValueByAliases_(item.data, ['RMC']));
  if (expectedRmc && rmcHoja && rmcHoja !== normalizeRmc_(expectedRmc)) {
    throw new Error('La fila seleccionada no corresponde al RMC indicado.');
  }
  return item;
}

function filterCartera(sessionToken, filters, page, pageSize) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const sh = getCarteraSheet_();
    filters = filters || {};
    if (filters.RMC) filters.RMC = normalizeRmc_(filters.RMC);
    const result = filterRowsPagedLimited_(sh, filters, page, pageSize, {
      reverse: false,
      maxScanRows: APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS
    });
    auditFromSession_(sdata, {
      modulo: 'CARTERA',
      accion: 'FILTRAR_CARTERA',
      detalle: JSON.stringify({ filters: filters || {}, scannedRows: result.scannedRows, warning: result.warning || '' })
    });
    return successResponse_({
      headers: result.headers,
      items: result.items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
      warning: result.warning || ''
    }, result.warning || 'Cartera filtrada.');
  } catch (e) { return errorResponse_('No se pudo filtrar cartera', e.message); }
}

function exportCarteraCsv(sessionToken, filters) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const sh = getCarteraSheet_();
    filters = filters || {};
    if (filters.RMC) filters.RMC = normalizeRmc_(filters.RMC);
    const result = filterRowsPagedLimited_(sh, filters, 1, APP_CONFIG.PERFORMANCE.MAX_EXPORT_ROWS, {
      reverse: false,
      maxScanRows: APP_CONFIG.PERFORMANCE.MAX_EXPORT_ROWS
    });
    const csv = buildCsv_(result.headers, result.items.map(x => x.data));
    auditFromSession_(sdata, {
      modulo: 'CARTERA',
      accion: 'EXPORTAR_CSV',
      detalle: 'Filas exportadas: ' + result.items.length + '. ' + (result.warning || '')
    });
    return successResponse_({ filename: 'cartera_filtrada.csv', csv, warning: result.warning || '' }, result.warning || 'CSV generado.');
  } catch (e) { return errorResponse_('No se pudo exportar CSV', e.message); }
}
