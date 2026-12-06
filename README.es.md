# Gestión de la mora municipal

[English](README.md)

**Plataforma para dar seguimiento a una cuenta en mora desde la consulta de cartera hasta la gestión de campo o digital, la revisión de pagos y el resguardo de evidencias.**

Desarrollé esta plataforma durante mi etapa como Director Técnico de Inversiones y Servicios Megaplatinum S. de R.L. (INSEMEP). En el Proyecto de Modernización Delegada, INSEMEP tenía a su cargo la gestión y recaudación de impuestos y tasas municipales de San Pedro Sula correspondientes a seis unidades operativas. Mi función combinaba dirección tecnológica y operativa, con un alcance comparable al de un CTO y un COO. En Gestión de la Mora, eso significó partir de los tres libros de Excel que me entregaron las jefaturas y diseñar el flujo de cobranza que la unidad utiliza hoy en su MVP.

## El problema que encontré

Cuando un gestor necesitaba retomar una cuenta, parte de la historia estaba en papel y parte en Excel. Para saber qué se había hecho en campo, si hubo un contacto digital o si aparecía un pago, el equipo dependía de cruces manuales y consultas en Power Query. Reconstruir una cuenta llevaba tiempo. También era difícil saber qué registro tomar como referencia cuando las bases no coincidían.

A partir de los campos de esos tres libros diseñé el expediente, definí cómo registrar una gestión y conecté ese trabajo diario con la cartera, los pagos y los indicadores de jefatura.

## Cómo quedó el trabajo de una cuenta

El RMC, el código con el que la unidad identifica al contribuyente, da continuidad al expediente. Antes de una visita, el gestor puede consultar las actuaciones anteriores. Al regresar, registra el resultado y conserva la evidencia correspondiente. Si otro compañero retoma la cuenta, puede revisar qué ocurrió y qué pago figura en el histórico. Para la jefatura, esas mismas actuaciones alimentan el dashboard.

Una distinción importante del diseño es que **una gestión realizada y un pago recibido son hechos diferentes**. Una visita cuenta como actividad del equipo. El pago se consulta en su propio registro. Mantener ambos historiales dentro del expediente permite interpretar los indicadores sin confundir contacto con recuperación de dinero.

![Dashboard de cobranza con una gestión de campo y un pago ficticio de 120 lempiras](docs/preview.png)

## Por qué lo construí en Google Apps Script

La empresa no tenía presupuesto para contratar un equipo de desarrollo, mantener servidores ni adquirir nuevas licencias. Elegí Apps Script porque permitía entregar una herramienta operativa con recursos que ya estaban disponibles. Google Sheets conserva los registros estructurados, Drive guarda los documentos y la aplicación presenta las funciones que corresponden a cada rol.

El resultado fue un cambio concreto en el trabajo de la unidad: la cartera, las gestiones y las evidencias empezaron a consultarse desde un mismo flujo. El MVP también dejó una base para una futura migración si la empresa aprueba presupuesto para una infraestructura de mayor capacidad.

## Prueba un expediente

Con Node.js 22 o posterior, ejecuta `node local.cjs` y abre la dirección que aparece en la consola. En Windows también puedes abrir `INICIAR.cmd`.

1. Pulsa **Ingresar** con los campos de prueba ya preparados.
2. Abre **Expedientes**, busca `FIC-01` y consulta **Gestiones** y **Pagos**. El ejemplo contiene una gestión de campo y un pago histórico de **L 120.00**.
3. Abre **Dashboard** y localiza ambos hechos en los indicadores de actividad y recuperación.

La edición local conserva las pantallas y funciones de servidor del producto y utiliza datos ficticios en memoria. En `apps-script/` se encuentra la aplicación para Google. Los permisos efectivos y la escritura de evidencias en Drive requieren una instalación de prueba.

**Desarrollo.** Diseñé el flujo de cobranza y desarrollé la plataforma con asistencia de Cursor. Las jefaturas aportaron los tres libros y sus campos de trabajo. La preparación de la edición de portafolio y las pruebas locales se realizaron con asistencia de Codex.

## Autoría y versión de portafolio

INSEMEP reconoció por escrito mi autoría y ejecución técnica de la plataforma y autorizó hacer referencia al proyecto y a mi participación en mi portafolio profesional, con el compromiso de resguardar la información confidencial, personal y operativa. [Consultar la constancia firmada](docs/constancia-autoria.pdf).

La versión publicada en este repositorio es una adaptación para portafolio del MVP original. Conserva código y flujos de la aplicación, con configuraciones e identificadores sustituidos y datos ficticios para la demostración. La constancia autoriza hacer referencia al proyecto y a mi participación; no expresa una autorización específica para publicar el código fuente.

<details>
<summary>Probar la integración con Google Sheets y Drive</summary>

Copia los archivos de `apps-script/` a un proyecto privado de Apps Script, conservando los nombres de los scripts, los HTML y el manifiesto. En un proyecto nuevo, ejecuta primero `createFictionalWorkspace_` y después, en otra ejecución, `setupInitialStructure`. En la pestaña **Usuarios** crea un usuario ficticio con rol `ADMINISTRADOR` y estado `ACTIVO`, según el esquema de Config.js. Usa una implementación de prueba con acceso **Solo yo**. El mecanismo heredado compara la contraseña con el valor de la hoja, por lo que esta configuración se reserva para pruebas privadas.

Se verificaron en Edge las once secciones del administrador, la consulta del expediente y la gráfica. La escritura de evidencias y los permisos efectivos de Drive requieren una prueba en Google.

</details>
