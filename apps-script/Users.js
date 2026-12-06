function buildUserPublic_(u) {
  return {
    idUsuario: getValueByAliases_(u, ['ID_USUARIO','ID']),
    nombreCompleto: getValueByAliases_(u, ['NOMBRE_COMPLETO','NOMBRE COMPLETO']),
    usuario: getValueByAliases_(u, ['USUARIO']),
    rol: getValueByAliases_(u, ['ROL']),
    estado: getValueByAliases_(u, ['ESTADO USUARIO','ESTADO'])
  };
}
function findUserByIdentifier_(identifier) {
  const val = normalizeText_(identifier).toLowerCase();
  const sh = getUsuariosSheet_();
  ensureHeaders_(sh, CANONICAL_HEADERS.USUARIOS);
  const all = getAllRows_(sh);
  for (const item of all.rows) {
    const usuario = normalizeText_(getValueByAliases_(item.data, ['USUARIO'])).toLowerCase();
    const googleId = normalizeText_(getValueByAliases_(item.data, ['GOOGLE_ID'])).toLowerCase();
    if (usuario === val || googleId === val) return item;
  }
  return null;
}
function updateUserLastAccess_(rowIndex) {
  const sh = getUsuariosSheet_();
  const headers = getHeadersFromSheet_(sh);
  const h = pickHeader_(headers, ['ULTIMO_ACCESO']);
  if (h) setCellByHeader_(sh, headers, rowIndex, h, formatDateTime_(new Date()));
}
function listUsers(sessionToken) {
  try {
    const s = getCurrentUserFromToken_(sessionToken);
    requireRole_(s.rol, [APP_CONFIG.ROLES.NIVEL_3]);
    const all = getAllRows_(getUsuariosSheet_());
    const users = all.rows.map(x => Object.assign({ rowIndex: x.rowIndex }, buildUserPublic_(x.data), { ultimoAcceso: getValueByAliases_(x.data, ['ULTIMO_ACCESO']), observaciones: getValueByAliases_(x.data, ['OBSERVACIONES']) }));
    return successResponse_(users, 'Usuarios cargados.');
  } catch (e) { return errorResponse_('No se pudieron cargar usuarios', e.message); }
}
function saveUserAdmin(sessionToken, payload) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const current = sdata.user;
    requireRole_(current.rol, [APP_CONFIG.ROLES.NIVEL_3]);
    payload = sanitizePayloadObject_(payload || {});
    assertNotEmpty_(payload.NOMBRE_COMPLETO, 'Nombre completo');
    assertNotEmpty_(payload.USUARIO, 'Usuario');
    assertNotEmpty_(payload.CONTRASEÑA, 'Contraseña');
    assertNotEmpty_(payload.ROL, 'Rol');
    const sh = getUsuariosSheet_();
    ensureHeaders_(sh, CANONICAL_HEADERS.USUARIOS);
    const headers = getHeadersFromSheet_(sh);
    const rowObj = {};
    headers.forEach(h => rowObj[h] = '');
    const id = payload.ID_USUARIO || generateUuid_();
    rowObj['ID_USUARIO'] = id;
    rowObj['NOMBRE_COMPLETO'] = payload.NOMBRE_COMPLETO;
    rowObj['USUARIO'] = normalizeText_(payload.USUARIO).toLowerCase();
    rowObj['CONTRASEÑA'] = String(payload.CONTRASEÑA || '');
    rowObj['ROL'] = payload.ROL;
    rowObj['ESTADO USUARIO'] = payload['ESTADO USUARIO'] || APP_CONFIG.ESTADOS_USUARIO.ACTIVO;
    rowObj['FECHA_REGISTRO'] = payload.FECHA_REGISTRO || formatDateTime_(new Date());
    rowObj['FECHA_APROBACION'] = payload.FECHA_APROBACION || formatDateTime_(new Date());
    rowObj['APROBADO_POR'] = current.usuario;
    rowObj['GOOGLE_ID'] = payload.GOOGLE_ID || '';
    rowObj['OBSERVACIONES'] = payload.OBSERVACIONES || '';
    const existing = findUserByIdentifier_(rowObj['USUARIO']);
    if (existing && !payload.ID_USUARIO) return errorResponse_('Ya existe un usuario con ese usuario.');
    if (payload.ID_USUARIO && existing) {
      // rowObj ya contiene cada encabezado (incluidos los campos personalizados
      // que antes se escribían vacíos uno a uno); conservar el mismo resultado
      // en una sola operación reduce de forma importante las llamadas a Sheets.
      sh.getRange(existing.rowIndex, 1, 1, headers.length).setValues([rowFromObject_(headers, rowObj)]);
    } else {
      sh.appendRow(rowFromObject_(headers, rowObj));
    }
    auditFromSession_(sdata, { modulo: 'PANEL_CONTROL', accion: payload.ID_USUARIO ? 'ACTUALIZAR_USUARIO' : 'CREAR_USUARIO', registroId: id, detalle: rowObj['USUARIO'] });
    return successResponse_({ idUsuario: id }, 'Usuario guardado.');
  } catch (e) { return errorResponse_('No se pudo guardar usuario', e.message); }
}
function deactivateUser(sessionToken, idUsuario, motivo) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    requireRole_(sdata.user.rol, [APP_CONFIG.ROLES.NIVEL_3]);
    const sh = getUsuariosSheet_();
    const all = getAllRows_(sh);
    const found = all.rows.find(x => normalizeText_(getValueByAliases_(x.data, ['ID_USUARIO'])) === normalizeText_(idUsuario));
    if (!found) return errorResponse_('Usuario no encontrado.');
    setCellByHeader_(sh, all.headers, found.rowIndex, 'ESTADO USUARIO', APP_CONFIG.ESTADOS_USUARIO.ELIMINADO);
    setCellByHeader_(sh, all.headers, found.rowIndex, 'OBSERVACIONES', 'Desactivado: ' + sanitizeText_(motivo));
    auditFromSession_(sdata, { modulo: 'PANEL_CONTROL', accion: 'DESACTIVAR_USUARIO', registroId: idUsuario, detalle: motivo });
    return successResponse_({}, 'Usuario desactivado.');
  } catch (e) { return errorResponse_('No se pudo desactivar usuario', e.message); }
}
function changeOwnPassword(sessionToken, oldPassword, newPassword) {
  try {
    const sdata = getSessionOrThrow_(sessionToken);
    const found = findUserByIdentifier_(sdata.user.usuario);
    if (!found) return errorResponse_('Usuario no encontrado.');
    if (String(getValueByAliases_(found.data, ['CONTRASEÑA'])) !== String(oldPassword || '')) return errorResponse_('Contraseña anterior incorrecta.');
    assertNotEmpty_(newPassword, 'Nueva contraseña');
    // PREMIUM: política mínima de contraseñas.
    const policy = validatePasswordPolicy_(newPassword);
    if (!policy.ok) return errorResponse_(policy.message, '', 'WEAK_PASSWORD');
    if (String(newPassword) === String(oldPassword || '')) return errorResponse_('La nueva contraseña debe ser distinta de la anterior.');

    const sh = getUsuariosSheet_();
    const headers = getHeadersFromSheet_(sh);
    setCellByHeader_(sh, headers, found.rowIndex, 'CONTRASEÑA', String(newPassword));
    auditFromSession_(sdata, { modulo: 'AUTH', accion: 'CAMBIO_CONTRASEÑA_PROPIA', registroId: sdata.user.idUsuario });
    return successResponse_({}, 'Contraseña actualizada.');
  } catch (e) { return errorResponse_('No se pudo cambiar contraseña', e.message); }
}

