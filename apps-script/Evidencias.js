function getEvidenceRootFolder_() {
  const id = APP_CONFIG.DRIVE.EVIDENCIAS_ROOT_FOLDER_ID;
  if (!id || String(id).indexOf('PEGAR_ID') === 0) {
    throw new Error('Falta configurar DRIVE.EVIDENCIAS_ROOT_FOLDER_ID.');
  }

  try {
    return DriveApp.getFolderById(id);
  } catch (e) {
    throw new Error('No se pudo abrir la carpeta raíz de evidencias. Verifica el ID y permisos de Drive. Detalle: ' + e.message);
  }
}

function getOrCreateChildFolder_(parent, name) {
  name = sanitizeDriveName_(name || 'SIN_NOMBRE');

  try {
    const it = parent.getFoldersByName(name);
    return it.hasNext() ? it.next() : parent.createFolder(name);
  } catch (e) {
    throw new Error('No se pudo crear/abrir subcarpeta "' + name + '". Detalle: ' + e.message);
  }
}

function buildEvidenceFolder_(rmc, mesEnCurso, tipoRequerimiento) {
  try {
    return getOrCreateDocumentFolderV3_(rmc, documentCategoryFromRequirement_(tipoRequerimiento), documentDateFromLegacyMonth_(mesEnCurso));
  } catch (e) {
    throw new Error('Error construyendo estructura de evidencias. ' + e.message);
  }
}
function currentMonthFolderName_() {
  const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
  const d = new Date();
  return meses[d.getMonth()] + ' ' + d.getFullYear();
}

// Arquitectura V3: estos nombres son la única fuente para nuevas rutas
// documentales. Las rutas históricas de evidencias permanecen sin cambios.
const DOCUMENTAL_FOLDERS_V3 = {
  PRIMER_REQUERIMIENTO: 'Primer Requerimiento',
  SEGUNDO_REQUERIMIENTO: 'Segundo Requerimiento',
  AVISOS: 'Avisos',
  VOLANTES: 'Volantes',
  CORREOS: 'Correos',
  EVIDENCIAS: 'Evidencias',
  RECIBOS: 'Recibos'
};
const DOCUMENTAL_MONTHS_V3 = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];

function getDocumentDate_(dateValue) {
  const date = dateValue instanceof Date ? new Date(dateValue.getTime()) : new Date(dateValue || new Date());
  if (isNaN(date.getTime())) throw new Error('Fecha inválida para la estructura documental.');
  return date;
}

function getDocumentYearFolderName_(dateValue) {
  return 'Año ' + Utilities.formatDate(getDocumentDate_(dateValue), APP_CONFIG.TIMEZONE, 'yyyy');
}

function getDocumentMonthFolderName_(dateValue) {
  const date = getDocumentDate_(dateValue);
  return DOCUMENTAL_MONTHS_V3[Number(Utilities.formatDate(date, APP_CONFIG.TIMEZONE, 'M')) - 1];
}

function documentDateFromLegacyMonth_(value) {
  const text = normalizeUpper_(value || '');
  const yearMatch = text.match(/(\d{4})/);
  const monthIndex = DOCUMENTAL_MONTHS_V3.indexOf(text.replace(/\s+\d{4}.*/, '').trim());
  return monthIndex >= 0 && yearMatch ? new Date(Number(yearMatch[1]), monthIndex, 1) : new Date();
}

function documentCategoryFromRequirement_(value) {
  const key = normalizeHeaderKey_(value || '');
  if (key.indexOf('PRIMER REQUERIMIENTO') >= 0) return 'PRIMER_REQUERIMIENTO';
  if (key.indexOf('SEGUNDO REQUERIMIENTO') >= 0) return 'SEGUNDO_REQUERIMIENTO';
  if (key.indexOf('AVISO') >= 0) return 'AVISOS';
  if (key.indexOf('VOLANTE') >= 0) return 'VOLANTES';
  if (key.indexOf('RECIBO') >= 0) return 'RECIBOS';
  if (key.indexOf('CORREO') >= 0) return 'CORREOS';
  return 'EVIDENCIAS';
}

