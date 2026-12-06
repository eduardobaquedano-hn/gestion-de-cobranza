function now_() { return new Date(); }
function formatDate_(d, p) { return Utilities.formatDate(d || new Date(), APP_CONFIG.TIMEZONE, p || 'dd/MM/yyyy'); }
function formatTime_(d, p) { return Utilities.formatDate(d || new Date(), APP_CONFIG.TIMEZONE, p || 'HH:mm:ss'); }
function formatDateTime_(d) { return formatDate_(d, 'dd/MM/yyyy') + ' ' + formatTime_(d); }
function normalizeText_(v) { return String(v == null ? '' : v).trim(); }
function sanitizeText_(v) { return normalizeText_(v).replace(/[<>]/g, '').replace(/\s+/g, ' '); }
function sanitizeLongText_(v) { return normalizeText_(v).replace(/[<>]/g, '').substring(0, 5000); }
function normalizeUpper_(v) { return normalizeText_(v).toUpperCase(); }
function normalizeRmc_(v) {
  return String(v == null ? '' : v)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toUpperCase();
}
function normalizeHeaderKey_(v) {
  return String(v || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\/_\.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().toUpperCase();
}
function successResponse_(data, message) { return { ok: true, message: message || 'OK', data: data == null ? {} : data }; }
function errorResponse_(message, detail, code) { return { ok: false, message: message || 'Ocurrió un error', detail: detail || '', code: code || 'ERROR' }; }

function getScriptCache_() { return CacheService.getScriptCache(); }
function cacheGetJson_(key) {
  try {
    const raw = getScriptCache_().get(String(key));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    Logger.log('CACHE_GET_ERROR: ' + e.message);
    return null;
  }
}
function cachePutJson_(key, value, seconds) {
  try {
    getScriptCache_().put(String(key), JSON.stringify(value), Number(seconds || 300));
  } catch (e) {
    Logger.log('CACHE_PUT_ERROR: ' + e.message);
  }
}
function cacheRemove_(key) {
  try { getScriptCache_().remove(String(key)); } catch (e) { Logger.log('CACHE_REMOVE_ERROR: ' + e.message); }
}
// Solo vive durante la ejecución actual: evita releer encabezados sin
// persistir una estructura que podría cambiar en Google Sheets.
var SHEET_HEADERS_CACHE_ = {};
var SHEET_HEADERS_ENSURED_ = {};
function getSheetHeadersCacheKey_(sheet) {
  return String(sheet.getParent().getId()) + ':' + String(sheet.getSheetId());
}
function clearHeadersCache_(sheet) {
  if (!sheet) return;
  const cacheKey = getSheetHeadersCacheKey_(sheet);
  delete SHEET_HEADERS_CACHE_[cacheKey];
  delete SHEET_HEADERS_ENSURED_[cacheKey];
}
function areHeadersEnsured_(sheet) {
  return Boolean(SHEET_HEADERS_ENSURED_[getSheetHeadersCacheKey_(sheet)]);
}
function markHeadersEnsured_(sheet) {
  SHEET_HEADERS_ENSURED_[getSheetHeadersCacheKey_(sheet)] = true;
}
function getHeadersFromSheet_(sheet) {
  const cacheKey = getSheetHeadersCacheKey_(sheet);
  if (SHEET_HEADERS_CACHE_[cacheKey]) return SHEET_HEADERS_CACHE_[cacheKey].slice();
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  const headers = sheet.getRange(APP_CONFIG.HEADER_ROW, 1, 1, lastCol).getDisplayValues()[0].map(h => String(h || '').trim());
  SHEET_HEADERS_CACHE_[cacheKey] = headers;
  return headers.slice();
}
function mapRowToObject_(headers, row) {
  const obj = {};
  headers.forEach((h, i) => { if (h) obj[h] = row[i]; });
  return obj;
}
function rowFromObject_(headers, obj) { return headers.map(h => obj[h] == null ? '' : obj[h]); }
function pickHeader_(headers, aliases) {
  const map = {};
  headers.forEach(h => map[normalizeHeaderKey_(h)] = h);
  for (const a of aliases) {
    const found = map[normalizeHeaderKey_(a)];
    if (found) return found;
  }
  return '';
}
function getValueByAliases_(obj, aliases) {
  const keys = Object.keys(obj || {});
  const k = pickHeader_(keys, aliases);
  return k ? obj[k] : '';
}
function putByAliases_(rowObj, headers, aliases, value) {
  const h = pickHeader_(headers, aliases);
  if (h) rowObj[h] = value;
}
function setCellByHeader_(sheet, headers, rowIndex, headerName, value) {
  const h = pickHeader_(headers, [headerName]);
  if (!h) throw new Error('No existe la columna: ' + headerName);
  sheet.getRange(rowIndex, headers.indexOf(h) + 1).setValue(value);
}
function safeNumber_(v) {
  const t = String(v || '').replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
}
function sanitizeNumberLike_(v) { return String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, ''); }
function generateUuid_() { return Utilities.getUuid(); }
function generateGestionId_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const datePart = Utilities.formatDate(new Date(), APP_CONFIG.TIMEZONE, 'yyyyMMdd');
    const key = 'GESTION_CORR_' + datePart;
    const next = Number(props.getProperty(key) || '0') + 1;
    props.setProperty(key, String(next));
    return datePart + '-' + String(next).padStart(6, '0');
  } finally {
    lock.releaseLock();
  }
}
function isValidEmail_(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim()); }
function toDateInput_(value) {
  const s = normalizeText_(value);
  if (!s) return '';
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return m[3] + '-' + m[2] + '-' + m[1];
  const d = new Date(s);
  if (!isNaN(d.getTime())) return Utilities.formatDate(d, APP_CONFIG.TIMEZONE, 'yyyy-MM-dd');
  return '';
}
function fromDateInput_(value) {
  const s = normalizeText_(value);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? (m[3] + '/' + m[2] + '/' + m[1]) : s;
}

