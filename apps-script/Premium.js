/**
 * ============================================================
 * PREMIUM.GS — Extensiones v2.0 (aditivas)
 * Nada de este archivo reemplaza lógica existente: agrega
 * capacidades de seguridad, diagnóstico y observabilidad que
 * el resto de módulos puede usar de forma opcional.
 * ============================================================
 */

const APP_PREMIUM = {
  VERSION: '2.0.0-PREMIUM',

  SECURITY: {
    // Bloqueo temporal por intentos fallidos de acceso.
    MAX_LOGIN_ATTEMPTS: 5,
    LOCK_MINUTES: 10,
    ATTEMPT_WINDOW_MINUTES: 15,
    // Reglas mínimas para cambio de contraseña.
    MIN_PASSWORD_LENGTH: 8,
    REQUIRE_MIXED_CASE: true,
    REQUIRE_NUMBER: true
  },

  BRAND: {
    PRIMARY: '#00553b',
    ACCENT: '#19c37d',
    CURRENCY_PREFIX: 'L ',
    LOCALE: 'es-HN'
  },

  DASHBOARD: {
    TOP_N: 12,
    TREND_DAYS: 14
  }
};

/* ==================== Anti fuerza bruta ==================== */

function loginAttemptsKey_(identifier) {
  return 'LOGIN_ATTEMPTS_' + normalizeUpper_(identifier).replace(/[^A-Z0-9@._-]/g, '');
}

/**
 * Devuelve { blocked:boolean, remainingMinutes:number, attempts:number }.
 * Se apoya en CacheService: expira solo, sin escrituras en hojas.
 */
function checkLoginThrottle_(identifier) {
  const state = cacheGetJson_(loginAttemptsKey_(identifier)) || { attempts: 0, lockedUntil: 0 };
  const now = Date.now();
  if (state.lockedUntil && now < state.lockedUntil) {
    return {
      blocked: true,
      attempts: state.attempts,
      remainingMinutes: Math.max(1, Math.ceil((state.lockedUntil - now) / 60000))
    };
  }
  return { blocked: false, attempts: state.attempts || 0, remainingMinutes: 0 };
}

function registerFailedLogin_(identifier) {
  const key = loginAttemptsKey_(identifier);
  const state = cacheGetJson_(key) || { attempts: 0, lockedUntil: 0 };
  state.attempts = Number(state.attempts || 0) + 1;
  if (state.attempts >= APP_PREMIUM.SECURITY.MAX_LOGIN_ATTEMPTS) {
    state.lockedUntil = Date.now() + APP_PREMIUM.SECURITY.LOCK_MINUTES * 60000;
  }
  cachePutJson_(key, state, APP_PREMIUM.SECURITY.ATTEMPT_WINDOW_MINUTES * 60);
  return state;
}

function clearLoginAttempts_(identifier) {
  cacheRemove_(loginAttemptsKey_(identifier));
}

/* ==================== Política de contraseñas ==================== */

function validatePasswordPolicy_(password) {
  const p = String(password || '');
  const s = APP_PREMIUM.SECURITY;
  if (p.length < s.MIN_PASSWORD_LENGTH) {
    return { ok: false, message: 'La contraseña debe tener al menos ' + s.MIN_PASSWORD_LENGTH + ' caracteres.' };
  }
  if (s.REQUIRE_MIXED_CASE && !(/[a-z]/.test(p) && /[A-Z]/.test(p))) {
    return { ok: false, message: 'La contraseña debe combinar mayúsculas y minúsculas.' };
  }
  if (s.REQUIRE_NUMBER && !/\d/.test(p)) {
    return { ok: false, message: 'La contraseña debe incluir al menos un número.' };
  }
  return { ok: true, message: 'Contraseña válida.' };
}

/** Hash SHA-256 disponible para una futura migración de credenciales. */
function hashPassword_(password, salt) {
  const raw = String(salt || 'Institución demo_GM') + '::' + String(password || '');
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

/* ==================== Diagnóstico / salud del módulo ==================== */

/**
 * Verifica accesos a documentos y pestañas críticas.
 * Ejecutar manualmente desde el editor de Apps Script.
 */
function healthCheck() {
  const checks = [];
  const probe = function (label, fn) {
    try { fn(); checks.push({ recurso: label, estado: 'OK', detalle: '' }); }
    catch (e) { checks.push({ recurso: label, estado: 'ERROR', detalle: e.message }); }
  };

  probe('Cartera de Morosidad', getCarteraSheet_);
  probe('Histórico de Pagos', getPagosSheet_);
  probe('Histórico de Cobranza', getCobranzaSheet_);
  probe('Usuarios', getUsuariosSheet_);
  probe('Auditoría', getAuditoriaSheet_);
  probe('Catálogo', getCatalogoSheet_);
  probe('Sesiones', getSesionesSheet_);
  probe('Notificaciones', getNotificacionesSheet_);
  probe('Carpeta de Evidencias', function () {
    DriveApp.getFolderById(APP_CONFIG.DRIVE.EVIDENCIAS_ROOT_FOLDER_ID).getName();
  });

  Logger.log(JSON.stringify(checks, null, 2));
  return { version: APP_PREMIUM.VERSION, generado: formatDateTime_(new Date()), checks: checks };
}

/** Información de versión para soporte y trazabilidad. */
function getPremiumInfo() {
  return successResponse_({
    version: APP_PREMIUM.VERSION,
    app: APP_CONFIG.APP_NAME,
    modulo: APP_CONFIG.MODULE_NAME,
    ambiente: APP_CONFIG.ENVIRONMENT,
    zonaHoraria: APP_CONFIG.TIMEZONE,
    marca: APP_PREMIUM.BRAND
  }, 'Información de versión.');
}