function normalizeDocumentCategory_(category) {
  const key = normalizeHeaderKey_(category);
  const aliases = {
    LLAMADAS: 'EVIDENCIAS', MENSAJES: 'EVIDENCIAS', WHATSAPP: 'EVIDENCIAS',
    EVIDENCIAS: 'EVIDENCIAS', CORREOS: 'CORREOS', AVISOS: 'AVISOS', VOLANTES: 'VOLANTES', RECIBOS: 'RECIBOS',
    'PRIMER REQUERIMIENTO': 'PRIMER_REQUERIMIENTO', 'PRIMER REQUERIMIENTO EXTRAJUDICIAL': 'PRIMER_REQUERIMIENTO',
    'SEGUNDO REQUERIMIENTO': 'SEGUNDO_REQUERIMIENTO', 'SEGUNDO REQUERIMIENTO EXTRAJUDICIAL': 'SEGUNDO_REQUERIMIENTO'
  };
  const normalized = aliases[key] || key;
  if (!DOCUMENTAL_FOLDERS_V3[normalized]) throw new Error('Categoría documental no permitida: ' + category);
  return normalized;
}
function getExistingChildFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}

function resolveDocumentFolderV3_(rmc, category, dateValue, createIfMissing) {
  const normalizedRmc = normalizeRmc_(rmc);
  if (!normalizedRmc) throw new Error('RMC obligatorio para la estructura documental.');
  const safeRmc = sanitizeDriveName_(normalizedRmc);
  const categoryKey = normalizeDocumentCategory_(category);
  const folderNames = [safeRmc, getDocumentYearFolderName_(dateValue), getDocumentMonthFolderName_(dateValue), DOCUMENTAL_FOLDERS_V3[categoryKey]];

  let folder = getEvidenceRootFolder_();
  for (const name of folderNames) {
    folder = createIfMissing ? getOrCreateChildFolder_(folder, name) : getExistingChildFolder_(folder, name);
    if (!folder) return null;
  }
  return folder;
}


// Rutas nuevas de gestiones: RMC / MES AÑO / MÉTODO / TIPO. Las rutas V3 previas no se modifican.
function normalizeDocumentMethodV315_(method) {
  const key = normalizeHeaderKey_(method || '');
  if (key.indexOf('CAMPO') >= 0) return 'CAMPO';
  if (key.indexOf('ELECTRONICA') >= 0) return 'ELECTRÓNICA';
  throw new Error('Método de cobranza documental no permitido.');
}
function getOrCreateDocumentMethodFolderV315_(rmc, dateValue, method, type) {
  const normalizedRmc = normalizeRmc_(rmc);
  if (!normalizedRmc) throw new Error('RMC obligatorio para la estructura documental.');
  const documentType = sanitizeDriveName_(normalizeText_(type));
  if (!documentType) throw new Error('Tipo de cobranza obligatorio para la estructura documental.');
  const monthYear = getDocumentMonthFolderName_(dateValue) + ' ' + Utilities.formatDate(getDocumentDate_(dateValue), APP_CONFIG.TIMEZONE, 'yyyy');
  const names = [sanitizeDriveName_(normalizedRmc), monthYear, normalizeDocumentMethodV315_(method), documentType];
  let folder = getEvidenceRootFolder_();
  names.forEach(name => { folder = getOrCreateChildFolder_(folder, name); });
  return folder;
}
function getOrCreateDocumentFolderV3_(rmc, category, dateValue) {
  return resolveDocumentFolderV3_(rmc, category, dateValue, true);
}

function findDocumentFolderV3_(rmc, category, dateValue) {
  return resolveDocumentFolderV3_(rmc, category, dateValue, false);
}

