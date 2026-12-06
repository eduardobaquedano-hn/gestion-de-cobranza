function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  t.appName = APP_CONFIG.APP_NAME;
  t.moduleName = APP_CONFIG.MODULE_NAME;
  t.companyName = APP_CONFIG.COMPANY_NAME;
  return t.evaluate()
    .setTitle(APP_CONFIG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function include(filename) { return HtmlService.createHtmlOutputFromFile(filename).getContent(); }
function getAppBootstrapData() {
  try {
    return successResponse_({
      appName: APP_CONFIG.APP_NAME,
      moduleName: APP_CONFIG.MODULE_NAME,
      companyName: APP_CONFIG.COMPANY_NAME,
      environment: APP_CONFIG.ENVIRONMENT,
      themeDefault: APP_CONFIG.UI.DEFAULT_THEME,
      itemsPerPage: APP_CONFIG.UI.ITEMS_PER_PAGE,
      roles: APP_CONFIG.ROLES
    }, 'Bootstrap cargado');
  } catch (e) { return errorResponse_('No se pudo cargar bootstrap', e.message); }
}