/**
 * DEVOPS: usar getAllRows_ solo para hojas pequeñas/controladas (Usuarios, Catálogo, Notificaciones)
 * o para mantenimientos puntuales. NO usar en Cartera, Pagos, Histórico Cobranza ni Auditoría.
 */
function getAllRows_(sheet) {
  const headers = getHeadersFromSheet_(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow < APP_CONFIG.DATA_START_ROW) return { headers, rows: [] };
  const numRows = lastRow - APP_CONFIG.DATA_START_ROW + 1;
  const values = sheet.getRange(APP_CONFIG.DATA_START_ROW, 1, numRows, headers.length).getDisplayValues();
  return { headers, rows: values.map((r, i) => ({ rowIndex: APP_CONFIG.DATA_START_ROW + i, sheetRow: APP_CONFIG.DATA_START_ROW + i, data: mapRowToObject_(headers, r) })) };
}

function getDataRowCount_(sheet) {
  return Math.max(0, sheet.getLastRow() - APP_CONFIG.DATA_START_ROW + 1);
}
function normalizePage_(page) { return Math.max(1, Number(page || 1)); }
function normalizePageSize_(pageSize) {
  const max = (APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_ITEMS_PER_PAGE) || 50;
  const def = (APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.ITEMS_PER_PAGE) || APP_CONFIG.UI.ITEMS_PER_PAGE || 25;
  return Math.min(max, Math.max(1, Number(pageSize || def)));
}
function getColumnIndexByAliases_(headers, aliases) {
  const h = pickHeader_(headers, aliases);
  return h ? headers.indexOf(h) + 1 : 0;
}
function getRowObjectAt_(sheet, headers, rowIndex) {
  const row = sheet.getRange(rowIndex, 1, 1, headers.length).getDisplayValues()[0];
  return { rowIndex: rowIndex, sheetRow: rowIndex, data: mapRowToObject_(headers, row) };
}
function getPagedRows_(sheet, page, pageSize, options) {
  options = options || {};
  const headers = getHeadersFromSheet_(sheet);
  const total = getDataRowCount_(sheet);
  page = normalizePage_(page);
  pageSize = normalizePageSize_(pageSize);
  if (total <= 0) return { headers, items: [], total: 0, page, pageSize, hasMore: false, scannedRows: 0 };

  const remaining = total - (page - 1) * pageSize;
  if (remaining <= 0) return { headers, items: [], total, page, pageSize, hasMore: false, scannedRows: 0 };
  let startOffset;
  if (options.reverse === true) {
    startOffset = Math.max(0, total - (page * pageSize));
  } else {
    startOffset = (page - 1) * pageSize;
  }
  if (startOffset >= total) return { headers, items: [], total, page, pageSize, hasMore: false, scannedRows: 0 };
  const readRows = Math.min(pageSize, remaining);
  const startRow = APP_CONFIG.DATA_START_ROW + startOffset;
  let values = sheet.getRange(startRow, 1, readRows, headers.length).getDisplayValues();
  let baseIndex = startRow;
  let items = values.map((r, i) => ({ rowIndex: baseIndex + i, sheetRow: baseIndex + i, data: mapRowToObject_(headers, r) }));
  if (options.reverse === true) items = items.reverse();
  return { headers, items, total, page, pageSize, hasMore: (page * pageSize) < total, scannedRows: readRows };
}
function findRowsByColumnValue_(sheet, aliases, value, options) {
  options = options || {};
  const headers = getHeadersFromSheet_(sheet);
  const col = getColumnIndexByAliases_(headers, aliases);
  if (!col) throw new Error('No existe columna para búsqueda: ' + aliases.join(' / '));
  const total = getDataRowCount_(sheet);
  if (total <= 0) return { headers, rows: [], totalMatches: 0, truncated: false };
  const maxMatches = Number(options.maxMatches || (APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_TEXTFINDER_MATCHES) || 250);
  const searchText = aliases.some(a => normalizeHeaderKey_(a) === 'RMC') ? normalizeRmc_(value) : String(value || '').trim();
  const searchRange = sheet.getRange(APP_CONFIG.DATA_START_ROW, col, total, 1);
  const finder = searchRange
    .createTextFinder(searchText)
    .matchEntireCell(options.matchEntireCell !== false)
    .matchCase(Boolean(options.matchCase));
  let rowIndexes = (finder.findAll() || []).map(cell => cell.getRow());

  // TextFinder puede no resolver valores numéricos o con formato de celda.
  // Solo si no encontró coincidencias RMC, se compara el valor mostrado ya normalizado.
  if (!rowIndexes.length && aliases.some(a => normalizeHeaderKey_(a) === 'RMC')) {
    const displayed = searchRange.getDisplayValues();
    rowIndexes = displayed.reduce((matches, row, offset) => {
      if (normalizeRmc_(row[0]) === searchText) matches.push(APP_CONFIG.DATA_START_ROW + offset);
      return matches;
    }, []);
  }

  const sliced = rowIndexes.slice(0, maxMatches);
  const rows = sliced.map(rowIndex => getRowObjectAt_(sheet, headers, rowIndex));
  return { headers, rows, totalMatches: rowIndexes.length, truncated: rowIndexes.length > maxMatches };
}
function findFirstRowByColumnValue_(sheet, aliases, value, options) {
  options = options || {};
  options.maxMatches = 1;
  const result = findRowsByColumnValue_(sheet, aliases, value, options);
  return result.rows.length ? result.rows[0] : null;
}
function buildFilterMatchers_(headers, filters) {
  filters = filters || {};
  return Object.keys(filters)
    .filter(k => normalizeText_(filters[k]) !== '')
    .map(key => ({ key, header: pickHeader_(headers || [], [key]), wanted: normalizeUpper_(filters[key]) }));
}
function rowMatchesFilters_(data, filters, matchers) {
  if (!matchers) {
    filters = filters || {};
    const entries = Object.keys(filters).filter(k => normalizeText_(filters[k]) !== '');
    if (!entries.length) return true;
    return entries.every(key => {
      const wanted = normalizeUpper_(filters[key]);
      const rowVal = normalizeUpper_(getValueByAliases_(data, [key]));
      return rowVal.indexOf(wanted) !== -1;
    });
  }
  const entries = matchers;
  if (!entries.length) return true;
  return entries.every(entry => {
    const rowVal = normalizeUpper_(entry.header ? data[entry.header] : '');
    return rowVal.indexOf(entry.wanted) !== -1;
  });
}
function filterRowsGeneric_(rows, filters, headers) {
  filters = filters || {};
  const source = rows || [];
  // Las búsquedas exactas de TextFinder se validan con sus propios objetos de
  // fila. Así se conserva la resolución histórica de aliases aun si la hoja
  // presenta encabezados con variantes no visibles.
  if (!headers) return source.filter(item => rowMatchesFilters_(item.data, filters));
  const matchers = buildFilterMatchers_(headers || (source[0] ? Object.keys(source[0].data || {}) : []), filters);
  return source.filter(item => rowMatchesFilters_(item.data, filters, matchers));
}
function filterRowsPagedLimited_(sheet, filters, page, pageSize, options) {
  options = options || {};
  filters = filters || {};
  const headers = getHeadersFromSheet_(sheet);
  const totalRows = getDataRowCount_(sheet);
  page = normalizePage_(page);
  pageSize = normalizePageSize_(pageSize);
  if (totalRows <= 0) return { headers, items: [], total: 0, page, pageSize, scannedRows: 0, hasMore: false, warning: '' };

  const activeFilters = Object.keys(filters).filter(k => normalizeText_(filters[k]) !== '');
  if (!activeFilters.length) return getPagedRows_(sheet, page, pageSize, { reverse: options.reverse !== false });

  const exactKey = activeFilters.find(k => ['RMC', 'ID GESTIÓN', 'ID GESTION', 'RECIBO', 'USUARIO'].indexOf(normalizeHeaderKey_(k)) !== -1);
  if (exactKey) {
    const aliases = exactKey === 'ID GESTION' ? ['ID GESTIÓN', 'ID GESTION'] : [exactKey];
    const found = findRowsByColumnValue_(sheet, aliases, filters[exactKey], { maxMatches: Math.max(page * pageSize, 250) });
    let rows = filterRowsGeneric_(found.rows, filters);
    const total = rows.length;
    const start = (page - 1) * pageSize;
    return {
      headers,
      items: rows.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      scannedRows: found.rows.length,
      hasMore: (start + pageSize) < total || found.truncated,
      warning: found.truncated ? 'Resultado truncado por límite de TextFinder.' : ''
    };
  }

  const maxScanRows = Number(options.maxScanRows || (APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS) || 5000);
  const chunkSize = Number(options.chunkSize || (APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.CHUNK_SIZE) || 500);
  const rowsToScan = Math.min(totalRows, maxScanRows);
  const matchesNeeded = page * pageSize;
  const filterMatchers = buildFilterMatchers_(headers, filters);
  const matches = [];
  let matchedCount = 0;
  let scanned = 0;

  while (scanned < rowsToScan) {
    const read = Math.min(chunkSize, rowsToScan - scanned);
    const startRow = options.reverse === false
      ? APP_CONFIG.DATA_START_ROW + scanned
      : APP_CONFIG.DATA_START_ROW + (totalRows - scanned - read);
    const values = sheet.getRange(startRow, 1, read, headers.length).getDisplayValues();
    const normalizedValues = options.reverse === false ? values : values.reverse();
    normalizedValues.forEach((r, i) => {
      const realRow = options.reverse === false ? startRow + i : startRow + (read - 1 - i);
      const data = mapRowToObject_(headers, r);
      if (rowMatchesFilters_(data, filters, filterMatchers)) {
        matchedCount++;
        if (matches.length < matchesNeeded) matches.push({ rowIndex: realRow, sheetRow: realRow, data });
      }
    });
    scanned += read;
    if (matches.length >= matchesNeeded && matchedCount >= matchesNeeded) break;
  }
  const start = (page - 1) * pageSize;
  const warning = totalRows > rowsToScan ? 'Filtro limitado a ' + rowsToScan + ' filas por seguridad del MVP. Use RMC/ID/Recibo para búsqueda completa.' : '';
  return { headers, items: matches.slice(start, start + pageSize), total: matchedCount, page, pageSize, scannedRows: scanned, hasMore: matchedCount > (start + pageSize), warning };
}
function buildCsv_(headers, objects) {
  const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  return [headers.map(esc).join(',')].concat((objects || []).map(o => headers.map(h => esc(o[h])).join(','))).join('\n');
}
function detectClientInfo_(userAgent) {
  const ua = String(userAgent || '');
  let navegador = 'Desconocido';
  if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) navegador = 'Chrome';
  else if (/Edg/i.test(ua)) navegador = 'Edge';
  else if (/Firefox/i.test(ua)) navegador = 'Firefox';
  else if (/Safari/i.test(ua)) navegador = 'Safari';
  let os = 'Desconocido';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  let dispositivo = /Mobi|Android|iPhone/i.test(ua) ? 'Móvil' : 'Escritorio';
  return { navegador, sistemaOperativo: os, dispositivo };
}