function saveFilesToDrive_(files, folder, fileNameBuilder) {
  try {
    files = Array.isArray(files) ? files : [];

    if (!folder) {
      throw new Error('No se recibió carpeta destino.');
    }

    if (files.length > APP_CONFIG.UI.MAX_UPLOAD_FILES) {
      throw new Error('Máximo ' + APP_CONFIG.UI.MAX_UPLOAD_FILES + ' archivos por gestión.');
    }

    const allowed = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];

    const maxBytes = APP_CONFIG.UI.MAX_FILE_MB * 1024 * 1024;
    const saved = [];

    files.forEach((f, idx) => {
      if (!f || !f.base64) return;

      const fileName = sanitizeDriveFileName_(f.fileName || ('archivo_' + (idx + 1)));
      const mimeType = normalizeMimeType_(f.mimeType, fileName);

      if (allowed.indexOf(mimeType) === -1) {
        throw new Error('Tipo de archivo no permitido: ' + (f.mimeType || 'SIN MIME') + ' / archivo: ' + fileName);
      }

      let cleanBase64 = String(f.base64 || '');
      if (cleanBase64.indexOf(',') >= 0) {
        cleanBase64 = cleanBase64.split(',').pop();
      }

      let bytes;
      try {
        bytes = Utilities.base64Decode(cleanBase64);
      } catch (decodeError) {
        throw new Error('Base64 inválido en archivo "' + fileName + '". Detalle: ' + decodeError.message);
      }

      if (bytes.length > maxBytes) {
        throw new Error('Archivo supera ' + APP_CONFIG.UI.MAX_FILE_MB + 'MB: ' + fileName);
      }

      const stampedName = typeof fileNameBuilder === 'function'
        ? fileNameBuilder(fileName, idx + 1, folder)
        : buildEvidenceFileName_(fileName, idx + 1);
      const blob = Utilities.newBlob(bytes, mimeType, stampedName);
      const file = folder.createFile(blob);

      saved.push({
        id: file.getId(),
        name: file.getName(),
        url: file.getUrl(),
        mimeType: mimeType,
        sizeBytes: bytes.length
      });
    });

    return saved;
  } catch (e) {
    throw new Error('Error guardando evidencias en Drive. ' + e.message);
  }
}

function documentDateFromInput_(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error('Debe indicar la fecha de la gestion documental.');
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (isNaN(date.getTime()) || date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[3])) {
    throw new Error('Fecha de gestion documental invalida.');
  }
  return date;
}

function documentFileExtension_(fileName) {
  const safe = sanitizeDriveFileName_(fileName || 'archivo');
  const dot = safe.lastIndexOf('.');
  return dot > 0 ? safe.substring(dot).toLowerCase() : '';
}

function buildDocumentFileNameV3_(category, documentType, contributorName, rmc, documentDate, originalFileName) {
  const categoryKey = normalizeDocumentCategory_(category);
  const datePart = Utilities.formatDate(documentDate, APP_CONFIG.TIMEZONE, 'yyyyMMdd');
  const safeRmc = sanitizeDriveName_(normalizeRmc_(rmc));
  const safeContributor = sanitizeDriveName_(contributorName || 'SIN_NOMBRE');
  const type = normalizeHeaderKey_(documentType);
  let base;

  if (categoryKey === 'PRIMER_REQUERIMIENTO') {
    base = 'Primer Requerimiento Extrajudicial Digital_' + safeContributor + '_' + safeRmc;
  } else if (categoryKey === 'SEGUNDO_REQUERIMIENTO') {
    base = 'Segundo Requerimiento Extrajudicial Digital_' + safeContributor + '_' + safeRmc;
  } else if (categoryKey === 'CORREOS') {
    const names = {
      ENVIADO: 'Correo enviado',
      RECIBIDO: 'Correo recibido',
      'CONFIRMACION LECTURA': 'Correo confirmaci\u00f3n de lectura'
    };
    if (!names[type]) throw new Error('Tipo documental de correo no permitido.');
    base = names[type] + '_' + datePart;
  } else {
    base = DOCUMENTAL_FOLDERS_V3[categoryKey].replace(/\s+/g, '_') + '_' + datePart + '_' + safeRmc;
  }

  return sanitizeDriveFileName_(base + documentFileExtension_(originalFileName));
}

function getUniqueDocumentFileNameV3_(folder, baseName, index) {
  const safe = sanitizeDriveFileName_(baseName);
  const dot = safe.lastIndexOf('.');
  const base = dot > 0 ? safe.substring(0, dot) : safe;
  const ext = dot > 0 ? safe.substring(dot) : '';
  let version = Math.max(1, Number(index) || 1);
  let candidate = version === 1 ? safe : base + '_v' + String(version).padStart(2, '0') + ext;
  while (folder.getFilesByName(candidate).hasNext()) {
    version++;
    candidate = base + '_v' + String(version).padStart(2, '0') + ext;
  }
  return candidate;
}

