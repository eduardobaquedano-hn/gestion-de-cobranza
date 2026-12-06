function searchPagosByRmc(sessionToken, rmc, page, pageSize) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    if (!rmc) return errorResponse_('Debe ingresar un RMC.');
    const sh = getPagosSheet_();
    const found = findRowsByColumnValue_(sh, ['RMC'], rmc, {
      maxMatches: Math.max(normalizePage_(page) * normalizePageSize_(pageSize), APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES),
      matchEntireCell: true
    });
    page = normalizePage_(page);
    pageSize = normalizePageSize_(pageSize);
    const start = (page - 1) * pageSize;
    auditFromSession_(sdata, { modulo: 'PAGOS', accion: 'CONSULTAR_PAGOS_RMC', registroId: rmc, detalle: 'Filas: ' + found.totalMatches });
    return successResponse_({
      headers: found.headers,
      items: found.rows.slice(start, start + pageSize),
      total: found.totalMatches,
      page,
      pageSize,
      hasMore: found.truncated || (start + pageSize) < found.totalMatches,
      warning: found.truncated ? 'Resultados truncados por límite operativo del MVP.' : ''
    }, found.truncated ? 'Pagos cargados con límite.' : 'Pagos cargados.');
  } catch (e) { return errorResponse_('No se pudieron cargar pagos', e.message); }
}

function filterPagos(sessionToken, filters, page, pageSize) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    filters = filters || {};
    if (filters.RMC) filters.RMC = normalizeRmc_(filters.RMC);
    const result = filterRowsPagedLimited_(getPagosSheet_(), filters, page, pageSize, {
      reverse: true,
      maxScanRows: APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS
    });
    auditFromSession_(sdata, { modulo: 'PAGOS', accion: 'FILTRAR_PAGOS', detalle: JSON.stringify({ filters: filters || {}, warning: result.warning || '' }) });
    return successResponse_({
      headers: result.headers,
      items: result.items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
      warning: result.warning || ''
    }, result.warning || 'Pagos filtrados.');
  } catch (e) { return errorResponse_('No se pudieron filtrar pagos', e.message); }
}
