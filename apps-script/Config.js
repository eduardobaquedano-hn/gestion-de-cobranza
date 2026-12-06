const APP_CONFIG = {
  APP_NAME: 'Plataforma Web - Unidad de Gestión de la Mora',
  MODULE_NAME: 'Módulo de Gestión de Cobranza',
  COMPANY_NAME: 'Institución demo',
  ENVIRONMENT: 'ALPHA_MVP_GOOGLE',
  TIMEZONE: Session.getScriptTimeZone() || 'America/Tegucigalpa',

  // IDs reales de documentos Google Sheets / Drive.
  DOC_IDS: {
    CARTERA_MOROSIDAD: PropertiesService.getScriptProperties().getProperty('CARTERA_MOROSIDAD'),
    HISTORICO_PAGOS: PropertiesService.getScriptProperties().getProperty('HISTORICO_PAGOS'),
    HISTORICO_COBRANZA: PropertiesService.getScriptProperties().getProperty('HISTORICO_COBRANZA'),
    CONTROL_USUARIOS: PropertiesService.getScriptProperties().getProperty('CONTROL_USUARIOS'),
    CATALOGO: PropertiesService.getScriptProperties().getProperty('CATALOGO'),
    HISTORICO_EXPEDIENTES: PropertiesService.getScriptProperties().getProperty('HISTORICO_EXPEDIENTES')
  },

  DRIVE: {
    // Carpeta: Proyecto demo > Gestión de la Mora > Evidencias de Cobranza
    EVIDENCIAS_ROOT_FOLDER_ID: PropertiesService.getScriptProperties().getProperty('EVIDENCIAS_ROOT_FOLDER_ID')
  },

  // Según documento final: encabezados en fila 1 y datos desde fila 2.
  HEADER_ROW: 1,
  DATA_START_ROW: 2,

  SHEETS: {
    CARTERA: 'Cartera de Morosidad',
    CARTERA_ALT: 'CARTERA_MOROSIDAD',

    PAGOS: 'Hoja1',
    PAGOS_ALT: 'HISTORICO_PAGOS',

    COBRANZA: 'Histórico de Cobranza',
    COBRANZA_ALT: 'HISTÓRICO_COBRANZA',

    USUARIOS: 'Usuarios',
    USUARIOS_ALT: 'USUARIOS',

    AUDITORIA: 'Auditoría',
    AUDITORIA_ALT: 'Auditoria',
    AUDITORIA_ALT_2: 'AUDITORIA',

    // Principal real: archivo y pestaña se llaman "Catálogo" con tilde.
    CATALOGO: 'Catálogo',
    CATALOGO_ALT: 'Catalogo',
    CATALOGO_ALT_2: 'CATALOGO',

    EXPEDIENTES: 'Histórico de Expedientes',

    SESIONES: 'SESIONES',
    PAPELERA: 'PAPELERA_LOGICA',
    NOTIFICACIONES: 'NOTIFICACIONES'
  },

  ROLES: {
    NIVEL_1: 'TÉCNICO / PROFESIONAL',
    NIVEL_2: 'JEFATURA / GERENCIA',
    NIVEL_3: 'ADMINISTRADOR'
  },

  ESTADOS_USUARIO: {
    ACTIVO: 'ACTIVO',
    DESHABILITADO: 'DESHABILITADO TEMPORALMENTE',
    ELIMINADO: 'ELIMINADO'
  },

  MENU_BY_ROLE: {
    'TÉCNICO / PROFESIONAL': ['inicio', 'expedientes', 'registro', 'cartera', 'historico_cobranza', 'pagos', 'perfil_gestor', 'configuracion'],
    'JEFATURA / GERENCIA': ['inicio', 'dashboard', 'expedientes', 'registro', 'cartera', 'historico_cobranza', 'pagos', 'perfil_gestor', 'configuracion'],
    'ADMINISTRADOR': ['inicio', 'dashboard', 'expedientes', 'registro', 'cartera', 'historico_cobranza', 'pagos', 'perfil_gestor', 'actividad_modulo', 'panel_control', 'configuracion']
  },

  UI: {
    DEFAULT_THEME: 'mega_platinum_dark',
    THEMES: {
      mega_platinum_dark: { id: 'mega_platinum_dark', label: 'MegaPlatinum Dark Mode', bodyClass: 'theme-dark' },
      mega_platinum_light: { id: 'mega_platinum_light', label: 'Mega Platinum Claro', bodyClass: 'theme-light' },
      municipalidad_sps_dark: { id: 'municipalidad_sps_dark', label: 'Municipalidad demo Oscuro', bodyClass: 'theme-dark' },
      municipalidad_sps_light: { id: 'municipalidad_sps_light', label: 'Municipalidad demo Claro', bodyClass: 'theme-light' },
      legacy_light: { id: 'legacy_light', label: 'Tema claro (compatibilidad)', bodyClass: 'theme-light' }
    },
    ITEMS_PER_PAGE: 25,
    MAX_EXPORT_ROWS: 5000,
    MAX_UPLOAD_FILES: 30,
    MAX_FILE_MB: 8
  },

  PERFORMANCE: {
    ITEMS_PER_PAGE: 25,
    MAX_ITEMS_PER_PAGE: 50,
    MAX_SCAN_ROWS: 2500,
    MAX_TEXTFINDER_MATCHES: 250,
    MAX_EXPORT_ROWS: 5000,
    CHUNK_SIZE: 500,
    ENABLE_ADVANCED_FILTERS: true,
    RETURN_SCAN_WARNINGS: true
  },

  CACHE: {
    CATALOG_SECONDS: 1200,
    SESSION_SECONDS: 28800,
    SHORT_SECONDS: 300
  },

  SESSION: {
    PERSIST_HOURS: 8
  }
};

