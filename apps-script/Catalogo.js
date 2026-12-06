function getCatalogData(sessionToken) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const cacheKey = 'CATALOGO_DATA_V1';
    const cached = cacheGetJson_(cacheKey);
    if (cached) return successResponse_(cached, 'Catálogos cargados desde caché.');

    const sh = getCatalogoSheet_();
    const headers = getHeadersFromSheet_(sh);
    const lastRow = sh.getLastRow();
    if (lastRow < APP_CONFIG.DATA_START_ROW) return successResponse_({}, 'Catálogo vacío.');
    const values = sh.getRange(APP_CONFIG.DATA_START_ROW, 1, lastRow - APP_CONFIG.DATA_START_ROW + 1, headers.length).getDisplayValues();
    const valuesByHeader = headers.map(() => new Set());
    for (let row = 0; row < values.length; row++) {
      for (let col = 0; col < headers.length; col++) {
        if (!headers[col]) continue;
        const value = normalizeText_(values[row][col]);
        if (value) valuesByHeader[col].add(value);
      }
    }
    const result = {};
    headers.forEach((h, col) => {
      if (h) result[h] = Array.from(valuesByHeader[col]);
    });
    cachePutJson_(cacheKey, result, APP_CONFIG.CACHE.CATALOG_SECONDS);
    auditFromSession_(sdata, { modulo: 'CATALOGO', accion: 'CONSULTAR_CATALOGO' });
    return successResponse_(result, 'Catálogos cargados.');
  } catch (e) { return errorResponse_('No se pudieron cargar catálogos', e.message); }
}

function clearCatalogCache() {
  cacheRemove_('CATALOGO_DATA_V1');
  return 'Cache de catálogo limpiada.';
}
