// Run from the Apps Script editor in a new, private test project.
function createFictionalWorkspace_() {
  const props = PropertiesService.getScriptProperties();
  const specs = [
    ['CARTERA_MOROSIDAD', 'Cartera de Morosidad', [
      ['RMC','NOMBRE CONTRIBUYENTE','COLONIA','DEUDA TOTAL'],
      ['FIC-01','Taller Cedro ficticio','Sector Demo',1845],
      ['FIC-02','Mercado Loma ficticio','Sector Demo',3500]]],
    ['HISTORICO_PAGOS','Hoja1', [
      ['RMC','FECHA DE PAGO','MONTO PAGADO','RECIBO'],
      ['FIC-01','09/04/2025',240,'DEMO-01']]],
    ['HISTORICO_COBRANZA','Histórico de Cobranza',[CANONICAL_HEADERS.COBRANZA]],
    ['CONTROL_USUARIOS','Usuarios',[CANONICAL_HEADERS.USUARIOS]],
    ['CATALOGO','Catálogo',[
      ['TIPO DE COBRANZA','ESTADO','RESULTADO'],['Campo','Realizada','Sin respuesta'],
      ['Digital','Realizada','Contacto realizado']]],
    ['HISTORICO_EXPEDIENTES','Histórico de Expedientes',[
      CANONICAL_HEADERS.EXPEDIENTES,
      CANONICAL_HEADERS.EXPEDIENTES.map(key=>({'RMC':'FIC-01','NOMBRE CONTRIBUYENTE':'Taller Cedro ficticio','ESTADO':'Activo'}[key]||''))]]
  ];
  const lock=LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    for (const [key,title,values] of specs) {
      if (props.getProperty(key)) continue;
      const book=SpreadsheetApp.create('Demo ficticia · '+title);
      const sheet=book.getSheets()[0].setName(title);
      sheet.getRange(1,1,values.length,values[0].length).setValues(values);
      props.setProperty(key,book.getId());
    }
    if (!props.getProperty('EVIDENCIAS_ROOT_FOLDER_ID')) {
      const folder=DriveApp.createFolder('Demo ficticia · Evidencias');
      props.setProperty('EVIDENCIAS_ROOT_FOLDER_ID',folder.getId());
    }
  } finally { lock.releaseLock(); }
}