function resetPasswordBeforeLogin(identifier, oldPassword, newPassword) {
  try {
    identifier = normalizeText_(identifier).toLowerCase();
    oldPassword = String(oldPassword || '');
    newPassword = String(newPassword || '');
    if (!identifier) return errorResponse_('Ingrese el usuario.');
    if (!oldPassword) return errorResponse_('Ingrese la contraseña actual.');
    if (!newPassword) return errorResponse_('Ingrese la nueva contraseña.');
    // PREMIUM: política mínima de contraseñas (sustituye el mínimo de 4 caracteres).
    const policy = validatePasswordPolicy_(newPassword);
    if (!policy.ok) return errorResponse_(policy.message, '', 'WEAK_PASSWORD');
    if (newPassword === oldPassword) return errorResponse_('La nueva contraseña debe ser distinta de la anterior.');


    const found = findUserByIdentifier_(identifier);
    if (!found) return errorResponse_('Usuario no encontrado.');
    const estado = normalizeUpper_(getValueByAliases_(found.data, ['ESTADO USUARIO','ESTADO']));
    if (estado !== APP_CONFIG.ESTADOS_USUARIO.ACTIVO) return errorResponse_('Usuario no activo o deshabilitado.');
    if (String(getValueByAliases_(found.data, ['CONTRASEÑA','CONTRASENA'])) !== oldPassword) return errorResponse_('Contraseña actual incorrecta.');

    const sh = getUsuariosSheet_();
    const headers = getHeadersFromSheet_(sh);
    setCellByHeader_(sh, headers, found.rowIndex, 'CONTRASEÑA', newPassword);
    setCellByHeader_(sh, headers, found.rowIndex, 'OBSERVACIONES', 'Contraseña restablecida por el usuario: ' + formatDateTime_(new Date()));
    writeAuditLog_({
      idUsuario: getValueByAliases_(found.data, ['ID_USUARIO']),
      nombreCompleto: getValueByAliases_(found.data, ['NOMBRE_COMPLETO']),
      usuario: getValueByAliases_(found.data, ['USUARIO']),
      rol: getValueByAliases_(found.data, ['ROL']),
      modulo: 'AUTH',
      accion: 'RESTABLECER_CONTRASEÑA_LOGIN',
      registroId: getValueByAliases_(found.data, ['ID_USUARIO']),
      resultado: 'OK'
    });
    return successResponse_({}, 'Contraseña actualizada. Ingrese nuevamente.');
  } catch (e) { return errorResponse_('No se pudo restablecer contraseña', e.message); }
}