const DOC_KEY = {
  CARTERA: 'CARTERA_MOROSIDAD',
  PAGOS: 'HISTORICO_PAGOS',
  COBRANZA: 'HISTORICO_COBRANZA',
  CONTROL: 'CONTROL_USUARIOS',
  CATALOGO: 'CATALOGO',
  EXPEDIENTES: 'HISTORICO_EXPEDIENTES'
};

function getUserPreferencePropertyKey_(user) {
  const identity = normalizeText_(user && (user.idUsuario || user.usuario));
  if (!identity) throw new Error('No se pudo identificar al usuario para sus preferencias.');
  return 'USER_PREFERENCES_V3_' + Utilities.base64EncodeWebSafe(identity).replace(/[^A-Za-z0-9_-]/g, '');
}

function getDefaultUserPreferences_() {
  return { theme: APP_CONFIG.UI.DEFAULT_THEME };
}

function getAvailableThemes_() {
  return Object.keys(APP_CONFIG.UI.THEMES || {}).map(key => {
    const theme = APP_CONFIG.UI.THEMES[key];
    return { id: theme.id, label: theme.label, bodyClass: theme.bodyClass };
  });
}

function normalizeUserPreferences_(preferences) {
  const input = preferences || {};
  const defaults = getDefaultUserPreferences_();
  const theme = normalizeText_(input.theme);
  return {
    theme: APP_CONFIG.UI.THEMES[theme] ? theme : defaults.theme
  };
}

function getUserPreferences(sessionToken) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    const raw = PropertiesService.getScriptProperties().getProperty(getUserPreferencePropertyKey_(session.user));
    let stored = {};
    try { stored = raw ? JSON.parse(raw) : {}; } catch (ignore) { stored = {}; }
    return successResponse_({ preferences: normalizeUserPreferences_(stored), themes: getAvailableThemes_() }, 'Preferencias cargadas.');
  } catch (e) { return errorResponse_('No se pudieron cargar las preferencias', e.message); }
}

function saveUserPreferences(sessionToken, preferences) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    const normalized = normalizeUserPreferences_(sanitizePayloadObject_(preferences || {}));
    PropertiesService.getScriptProperties().setProperty(getUserPreferencePropertyKey_(session.user), JSON.stringify(normalized));
    auditFromSession_(session, { modulo: 'CONFIGURACION', accion: 'GUARDAR_PREFERENCIAS', detalle: 'Tema: ' + normalized.theme });
    return successResponse_({ preferences: normalized, themes: getAvailableThemes_() }, 'Preferencias guardadas.');
  } catch (e) { return errorResponse_('No se pudieron guardar las preferencias', e.message); }
}