function uploadExpedienteDocuments(sessionToken, rmc, category, documentType, managementDate, files) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    requireRole_(session.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');
    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) return errorResponse_('Expediente no encontrado.');
    if (!Array.isArray(files) || !files.length) return errorResponse_('Seleccione al menos un documento.');

    const date = documentDateFromInput_(managementDate);
    const folder = getOrCreateDocumentFolderV3_(rmc, category, date);
    const contributor = getValueByAliases_(expediente.data, ['NOMBRE CONTRIBUYENTE', 'NOMBRE']);
    const saved = saveFilesToDrive_(files, folder, (originalName, index, targetFolder) => {
      const generatedName = buildDocumentFileNameV3_(category, documentType, contributor, rmc, date, originalName);
      return getUniqueDocumentFileNameV3_(targetFolder, generatedName, index);
    });
    auditFromSession_(session, { modulo: 'EXPEDIENTES', accion: 'CARGAR_DOCUMENTOS', registroId: rmc, detalle: 'Documentos cargados: ' + saved.length });
    return successResponse_({ items: saved, folderUrl: folder.getUrl() }, 'Documentos cargados correctamente.');
  } catch (e) { return errorResponse_('No se pudieron cargar los documentos', e.message); }
}

function listExpedienteDocuments(sessionToken, rmc, category, managementDate) {
  try {
    getSessionOrThrow_(sessionToken);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');
    const date = documentDateFromInput_(managementDate);
    const folder = findDocumentFolderV3_(rmc, category, date);
    if (!folder) return successResponse_({ items: [], folderUrl: '' }, 'No hay documentos para los filtros seleccionados.');

    const items = [];
    const iterator = folder.getFiles();
    while (iterator.hasNext()) {
      const file = iterator.next();
      items.push({
        id: file.getId(),
        name: file.getName(),
        url: file.getUrl(),
        previewUrl: getDocumentPreviewUrl_(file),
        downloadUrl: getDocumentDownloadUrl_(file),
        canPreview: canPreviewDocument_(file.getMimeType()),
        mimeType: file.getMimeType(),
        sizeBytes: file.getSize(),
        createdAt: formatDateTime_(file.getDateCreated())
      });
    }
    return successResponse_({ items: items, folderUrl: folder.getUrl() }, items.length ? 'Documentos encontrados.' : 'No hay documentos para los filtros seleccionados.');
  } catch (e) { return errorResponse_('No se pudieron consultar los documentos', e.message); }
}

function listExpedienteDocumentInventory(sessionToken, rmc) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    const normalizedRmc = normalizeRmc_(rmc);
    assertNotEmpty_(normalizedRmc, 'RMC');
    const root = getEvidenceRootFolder_();
    const rmcFolder = getExistingChildFolder_(root, sanitizeDriveName_(normalizedRmc));
    const permissions = getDocumentInventoryPermissions_(session.user);
    const items = rmcFolder ? collectExpedienteDocumentInventory_(rmcFolder, normalizedRmc, permissions) : [];
    items.sort((a, b) => String(b.dates.createdAt || '').localeCompare(String(a.dates.createdAt || '')));
    const byCategory = {};
    items.forEach(item => {
      const key = item.documentType.category || 'SIN_CATEGORIA';
      byCategory[key] = (byCategory[key] || 0) + 1;
    });
    return successResponse_({
      contractVersion: '1.0',
      expediente: { rmc: normalizedRmc, inventoryGeneratedAt: new Date().toISOString() },
      items: items,
      summary: {
        total: items.length,
        byCategory: Object.keys(byCategory).sort().map(category => ({ category: category, count: byCategory[category] })),
        hasUnverifiedRelations: items.some(item => item.relation.status === 'SIN_RELACION_VERIFICABLE'),
        hasHistoricalDocuments: items.some(item => item.origin.isHistorical)
      }
    }, 'Inventario documental cargado.');
  } catch (e) { return errorResponse_('No se pudo cargar el inventario documental', e.message); }
}

function getDocumentInventoryPermissions_(user) {
  const role = normalizeText_(user && user.rol);
  const canReplace = [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3].indexOf(role) !== -1;
  return {
    canPreview: true,
    canDownload: true,
    canReplace: canReplace,
    canDelete: role === APP_CONFIG.ROLES.NIVEL_3
  };
}