function getGestorProfileData(sessionToken, periodDays) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    const user = session.user || {};
    const days = normalizeGestorProfilePeriod_(periodDays);
    const profileRow = findUserByIdentifier_(user.usuario);
    const profile = profileRow ? buildUserPublic_(profileRow.data) : user;
    const metrics = getGestorProductivityMetrics_(user.usuario, days);
    const activity = getGestorActivityHistory_(user.usuario);

    auditFromSession_(session, { modulo: 'PERFIL_GESTOR', accion: 'CONSULTAR_PERFIL', detalle: 'Periodo: ' + days + ' dias | Gestiones: ' + metrics.totalGestiones });
    return successResponse_({
      profile: Object.assign({}, profile, { ultimoAcceso: profileRow ? getValueByAliases_(profileRow.data, ['ULTIMO_ACCESO']) : '' }),
      periodDays: days,
      metrics: metrics,
      activity: activity.items,
      activityWarning: activity.warning
    }, 'Perfil del gestor cargado.');
  } catch (e) { return errorResponse_('No se pudo cargar el perfil del gestor', e.message); }
}

function normalizeGestorProfilePeriod_(value) {
  const days = Number(value || 30);
  return [1, 7, 30, 90, 180, 365].indexOf(days) >= 0 ? days : 30;
}

