function writeAuditLog_(payload) {
  try {
    payload = payload || {};
    const sheet = getAuditoriaSheet_();
    ensureHeaders_(sheet, CANONICAL_HEADERS.AUDITORIA);
    const headers = getHeadersFromSheet_(sheet);
    const now = new Date();
    const client = detectClientInfo_(payload.userAgent || '');
    const rowObj = {
      'ID_AUDITORIA': generateUuid_(),
      'ID_USUARIO': payload.idUsuario || '',
      'NOMBRE_COMPLETO': payload.nombreCompleto || '',
      'USUARIO': payload.usuario || '',
      'ROL': payload.rol || '',
      'FECHA': formatDate_(now),
      'HORA': formatTime_(now),
      'TIEMPO_TRANSCURRIDO': payload.tiempoTranscurrido || '',
      'MODULO': payload.modulo || '',
      'ACCION': payload.accion || '',
      'REGISTRO_ID': payload.registroId || '',
      'DETALLE': payload.detalle || '',
      'RESULTADO': payload.resultado || 'OK',
      'SESION_ID': payload.sesionId || '',
      'IP_USUARIO': payload.ip || 'NO_DISPONIBLE_EN_APPS_SCRIPT',
      'USER_AGENT': payload.userAgent || '',
      'DISPOSITIVO': payload.dispositivo || client.dispositivo,
      'NAVEGADOR': payload.navegador || client.navegador,
      'SISTEMA_OPERATIVO': payload.sistemaOperativo || client.sistemaOperativo,
      'LATITUD': payload.latitud || '',
      'LONGITUD': payload.longitud || ''
    };
    sheet.appendRow(rowFromObject_(headers, rowObj));
  } catch (e) {
    Logger.log('AUDIT_ERROR: ' + e.message);
  }
}
function auditFromSession_(sessionData, actionPayload) {
  const u = sessionData.user || {};
  writeAuditLog_(Object.assign({}, actionPayload || {}, {
    idUsuario: u.idUsuario,
    nombreCompleto: u.nombreCompleto,
    usuario: u.usuario,
    rol: u.rol,
    sesionId: sessionData.sesionId
  }));
}