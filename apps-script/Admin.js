function listAuditLogs(sessionToken, filters, page, pageSize) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_3]);
    const result = filterRowsPagedLimited_(getAuditoriaSheet_(), filters || {}, page, pageSize, {
      reverse: true,
      maxScanRows: APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS
    });
    return successResponse_({
      headers: result.headers,
      items: result.items,
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
      warning: result.warning || ''
    }, result.warning || 'Auditoría cargada.');
  } catch (e) { return errorResponse_('No se pudo cargar auditoría', e.message); }
}

function saveNotification(sessionToken, payload) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    payload = sanitizePayloadObject_(payload || {});
    assertNotEmpty_(payload.MENSAJE, 'Mensaje');

    const sh = getNotificacionesSheet_();
    ensureHeaders_(sh, CANONICAL_HEADERS.NOTIFICACIONES);
    const headers = getHeadersFromSheet_(sh);

    const fechaInicio = payload.FECHA_INICIO ? fromDateInput_(payload.FECHA_INICIO) : formatDate_(new Date());
    const fechaFin = payload.FECHA_FIN ? fromDateInput_(payload.FECHA_FIN) : '';
    const activo = normalizeUpper_(payload.ACTIVO || 'SI') === 'NO' ? 'NO' : 'SI';

    if (payload.ID) {
      const found = findNotificationById_(payload.ID);
      if (!found) return errorResponse_('Notificación no encontrada.');
      setCellByHeader_(sh, headers, found.rowIndex, 'MENSAJE', payload.MENSAJE);
      setCellByHeader_(sh, headers, found.rowIndex, 'FECHA_INICIO', fechaInicio);
      setCellByHeader_(sh, headers, found.rowIndex, 'FECHA_FIN', fechaFin);
      setCellByHeader_(sh, headers, found.rowIndex, 'ACTIVO', activo);
      return successResponse_({ id: payload.ID }, 'Notificación actualizada.');
    }

    const id = generateUuid_();
    const rowObj = {
      'ID': id,
      'MENSAJE': payload.MENSAJE,
      'CREADO_POR': sdata.user.usuario,
      'ROL_CREADOR': sdata.user.rol,
      'FECHA_INICIO': fechaInicio,
      'FECHA_FIN': fechaFin,
      'ACTIVO': activo
    };
    sh.appendRow(rowFromObject_(headers, rowObj));
    return successResponse_({ id }, 'Notificación publicada.');
  } catch (e) { return errorResponse_('No se pudo publicar notificación', e.message); }
}

function listNotificationsAdmin(sessionToken) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    const all = getAllRows_(getNotificacionesSheet_());
    const today = new Date();
    today.setHours(0,0,0,0);

    // Sin histórico: solo se muestra lo activo/programado y no vencido.
    const items = all.rows
      .filter(x => isNotificationManageable_(x.data, today))
      .map(x => Object.assign({ rowIndex: x.rowIndex }, x.data));
    return successResponse_(items, 'Notificaciones cargadas.');
  } catch (e) { return errorResponse_('No se pudieron cargar notificaciones', e.message); }
}

function updateNotification(sessionToken, id, payload) {
  payload = payload || {};
  payload.ID = id;
  return saveNotification(sessionToken, payload);
}

function deleteNotification(sessionToken, id) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    const found = findNotificationById_(id);
    if (!found) return errorResponse_('Notificación no encontrada.');
    const sh = getNotificacionesSheet_();

    // Sin histórico: eliminar físicamente de la bandeja de notificaciones.
    sh.deleteRow(found.rowIndex);
    return successResponse_({}, 'Notificación eliminada de la bandeja.');
  } catch (e) { return errorResponse_('No se pudo eliminar notificación', e.message); }
}

function listActiveNotifications(sessionToken) {
  try {
    getSessionOrThrow_(sessionToken);
    const all = getAllRows_(getNotificacionesSheet_());
    const today = new Date();
    today.setHours(0,0,0,0);
    const items = all.rows
      .filter(x => isNotificationCurrentlyActive_(x.data, today))
      .map(x => x.data);
    return successResponse_(items, 'Notificaciones cargadas.');
  } catch (e) { return errorResponse_('No se pudieron cargar notificaciones', e.message); }
}

function findNotificationById_(id) {
  const sh = getNotificacionesSheet_();
  ensureHeaders_(sh, CANONICAL_HEADERS.NOTIFICACIONES);
  return findFirstRowByColumnValue_(sh, ['ID'], id, { matchEntireCell: true });
}

function isNotificationManageable_(data, today) {
  if (normalizeUpper_(data['ACTIVO']) !== 'SI') return false;
  const end = notificationDateToDate_(data['FECHA_FIN'], true);
  const t = today || new Date();
  if (end && t > end) return false;
  return true;
}

function isNotificationCurrentlyActive_(data, today) {
  if (normalizeUpper_(data['ACTIVO']) !== 'SI') return false;
  const start = notificationDateToDate_(data['FECHA_INICIO'], false);
  const end = notificationDateToDate_(data['FECHA_FIN'], true);
  const t = today || new Date();
  if (start && t < start) return false;
  if (end && t > end) return false;
  return true;
}

function notificationDateToDate_(value, endOfDay) {
  const s = normalizeText_(value);
  if (!s) return null;
  let d = null;
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (!d) {
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  if (!d || isNaN(d.getTime())) return null;
  if (endOfDay) d.setHours(23,59,59,999);
  else d.setHours(0,0,0,0);
  return d;
}