const CANONICAL_HEADERS = {
  COBRANZA: [
    'ID GESTIÓN','ESTATUS GESTIÓN','FECHA DE MODIFICACIÓN','HORA DE MODIFICACIÓN','CAMBIOS REALIZADOS','USUARIO QUE MODIFICÓ','RMC','NOMBRE CONTRIBUYENTE','COLONIA','CLAVE CATASTRAL VISITADA','FECHA','HORA','GESTOR','TIPO DE COBRANZA','ESTADO','RESULTADO','BIENES INMUEBLES SALDO ANTERIOR','BIENES INMUEBLES RECARGO ANTERIOR','SERVICIOS PÚBLICOS SALDO ANTERIOR','SERVICIOS PÚBLICOS RECARGO ANTERIOR','CONTRIBUCIÓN POR MEJORAS SALDO ANTERIOR','CONTRIBUCIÓN POR MEJORAS RECARGO ANTERIOR','INDUSTRIA Y COMERCIO SALDO ANTERIOR','INDUSTRIA Y COMERCIO RECARGO ANTERIOR','REPARO INDUSTRIA Y COMERCIO SALDO ANTERIOR','REPARO INDUSTRIA Y COMERCIO RECARGO ANTERIOR','IMPUESTO PERSONAL SALDO ANTERIOR','IMPUESTO PERSONAL RECARGO ANTERIOR','REPARO IMPUESTO PERSONAL SALDO ANTERIOR','REPARO IMPUESTO PERSONAL RECARGO ANTERIOR','GESTIÓN DE LA MORA SALDO ANTERIOR','GESTIÓN DE LA MORA RECARGO ANTERIOR','RÓTULOS SALDO ANTERIOR','RÓTULOS RECARGO ANTERIOR','TOTAL SALDO ANTERIOR','TOTAL RECARGO ANTERIOR','DEUDA TOTAL','PRÓXIMA GESTIÓN','FECHA PRÓXIMA GESTIÓN','PROBABILIDAD DE RECUPERACIÓN','SE TUVO RESPUESTA DE PAGO DE VECINO','TIPO ACUERDO DE PAGO','DEUDA CAPITAL PAGADA','DEUDA INTERESES PAGADA','DEUDA TOTAL PAGADA','FECHA DE PAGO','ETAPA CRM','ACTIVO_LÓGICO','ELIMINADO_POR','LINK CARPETA DRIVE','MES EN CURSO','TIPO REQUERIMIENTO','OBSERVACIONES'
  ],
  USUARIOS: ['ID_USUARIO','NOMBRE_COMPLETO','USUARIO','CONTRASEÑA','ROL','ESTADO USUARIO','FECHA_REGISTRO','FECHA_APROBACION','APROBADO_POR','ULTIMO_ACCESO','GOOGLE_ID','OBSERVACIONES'],
  AUDITORIA: ['ID_AUDITORIA','ID_USUARIO','NOMBRE_COMPLETO','USUARIO','ROL','FECHA','HORA','TIEMPO_TRANSCURRIDO','MODULO','ACCION','REGISTRO_ID','DETALLE','RESULTADO','SESION_ID','IP_USUARIO','USER_AGENT','DISPOSITIVO','NAVEGADOR','SISTEMA_OPERATIVO','LATITUD','LONGITUD'],
  SESIONES: ['SESION_ID','ID_USUARIO','USUARIO','ROL','FECHA_INICIO','HORA_INICIO','FECHA_SALIDA','HORA_SALIDA','ACTIVA','USER_AGENT','DISPOSITIVO','NAVEGADOR','SISTEMA_OPERATIVO','LATITUD','LONGITUD'],
  PAPELERA: ['ID','TABLA_ORIGEN','REGISTRO_ID','JSON_REGISTRO','USUARIO','FECHA','HORA','MOTIVO'],
  NOTIFICACIONES: ['ID','MENSAJE','CREADO_POR','ROL_CREADOR','FECHA_INICIO','FECHA_FIN','ACTIVO'],
  EXPEDIENTES: ['RMC','NOMBRE CONTRIBUYENTE','COLONIA','CLAVE CATASTRAL','CLASIFICACIÓN','ESTADO','RESPONSABLE','OBSERVACIONES','FECHA CREACIÓN','HORA CREACIÓN','CREADO POR','FECHA MODIFICACIÓN','HORA MODIFICACIÓN','MODIFICADO POR']
};

var SPREADSHEET_CACHE_ = {};
var SHEET_CACHE_ = {};