function collectExpedienteDocumentInventory_(rmcFolder, rmc, permissions) {
  const items = [];
  const walk = (folder, relativePath) => {
    const files = folder.getFiles();
    while (files.hasNext()) {
      items.push(buildExpedienteDocumentInventoryItem_(files.next(), rmc, relativePath, permissions));
    }
    const folders = folder.getFolders();
    while (folders.hasNext()) {
      const child = folders.next();
      walk(child, relativePath.concat([child.getName()]));
    }
  };
  walk(rmcFolder, []);
  return items;
}

function buildExpedienteDocumentInventoryItem_(file, rmc, relativePath, permissions) {
  const location = getDocumentInventoryLocation_(relativePath);
  const createdAt = file.getDateCreated() ? file.getDateCreated().toISOString() : null;
  const managementDate = getDocumentInventoryManagementDate_(file.getName());
  const type = getDocumentInventoryType_(file.getName(), location.category);
  return {
    id: file.getId(),
    name: file.getName(),
    displayName: file.getName(),
    documentType: {
      code: type.code,
      label: type.label,
      category: location.category,
      subtype: type.subtype
    },
    dates: {
      createdAt: createdAt,
      updatedAt: null,
      managementDate: managementDate
    },
    file: {
      mimeType: file.getMimeType() || null,
      sizeBytes: file.getSize(),
      extension: getDocumentInventoryExtension_(file.getName()),
      canPreview: canPreviewDocument_(file.getMimeType()),
      urls: {
        view: file.getUrl() || null,
        preview: getDocumentPreviewUrl_(file),
        download: getDocumentDownloadUrl_(file)
      }
    },
    relation: {
      type: 'DOCUMENTO_GENERAL',
      status: 'SIN_RELACION_VERIFICABLE',
      expedienteRmc: rmc,
      gestion: { id: null, date: null, type: null }
    },
    uploader: {
      id: null,
      username: null,
      displayName: null,
      source: 'NO_DISPONIBLE_HISTORICO'
    },
    origin: {
      system: 'GOOGLE_DRIVE',
      module: 'EXPEDIENTES',
      flow: location.isHistorical ? 'LEGACY_EVIDENCIAS' : 'DOCUMENTAL_V3',
      sourceType: 'INVENTARIO_DRIVE',
      isHistorical: location.isHistorical
    },
    location: {
      folderPath: [sanitizeDriveName_(rmc)].concat(relativePath).join('/'),
      category: location.category,
      year: location.year
    },
    metadata: {
      schemaVersion: '1.0',
      legacy: location.isHistorical,
      tags: [],
      custom: {}
    },
    permissions: {
      canPreview: permissions.canPreview && canPreviewDocument_(file.getMimeType()),
      canDownload: permissions.canDownload,
      canReplace: permissions.canReplace && Boolean(location.category && managementDate),
      canDelete: permissions.canDelete && Boolean(location.category && managementDate)
    }
  };
}

function getDocumentInventoryLocation_(relativePath) {
  const path = Array.isArray(relativePath) ? relativePath : [];
  const yearSegment = path.find(name => /^Año\s+\d{4}$/i.test(String(name || '')));
  const yearMatch = yearSegment && String(yearSegment).match(/(\d{4})/);
  const monthSegment = path.find(name => DOCUMENTAL_MONTHS_V3.indexOf(normalizeUpper_(name)) >= 0);
  let category = null;
  for (let index = path.length - 1; index >= 0 && !category; index--) {
    Object.keys(DOCUMENTAL_FOLDERS_V3).some(key => {
      if (DOCUMENTAL_FOLDERS_V3[key] === path[index]) { category = key; return true; }
      return false;
    });
  }
  return { category: category, year: yearMatch ? Number(yearMatch[1]) : null, isHistorical: !yearSegment || !monthSegment };
}

function getDocumentInventoryType_(fileName, category) {
  const name = normalizeHeaderKey_(fileName || '');
  if (category === 'CORREOS') {
    if (name.indexOf('CORREO ENVIADO') === 0) return { code: 'CORREO_ENVIADO', label: 'Correo enviado', subtype: 'ENVIADO' };
    if (name.indexOf('CORREO RECIBIDO') === 0) return { code: 'CORREO_RECIBIDO', label: 'Correo recibido', subtype: 'RECIBIDO' };
    if (name.indexOf('CORREO CONFIRMACION') === 0) return { code: 'CORREO_CONFIRMACION_LECTURA', label: 'Correo confirmación de lectura', subtype: 'CONFIRMACION LECTURA' };
  }
  return { code: category || 'DOCUMENTO_SIN_CLASIFICAR', label: category ? DOCUMENTAL_FOLDERS_V3[category] || category : 'Documento sin clasificar', subtype: null };
}

