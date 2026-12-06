# Municipal arrears case management

[Español](README.es.md)

**A case management application for following an overdue municipal account through field visits, digital contact, payment history and supporting documents.**

I developed this platform while serving as Technical Director at Inversiones y Servicios Megaplatinum S. de R.L. (INSEMEP). Under the Proyecto de Modernización Delegada, INSEMEP managed and collected municipal taxes and fees for six operating units in San Pedro Sula. My role combined technology and operations leadership, with responsibilities comparable to those of a CTO and a COO. For the arrears management unit, that meant taking the three Excel workbooks its managers gave me and designing the collections workflow the unit uses in its MVP today.

## Where the project started

A collector picking up an account had to reconstruct its history. Field notes lived on paper, other activity lived in Excel, and staff used manual checks and Power Query to match records. Finding out whether someone had contacted a taxpayer or whether a payment had appeared meant consulting several sources. When those sources disagreed, staff also had to decide which record to trust.

I used the fields in those three workbooks to design the case file, define how collectors would record an interaction, and connect their daily work to the portfolio, payment records and management dashboard.

## Following an account

The case file follows the RMC, the taxpayer identifier the team already used. Before a visit, a collector can review previous activity. After the visit, they record the outcome and retain the supporting evidence. A colleague taking over the account can see what happened and check the payment history. Supervisors see activity from those same records in the dashboard.

One design decision matters for interpreting the numbers: **a collection attempt and a payment are separate events**. A field visit counts as work performed. A payment appears in the payment history. Bringing both into the case file lets a supervisor review staff activity alongside money received without treating one as evidence of the other.

![Collections dashboard showing one field visit and a fictional payment of 120 lempiras](docs/preview.png)

## Why Google Apps Script

The company had no budget for a development team, servers or additional licenses. Apps Script gave me a way to deliver an operational tool with resources already available to the unit. Sheets holds structured records, Drive stores documents, and the application exposes the appropriate functions for each role.

The practical result was that staff could follow the portfolio, collection activity and evidence through one workflow. The MVP also established a process the company can carry forward if funding becomes available for a larger deployment.

## Walk through a case

With Node.js 22 or later, run `node local.cjs` and open the address printed in the terminal. On Windows, you can also run `INICIAR.cmd`. The product interface is in Spanish.

1. Click **Ingresar** using the prefilled local credentials.
2. Open **Expedientes**, search for `FIC-01`, and inspect **Gestiones** and **Pagos**. The sample contains one field visit and a historical payment of **L 120.00**.
3. Open **Dashboard** and find those events in the activity and recovery indicators.

The local edition runs the product’s screens and server functions against fictional records in memory. The Google application is under `apps-script/`. Drive writes and account permissions require a Google test deployment.

**Development.** I designed the collections workflow and developed the application with assistance from Cursor. Unit managers supplied the three workbooks and fields. Codex assisted with the portfolio edition and local verification.

## Authorship and portfolio edition

INSEMEP recognized my authorship and technical execution of the platform in writing and authorized me to refer to the project and my contribution in my professional portfolio, subject to protecting confidential, personal and operational information. [Read the signed certificate](docs/constancia-autoria.pdf) (in Spanish).

The version in this repository is a portfolio adaptation of the original MVP. It retains application code and workflows, with configuration and identifiers replaced and fictional data for the demonstration. The certificate authorizes references to the project and my contribution; it does not expressly authorize publication of the source code.

<details>
<summary>Test the integration with Google Sheets and Drive</summary>

Copy the contents of `apps-script/` into a private Apps Script project, keeping the script and HTML names and the manifest. In a fresh project, run `createFictionalWorkspace_`, then run `setupInitialStructure` in a separate execution. In the **Usuarios** sheet, create a fictional user with role `ADMINISTRADOR` and status `ACTIVO` using the schema in Config.js. Use an owner-only test deployment. The inherited login compares the password with the sheet value, so this setup is intended for private testing.

The local Edge walkthrough covered all eleven administrator sections, case lookup and chart rendering. Drive writes and account permissions require a Google test deployment.

</details>
