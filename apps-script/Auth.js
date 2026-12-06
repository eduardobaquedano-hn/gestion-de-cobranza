function loginLocal(identifier, password, clientMeta) {
  try {
    identifier = normalizeText_(identifier).toLowerCase();
    password = String(password || '');
    clientMeta = clientMeta || {};
    if (!identifier || !password) return errorResponse_('Ingrese usuario y contraseña.');
    // PREMIUM: bloqueo temporal por intentos fallidos (no altera el flujo válido).
    const throttle = checkLoginThrottle_(identifier);
    if (throttle.blocked) {
      writeAuditLog_({ usuario: identifier, modulo: 'AUTH', accion: 'LOGIN_BLOQUEADO', resultado: 'ERROR', detalle: 'Intentos fallidos: ' + throttle.attempts, userAgent: clientMeta.userAgent, latitud: clientMeta.latitud, longitud: clientMeta.longitud });
      return errorResponse_('Acceso bloqueado temporalmente. Intente en ' + throttle.remainingMinutes + ' minuto(s).', '', 'LOGIN_LOCKED');
    }
    const found = findUserByIdentifier_(identifier);
    if (!found) {
      registerFailedLogin_(identifier);
      return errorResponse_('Usuario no autorizado.');
    }
    const u = found.data;
    const estado = normalizeUpper_(getValueByAliases_(u, ['ESTADO USUARIO','ESTADO']));
    if (estado !== APP_CONFIG.ESTADOS_USUARIO.ACTIVO) return errorResponse_('Usuario no activo o deshabilitado.');
    if (String(getValueByAliases_(u, ['CONTRASEÑA','CONTRASENA'])) !== password) {
      const state = registerFailedLogin_(identifier);
      const restantes = Math.max(0, APP_PREMIUM.SECURITY.MAX_LOGIN_ATTEMPTS - Number(state.attempts || 0));
      writeAuditLog_({ usuario: getValueByAliases_(u, ['USUARIO']), rol: getValueByAliases_(u, ['ROL']), modulo: 'AUTH', accion: 'LOGIN_FALLIDO', resultado: 'ERROR', detalle: 'Contraseña incorrecta (intento ' + state.attempts + ')', userAgent: clientMeta.userAgent, latitud: clientMeta.latitud, longitud: clientMeta.longitud });
      return errorResponse_(restantes > 0 ? ('Credenciales inválidas. Intentos restantes: ' + restantes + '.') : 'Credenciales inválidas. Acceso bloqueado temporalmente.');
    }
    clearLoginAttempts_(identifier);
    const session = createSession_(u, clientMeta);
    updateUserLastAccess_(found.rowIndex);

    writeAuditLog_({ idUsuario: getValueByAliases_(u, ['ID_USUARIO']), nombreCompleto: getValueByAliases_(u, ['NOMBRE_COMPLETO']), usuario: getValueByAliases_(u, ['USUARIO']), rol: getValueByAliases_(u, ['ROL']), modulo: 'AUTH', accion: 'LOGIN_EXITOSO', registroId: getValueByAliases_(u, ['ID_USUARIO']), resultado: 'OK', sesionId: session.sesionId, userAgent: clientMeta.userAgent, latitud: clientMeta.latitud, longitud: clientMeta.longitud });
    return successResponse_({ token: session.token, user: session.user, menu: APP_CONFIG.MENU_BY_ROLE[session.user.rol] || [] }, 'Ingreso exitoso.');
  } catch (e) { return errorResponse_('No se pudo iniciar sesión', e.message); }
}

function validateSession(token) {
  try {
    token = normalizeText_(token);
    if (!token) return errorResponse_('Sesión inválida.');

    const cached = cacheGetJson_('SESSION_' + token);
    if (cached && cached.user) {
      cached.menu = APP_CONFIG.MENU_BY_ROLE[cached.user.rol] || [];
      return successResponse_(cached, 'Sesión válida.');
    }

    const sh = getSesionesSheet_();
    ensureHeaders_(sh, CANONICAL_HEADERS.SESIONES);
    const found = findFirstRowByColumnValue_(sh, ['SESION_ID'], token, { matchEntireCell: true });
    if (!found || normalizeUpper_(found.data['ACTIVA']) !== 'SI') return errorResponse_('Sesión no encontrada o inactiva.');

    const user = findUserByIdentifier_(found.data['USUARIO']);
    if (!user) return errorResponse_('Usuario de sesión no encontrado.');
    const u = user.data;
    const userPublic = buildUserPublic_(u);
    const sessionData = { sesionId: token, rowIndex: found.rowIndex, sessionRow: found.data, user: userPublic, menu: APP_CONFIG.MENU_BY_ROLE[userPublic.rol] || [] };
    cachePutJson_('SESSION_' + token, sessionData, APP_CONFIG.CACHE.SESSION_SECONDS);
    return successResponse_(sessionData, 'Sesión válida.');
  } catch (e) { return errorResponse_('No se pudo validar la sesión', e.message); }
}

function logoutSession(token) {
  try {
    const res = validateSession(token);
    if (!res.ok) return successResponse_({}, 'Sesión cerrada.');
    const sh = getSesionesSheet_();
    const headers = getHeadersFromSheet_(sh);
    setCellByHeader_(sh, headers, res.data.rowIndex, 'ACTIVA', 'NO');
    setCellByHeader_(sh, headers, res.data.rowIndex, 'FECHA_SALIDA', formatDate_(new Date()));
    setCellByHeader_(sh, headers, res.data.rowIndex, 'HORA_SALIDA', formatTime_(new Date()));
    cacheRemove_('SESSION_' + normalizeText_(token));
    auditFromSession_(res.data, { modulo: 'AUTH', accion: 'LOGOUT', resultado: 'OK' });
    return successResponse_({}, 'Sesión cerrada.');
  } catch (e) { return errorResponse_('No se pudo cerrar sesión', e.message); }
}

function createSession_(userData, clientMeta) {
  const sh = getSesionesSheet_();
  ensureHeaders_(sh, CANONICAL_HEADERS.SESIONES);
  const headers = getHeadersFromSheet_(sh);
  const token = Utilities.getUuid() + '-' + Date.now();
  const client = detectClientInfo_(clientMeta.userAgent || '');
  const user = buildUserPublic_(userData);
  const rowObj = {
    'SESION_ID': token,
    'ID_USUARIO': user.idUsuario,
    'USUARIO': user.usuario,
    'ROL': user.rol,
    'FECHA_INICIO': formatDate_(new Date()),
    'HORA_INICIO': formatTime_(new Date()),
    'ACTIVA': 'SI',
    'USER_AGENT': clientMeta.userAgent || '',
    'DISPOSITIVO': client.dispositivo,
    'NAVEGADOR': client.navegador,
    'SISTEMA_OPERATIVO': client.sistemaOperativo,
    'LATITUD': clientMeta.latitud || '',
    'LONGITUD': clientMeta.longitud || ''
  };
  sh.appendRow(rowFromObject_(headers, rowObj));
  const sessionData = { token, sesionId: token, user, menu: APP_CONFIG.MENU_BY_ROLE[user.rol] || [] };
  cachePutJson_('SESSION_' + token, sessionData, APP_CONFIG.CACHE.SESSION_SECONDS);
  return sessionData;
}