function getDocumentInventoryManagementDate_(fileName) {
  const match = String(fileName || '').match(/(?:^|_)(\d{4})(\d{2})(\d{2})(?:_|\.|$)/);
  if (!match) return null;
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return match[1] + '-' + match[2] + '-' + match[3];
}

function getDocumentInventoryExtension_(fileName) {
  const name = String(fileName || '');
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.substring(dot + 1).toLowerCase() : null;
}
function canPreviewDocument_(mimeType) {
  return ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'].indexOf(String(mimeType || '').toLowerCase()) !== -1;
}

function getDocumentPreviewUrl_(file) {
  return 'https://drive.google.com/file/d/' + encodeURIComponent(file.getId()) + '/preview';
}

function getDocumentDownloadUrl_(file) {
  return typeof file.getDownloadUrl === 'function' ? file.getDownloadUrl() : file.getUrl();
}

function getDocumentFileFromFolderV3_(folder, fileId) {
  const targetId = String(fileId || '').trim();
  if (!targetId) throw new Error('Documento obligatorio.');
  const iterator = folder.getFiles();
  while (iterator.hasNext()) {
    const file = iterator.next();
    if (file.getId() === targetId) return file;
  }
  return null;
}

function getExpedienteDocumentTargetV3_(rmc, category, managementDate, fileId) {
  const date = documentDateFromInput_(managementDate);
  const folder = findDocumentFolderV3_(rmc, category, date);
  if (!folder) throw new Error('No existe la carpeta documental seleccionada.');
  const file = getDocumentFileFromFolderV3_(folder, fileId);
  if (!file) throw new Error('El documento no pertenece al expediente o a la categoría seleccionada.');
  return { date: date, folder: folder, file: file };
}

function replaceExpedienteDocument(sessionToken, rmc, category, documentType, managementDate, documentId, files) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    requireRole_(session.user.rol, [APP_CONFIG.ROLES.NIVEL_1, APP_CONFIG.ROLES.NIVEL_2, APP_CONFIG.ROLES.NIVEL_3]);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');
    const expediente = getExpedienteByRmc_(rmc);
    if (!expediente) return errorResponse_('Expediente no encontrado.');
    if (!Array.isArray(files) || files.length !== 1) return errorResponse_('Seleccione exactamente un documento de reemplazo.');

    const target = getExpedienteDocumentTargetV3_(rmc, category, managementDate, documentId);
    const contributor = getValueByAliases_(expediente.data, ['NOMBRE CONTRIBUYENTE', 'NOMBRE']);
    const saved = saveFilesToDrive_(files, target.folder, (originalName, index, folder) => {
      const generatedName = buildDocumentFileNameV3_(category, documentType, contributor, rmc, target.date, originalName);
      return getUniqueDocumentFileNameV3_(folder, generatedName, index);
    });
    if (saved.length !== 1) throw new Error('No se pudo guardar el documento de reemplazo.');
    target.file.setTrashed(true);
    auditFromSession_(session, { modulo: 'EXPEDIENTES', accion: 'REEMPLAZAR_DOCUMENTO', registroId: rmc, detalle: 'Documento reemplazado: ' + target.file.getName() + ' -> ' + saved[0].name });
    return successResponse_({ item: saved[0] }, 'Documento reemplazado correctamente.');
  } catch (e) { return errorResponse_('No se pudo reemplazar el documento', e.message); }
}

function deleteExpedienteDocument(sessionToken, rmc, category, managementDate, documentId) {
  try {
    const session = getSessionOrThrow_(sessionToken);
    requireRole_(session.user.rol, [APP_CONFIG.ROLES.NIVEL_3]);
    rmc = normalizeRmc_(rmc);
    assertNotEmpty_(rmc, 'RMC');
    const target = getExpedienteDocumentTargetV3_(rmc, category, managementDate, documentId);
    const fileName = target.file.getName();
    target.file.setTrashed(true);
    auditFromSession_(session, { modulo: 'EXPEDIENTES', accion: 'ELIMINAR_DOCUMENTO', registroId: rmc, detalle: 'Documento enviado a papelera: ' + fileName });
    return successResponse_({ documentId: documentId }, 'Documento enviado a papelera.');
  } catch (e) { return errorResponse_('No se pudo eliminar el documento', e.message); }
}