function getSpreadsheetByKey_(docKey) {
  const id = APP_CONFIG.DOC_IDS[docKey];
  if (!id || String(id).indexOf('PEGAR_ID') === 0) {
    throw new Error('Falta configurar DOC_IDS.' + docKey + ' en Config.gs');
  }

  // Cache por ejecución para evitar múltiples SpreadsheetApp.openById() en la misma llamada.
  if (!SPREADSHEET_CACHE_[docKey]) {
    SPREADSHEET_CACHE_[docKey] = SpreadsheetApp.openById(id);
  }
  return SPREADSHEET_CACHE_[docKey];
}

function getSheetByNames_(docKey, possibleNames, options) {
  options = options || {};
  const names = Array.isArray(possibleNames) ? possibleNames : [possibleNames];
  const cacheKey = docKey + '|' + names.join('|');
  if (SHEET_CACHE_[cacheKey]) return SHEET_CACHE_[cacheKey];
  const ss = getSpreadsheetByKey_(docKey);
  for (const name of names) {
    if (!name) continue;
    const sh = ss.getSheetByName(name);
    if (sh) {
      SHEET_CACHE_[cacheKey] = sh;
      return sh;
    }
  }

  const first = names.find(Boolean);
  if (options.allowCreate === true) {
    const sh = ss.insertSheet(first);
    SHEET_CACHE_[cacheKey] = sh;
    return sh;
  }

  throw new Error('No se encontró la pestaña esperada en ' + docKey + ': ' + names.join(' / '));
}

function getCarteraSheet_() {
  return getSheetByNames_(DOC_KEY.CARTERA, [APP_CONFIG.SHEETS.CARTERA]);
}

function getPagosSheet_() {
  return getSheetByNames_(DOC_KEY.PAGOS, [APP_CONFIG.SHEETS.PAGOS]);
}

function getCobranzaSheet_() {
  return getSheetByNames_(DOC_KEY.COBRANZA, [APP_CONFIG.SHEETS.COBRANZA]);
}

function getUsuariosSheet_() {
  return getSheetByNames_(DOC_KEY.CONTROL, [APP_CONFIG.SHEETS.USUARIOS, APP_CONFIG.SHEETS.USUARIOS_ALT]);
}

function getAuditoriaSheet_() {
  return getSheetByNames_(DOC_KEY.CONTROL, [APP_CONFIG.SHEETS.AUDITORIA, APP_CONFIG.SHEETS.AUDITORIA_ALT, APP_CONFIG.SHEETS.AUDITORIA_ALT_2], { allowCreate: true });
}

function getCatalogoSheet_() {
  return getSheetByNames_(DOC_KEY.CATALOGO, [APP_CONFIG.SHEETS.CATALOGO]);
}

function getExpedientesSheet_() {
  return getSheetByNames_(DOC_KEY.EXPEDIENTES, [APP_CONFIG.SHEETS.EXPEDIENTES], { allowCreate: true });
}

function getSesionesSheet_() {
  return getSheetByNames_(DOC_KEY.CONTROL, [APP_CONFIG.SHEETS.SESIONES], { allowCreate: true });
}

function getPapeleraSheet_() {
  return getSheetByNames_(DOC_KEY.COBRANZA, [APP_CONFIG.SHEETS.PAPELERA], { allowCreate: true });
}

function getNotificacionesSheet_() {
  return getSheetByNames_(DOC_KEY.CONTROL, [APP_CONFIG.SHEETS.NOTIFICACIONES], { allowCreate: true });
}

function setupInitialStructure() {
  ensureHeaders_(getCobranzaSheet_(), CANONICAL_HEADERS.COBRANZA);
  ensureHeaders_(getUsuariosSheet_(), CANONICAL_HEADERS.USUARIOS);
  ensureHeaders_(getAuditoriaSheet_(), CANONICAL_HEADERS.AUDITORIA);
  ensureHeaders_(getSesionesSheet_(), CANONICAL_HEADERS.SESIONES);
  ensureHeaders_(getPapeleraSheet_(), CANONICAL_HEADERS.PAPELERA);
  ensureHeaders_(getNotificacionesSheet_(), CANONICAL_HEADERS.NOTIFICACIONES);
  return 'Estructura mínima validada.';
}

function ensureHeaders_(sheet, headers) {
  if (areHeadersEnsured_(sheet)) return;
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    clearHeadersCache_(sheet);
    markHeadersEnsured_(sheet);
    return;
  }
  const current = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getDisplayValues()[0].map(String);
  if (!current.some(x => x.trim())) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    clearHeadersCache_(sheet);
  }
  markHeadersEnsured_(sheet);
}
