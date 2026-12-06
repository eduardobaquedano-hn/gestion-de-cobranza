function requireRole_(role, allowed) {
  const r = normalizeUpper_(role);
  const ok = (allowed || []).map(normalizeUpper_).includes(r);
  if (!ok) throw new Error('No tiene permisos para esta acción.');
}
function canAccessView_(role, view) {
  const menu = APP_CONFIG.MENU_BY_ROLE[role] || [];
  return menu.indexOf(view) !== -1;
}
function sanitizePayloadObject_(payload) {
  const out = {};
  Object.keys(payload || {}).forEach(k => {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    const v = payload[k];
    if (typeof v === 'string') out[k] = sanitizeLongText_(v);
    else out[k] = v;
  });
  return out;
}
function assertNotEmpty_(value, label) {
  if (!normalizeText_(value)) throw new Error('Campo obligatorio: ' + label);
}
function getSessionOrThrow_(token) {
  const res = validateSession(token);
  if (!res.ok) throw new Error(res.message);
  return res.data;
}
function getCurrentUserFromToken_(token) { return getSessionOrThrow_(token).user; }