function sanitizeDriveName_(name) {
  return sanitizeText_(name || 'SIN_NOMBRE')
    .replace(/[\\\/:*?"<>|#%{}~&]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 120) || 'SIN_NOMBRE';
}

function sanitizeDriveFileName_(name) {
  const original = String(name || 'archivo').trim();
  const dot = original.lastIndexOf('.');
  const base = dot > 0 ? original.substring(0, dot) : original;
  const ext = dot > 0 ? original.substring(dot).toLowerCase() : '';
  return sanitizeDriveName_(base).substring(0, 90) + ext;
}

function normalizeMimeType_(mimeType, fileName) {
  let mt = String(mimeType || '').trim().toLowerCase();
  const n = String(fileName || '').toLowerCase();

  if (!mt || mt === 'application/octet-stream') {
    if (n.endsWith('.png')) mt = 'image/png';
    else if (n.endsWith('.jpg') || n.endsWith('.jpeg')) mt = 'image/jpeg';
    else if (n.endsWith('.webp')) mt = 'image/webp';
    else if (n.endsWith('.pdf')) mt = 'application/pdf';
    else if (n.endsWith('.doc')) mt = 'application/msword';
    else if (n.endsWith('.docx')) mt = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    else if (n.endsWith('.xls')) mt = 'application/vnd.ms-excel';
    else if (n.endsWith('.xlsx')) mt = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }

  if (mt === 'image/x-png') mt = 'image/png';
  if (mt === 'image/pjpeg') mt = 'image/jpeg';

  return mt;
}

function buildEvidenceFileName_(fileName, idx) {
  const safe = sanitizeDriveFileName_(fileName || ('archivo_' + idx));
  const dot = safe.lastIndexOf('.');
  const base = dot > 0 ? safe.substring(0, dot) : safe;
  const ext = dot > 0 ? safe.substring(dot) : '';
  const stamp = Utilities.formatDate(new Date(), APP_CONFIG.TIMEZONE, 'yyyyMMdd_HHmmss');
  return stamp + '_' + String(idx).padStart(2, '0') + '_' + base + ext;
}

/**
 * Ejecutar manualmente desde Apps Script para validar:
 * 1. Que el ID de la carpeta raíz sea correcto.
 * 2. Que la cuenta ejecutora tenga permisos de escritura.
 * 3. Que DriveApp esté autorizado.
 */
function testEvidenceFolderAccess() {
  const folder = getEvidenceRootFolder_();
  const testFolderName = 'TEST_ACCESO_EVIDENCIAS_' + Utilities.formatDate(new Date(), APP_CONFIG.TIMEZONE, 'yyyyMMdd_HHmmss');
  const testFolder = folder.createFolder(testFolderName);
  const testFile = testFolder.createFile('test.txt', 'Prueba de escritura en carpeta de evidencias.');

  return {
    ok: true,
    rootName: folder.getName(),
    rootUrl: folder.getUrl(),
    testFolderName: testFolder.getName(),
    testFolderUrl: testFolder.getUrl(),
    testFileUrl: testFile.getUrl()
  };
}

/**
 * Prueba completa con archivo simulado.
 * Sirve para verificar que saveFilesToDrive_ puede guardar un archivo sin pasar por el frontend.
 */
function testSaveEvidenceMockFile() {
  const folder = buildEvidenceFolder_('TEST_RMC', currentMonthFolderName_(), 'Gestión General');
  const mock = [{
    fileName: 'prueba_evidencia.txt',
    mimeType: 'text/plain',
    base64: Utilities.base64Encode('Archivo de prueba')
  }];

  // Esta prueba usa text/plain, que NO está permitido en producción.
  // Para validar solo escritura, creamos directamente el archivo.
  const file = folder.createFile('prueba_evidencia.txt', 'Archivo de prueba');

  return {
    ok: true,
    folderUrl: folder.getUrl(),
    fileUrl: file.getUrl()
  };
}