function getGestorProductivityMetrics_(gestor, periodDays) {
  const sh = getCobranzaSheet_();
  const headers = getHeadersFromSheet_(sh);
  const totalRows = getDataRowCount_(sh);
  const maxScan = Number((APP_CONFIG.PERFORMANCE && APP_CONFIG.PERFORMANCE.MAX_SCAN_ROWS) || 2500);
  const readRows = Math.min(totalRows, maxScan);
  const startRow = APP_CONFIG.DATA_START_ROW + Math.max(0, totalRows - readRows);
  const values = readRows ? sh.getRange(startRow, 1, readRows, headers.length).getDisplayValues() : [];
  const idx = {
    gestor: getColumnIndexByAliases_(headers, ['GESTOR']) - 1,
    fecha: getColumnIndexByAliases_(headers, ['FECHA']) - 1,
    resultado: getColumnIndexByAliases_(headers, ['RESULTADO']) - 1,
    tipo: getColumnIndexByAliases_(headers, ['MÉTODO DE COBRANZA', 'METODO DE COBRANZA', 'TIPO DE COBRANZA']) - 1,
    rmc: getColumnIndexByAliases_(headers, ['RMC']) - 1,
    pagado: getColumnIndexByAliases_(headers, ['DEUDA TOTAL PAGADA', 'TOTAL PAGADO']) - 1,
    activo: getColumnIndexByAliases_(headers, ['ACTIVO_LÓGICO', 'ACTIVO LOGICO']) - 1
  };
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (periodDays - 1));
  const resultados = {};
  const rmcs = {};
  let total = 0;
  let promesas = 0;
  let conPago = 0;
  let recuperado = 0;
  let cobranzaCampo = 0;
  let cobranzaElectronica = 0;

  values.forEach(row => {
    if (idx.gestor < 0 || normalizeUpper_(row[idx.gestor]) !== normalizeUpper_(gestor)) return;
    if (idx.activo >= 0 && ['NO', 'FALSE', 'ELIMINADO'].indexOf(normalizeUpper_(row[idx.activo])) >= 0) return;
    const date = gestorProfileDate_(idx.fecha >= 0 ? row[idx.fecha] : '');
    if (!date || date < since) return;
    total++;
    const resultado = idx.resultado >= 0 ? row[idx.resultado] : '';
    const tipo = normalizeUpper_(idx.tipo >= 0 ? row[idx.tipo] : '');
    if (tipo.indexOf('CAMPO') >= 0) cobranzaCampo++;
    if (tipo.indexOf('ELECTRON') >= 0) cobranzaElectronica++;
    countInto_(resultados, resultado);
    if (normalizeUpper_(resultado).indexOf('PROMESA') >= 0) promesas++;
    if (idx.rmc >= 0 && normalizeRmc_(row[idx.rmc])) rmcs[normalizeRmc_(row[idx.rmc])] = true;
    const pagado = idx.pagado >= 0 ? safeNumber_(row[idx.pagado]) : 0;
    recuperado += pagado;
    if (pagado > 0) conPago++;
  });

  return {
    totalGestiones: total,
    cobranzaCampo: cobranzaCampo,
    cobranzaElectronica: cobranzaElectronica,
    contribuyentesAtendidos: Object.keys(rmcs).length,
    promesas: promesas,
    gestionesConPago: conPago,
    efectividadPct: round2_(total ? (conPago / total) * 100 : 0),
    recuperado: formatMoneyHnl_(recuperado),
    porResultado: toRankedArray_(resultados, 8),
    alcance: { filasAnalizadas: readRows, parcial: readRows < totalRows, aviso: readRows < totalRows ? 'Métricas calculadas sobre las ' + readRows + ' gestiones más recientes.' : '' }
  };
}

function gestorProfileDate_(value) {
  const text = normalizeText_(value);
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  const date = new Date(text);
  return isNaN(date.getTime()) ? null : date;
}

function getGestorActivityHistory_(usuario) {
  const result = findRowsByColumnValue_(getAuditoriaSheet_(), ['USUARIO'], usuario, {
    maxMatches: 20,
    matchEntireCell: true
  });
  return {
    items: result.rows.slice().sort((a, b) => b.rowIndex - a.rowIndex).map(item => ({
      fecha: getValueByAliases_(item.data, ['FECHA']),
      hora: getValueByAliases_(item.data, ['HORA']),
      modulo: getValueByAliases_(item.data, ['MODULO']),
      accion: getValueByAliases_(item.data, ['ACCION']),
      detalle: getValueByAliases_(item.data, ['DETALLE']),
      resultado: getValueByAliases_(item.data, ['RESULTADO'])
    })),
    warning: result.truncated ? 'Historial limitado a las 20 actividades más recientes.' : ''
  };
}
