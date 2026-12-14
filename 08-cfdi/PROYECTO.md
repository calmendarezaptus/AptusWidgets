# Proyecto Catalyst: CFDI

Timbrar, consultar y cancelar CFDI y complementos de pago desde los widgets, con el proveedor `aptus` de
ReportesSandbox, que llama a la API v2 de facturación (otro servidor). Plan: `docs/PLAN_CFDI.md`;
contrato de la API v2: `docs/API_V2_CONTRATO.md`. **Solo modo prueba** (emisor `pruebas-eku`): los UUID no
existen en el SAT. Producción, por despacho y con aprobación expresa del usuario.

| | |
|---|---|
| Proyecto de Catalyst | `CfdiForAptusFinancials` (`247000003915007`) |
| URL de la función | `https://cfdiforaptusfinancials-730085095.development.catalystserverless.com/server/aptus_cfdi_services` |
| Función | `aptus_cfdi_services` → `functions/aptus_cfdi_services` |
| Slates (3 de 3) | Por timbrar · CFDI emitidos · Complementos de pago |

| Pieza | Carpeta | Repositorio | Slate |
|---|---|---|---|
| Función | `functions/aptus_cfdi_services` | `AptusCfdiServices` ✓ | — |
| Por timbrar | `UniversalAptusCfdiPorTimbrar` | `UniversalAptusCfdiPorTimbrar` ✓ | `universal-aptus-cfdi-portimbrar` |
| CFDI emitidos | `UniversalAptusCfdiEmitidos` | `UniversalAptusCfdiEmitidos` ✓ | `universal-aptus-cfdi-emitidos` |
| Complementos de pago | `UniversalAptusCfdiPagos` | `UniversalAptusCfdiPagos` ✓ | `universal-aptus-cfdi-pagos` |

## Rutas de `aptus_cfdi_services`

| Método | Ruta | ReportesSandbox | Reglas |
|---|---|---|---|
| GET | `/:org/cfdi/proveedor` | `GET /cfdi/proveedor` | estado del proveedor (sin valores secretos) |
| GET | `/:org/cfdi/pendientes` | `GET /cfdi/pendientes` | `?todas=1` |
| GET | `/:org/cfdi/preparar/:invoice_id` | `GET /cfdi/preparar/:id` | sin timbrar: receptor, conceptos, bloqueantes |
| GET | `/:org/cfdi/preparar/:invoice_id/borrador` | `…?borrador=1` | PDF (o `?formato=xml`) de vista previa; no consume la llave |
| POST | `/:org/cfdi/timbrar` | `POST /cfdi/timbrar` | `{invoice_id, confirmar:true}` → 202 `{cfdi_id}` |
| GET | `/:org/cfdi` | `GET /cfdi` | filtros `origen, tipo, estado, invoice_id, payment_id, invoice_number` |
| GET | `/:org/cfdi/:id` | `GET /cfdi/:id` | `?solicitud=1` |
| GET | `/:org/cfdi/:id/estatus` | `GET /cfdi/:id/estatus` | |
| GET | `/:org/cfdi/:id/{xml,pdf,acuse}` | idem | binario; `?descargar=1` |
| POST | `/:org/cfdi/:id/cancelar` | `POST /cfdi/:id/cancelar` | `{motivo 01–04, sustituto (solo con 01), confirmar:true}` |
| GET | `/:org/pagos-por-complementar` | idem | |
| GET | `/:org/cfdi/complemento/preparar/:payment_id` | idem | |
| POST | `/:org/cfdi/complemento` | `POST /cfdi/complemento` | `{payment_id, confirmar:true}` → 202 |
| GET | `/:org/clientes` | `GET /clientes` | |

Archivos binarios: `services/ArchivoService.js` (misma conexión que `core`, sin pasar por `PrebillApiClient`).

## Fase 2 (2026-11-25)

Función: `GET /:org/cfdi/:id/cancelable` (`?motivo=&sustituto=`); `preparar`, `borrador`, `timbrar`,
`complemento/preparar` y `complemento` aceptan `moneda` (`factura`/`mxn`, solo facturas), `tc_fuente`
(`books`/`banxico`/`manual`), `tipo_cambio` (solo manual, > 0, hasta 6 decimales) y `confirmar_tipo_cambio`;
`/pdf?original=1` y `/acuse?formato=xml`. 9 pruebas.

Pantallas:
- **Por timbrar** y **Complementos:** bloque "Moneda del CFDI / Tipo de cambio" (el de Books, FIX de Banxico o
  manual con "Aplicar"), con el TC usado, el de Books, el FIX y la desviación; si se aleja más de 10 % del
  FIX, casilla "Confirmo el tipo de cambio" obligatoria para timbrar. En MXN los conceptos dicen
  "(USD 1000.00 a TC 22)". La vista previa en PDF usa las mismas opciones.
- **CFDI emitidos:** al cancelar se pregunta primero si se puede (una PPD con complementos vigentes no:
  lista cuáles cancelar primero, con enlace); estado completo de la cancelación (resultado, fechas,
  seguimiento, rechazos anteriores); PDF con leyenda, PDF original y acuse en PDF y XML; datos de moneda y
  TC y advertencias.

Probado en Chrome con datos reales sin escribir: INV-000808 (USD) con TC de Books 19.629, FIX 19.3668 y manual
22 (13.6 % → pide confirmar); convertida a MXN 25,520.00 con "(USD 1000.00 a TC 22)"; la PPD PRB-796 no se
puede cancelar por su complemento PRBP-183 en proceso; PRBP-183 muestra la cancelación y baja acuse XML y PDF
original. Cada pantalla 6 pruebas.

## Fase 3 (2026-12-11)

Contrato: manual de la API de ReportesSandbox (artifact KQoQmbdQtqNecNbGRsuaYE). Folios: parte `000807-1`,
agrupado `G-000002`; un sustituto toma la siguiente `n` libre. Sin bloqueo por diferencia de 0.5 %.

Función (commit `20e42d6`, desplegada, 11 pruebas). `moneda` acepta `factura`/`mxn`/`usd`/`eur` (en
minúsculas; USD↔EUR no; de MXN a USD/EUR solo TC `banxico` o `manual`). `receptor_id` en preparar,
borrador y timbrar: sin él, el de omisión del cliente; `principal`/null el cliente padre; un número, una
razón social hija. Rutas nuevas:

| Método | Ruta | Reglas |
|---|---|---|
| GET | `/:org/clientes/:clienteId/razones-sociales` | receptores posibles del cliente |
| POST | `/:org/cfdi/preparar-division` | `{invoice_id, partes:[{lineas}\|{importe}]}` o `agrupar:"concepto"`; hasta 20 partes, todas del mismo tipo |
| POST | `/:org/cfdi/preparar-agrupado` | `{agrupado:{invoice_ids (2–50, sin repetir), consolidar}}` |
| POST | `/:org/cfdi/timbrar` | además `division` o `agrupado` → 202 con `cfdi_ids` |
| GET / POST | `/:org/cfdi/:id/sustituir` | vista previa / timbra el sustituto (relación 04) y cancela el anterior con motivo 01 → 202 |
| POST | `/:org/cfdi/complemento/preparar/:paymentId` | reparto a mano: `documentos:[{cfdi_id, importe}]` |
| POST | `/:org/cfdi/complemento` | acepta `documentos` |

Probado en vivo sin timbrar: INV-000590 a USD (29.19 USD, TC 19.8703); división 000590-2/-3; agrupado G-000003.

Pantallas (las 3 comparten también `src/components/Fase3.tsx`; `cfdi.ts`, `Comun.tsx`, `Fase3.tsx` y
`tests/cfdi.test.mjs` deben quedar idénticos):
- **Por timbrar** (`30c0faf`, `8aa6b0f`): receptor (cliente padre o hija); pestañas Un CFDI / Dividir por
  conceptos / Dividir por importe (una factura timbrada en parte solo por importe, con lo que falta por
  timbrar); casillas para agrupar varias facturas en un CFDI (consolidado o no); moneda a MXN/USD/EUR.
  CSV con Timbrado y Por timbrar. 10 pruebas.
- **CFDI emitidos** (`f3f7b44`): facturas de cada CFDI, parte n de m y CFDI hermanos, receptor hijo,
  sustitución (relación y "sustituido por"), `error_api` y bloqueantes; botón **Sustituir** (vigente, tipo
  I, de aptus) con receptor, moneda y vista previa; al cancelar muestra el saldo que se libera.
- **Complementos** (`7b139bd`): facturas con varios CFDI, reparto automático o "Ajustar a mano" por CFDI;
  si los receptores son distintos, un complemento por receptor.

Probado en Chrome con datos reales sin timbrar: INV-000590 por importe, INV-000597 por concepto,
INV-000851 a USD, INV-000803 + INV-000806 agrupadas (G-000003); emitidos 12 (parte 1 de 2) y 14 (agrupado),
vista previa del sustituto (000807-3); complementos con respuestas simuladas (no hay pagos pendientes).

## Archivos en Books (2026-12-14)

ReportesSandbox ya no guarda los archivos en disco (solo una cola temporal en `data/cfdi/cola/`). El XML y el
PDF original de cada CFDI, y el acuse XML de una cancelación, son **adjuntos de la factura** (de cada factura
en un agrupado) **o del pago** en Books. El PDF con leyenda y el acuse PDF salen en vivo de la API v2. Si un
adjunto falta en Books, se vuelve a pedir por UUID a la API de facturación, que conserva cada documento. El
XML timbrado no se puede reconstruir con las tablas.

- Migración: 14 CFDI, 40 adjuntos verificados por SHA-256, 0 errores. Ronda en vivo: CFDI 15 (sustituye al
  8), 16 (agrupado, sustituye al 14), 17 y 18 (división de INV-000590; el 18 en cancelación).
- `adjuntar_en_books` está en `true`. **No hay campo del UUID en Books** (`campo_uuid` vacío: no existe `cf_uuid`
  y `cf_cfdi_id` no se reutiliza). Así se queda: el UUID vive en la base de ReportesSandbox.
- La preferencia de mandar adjuntos por correo es por factura en Books, no por archivo.
- Prompt: `docs/PROMPT_REPORTES_SANDBOX_CFDI_ADJUNTOS_BOOKS.md`.

Función (`5f98fe9`, desplegada, 11 pruebas):

| Método | Ruta | Reglas |
|---|---|---|
| GET | `/:org/cfdi/adjuntos-pendientes` | `{adjuntar_en_books, aviso, total, pendientes, errores, archivos[]}` |
| GET | `/:org/cfdi/:id/adjuntos` | `{cfdi_id, adjuntos[]}` |
| POST | `/:org/cfdi/:id/adjuntar` | `{confirmar:true}`: reintenta ya la subida a Books |
| DELETE | `/:org/cfdi/:id/adjuntos` | `{confirmar:true}`: quita de Books los adjuntos de un CFDI **de prueba** (403 con uno real) |

`GET /cfdi/:id` trae `adjuntos[]` (tipo, entidad, estado `pendiente`/`subido`/`error`/`eliminado`, nombre,
fechas, intentos, error, próximo intento; sin `document_id`) y `avisos`. `archivos` sigue siendo el objeto de
sí/no y significa "disponible". Las descargas pasan el encabezado `X-Archivo-Fuente` (`cola`/`local`/`books`/`api`).
`/cfdi/proveedor` trae `adjuntos` (resumen).

Pantallas (`3221ee3`, `c4eb734`, `8d3fb17`; 11 pruebas cada una):
- **CFDI emitidos:** sección "Archivos en Books" en el detalle. Muestra cada adjunto, en qué factura o pago
  quedó, su estado y el error o el próximo intento. Tiene "Subir ahora" si hay pendientes y "Quitar de Books"
  (solo CFDI de prueba, con confirmación).
- **Las tres:** el aviso de modo prueba dice si hay archivos por subir o con error, o si adjuntar está apagado.

Probado en Chrome con datos reales sin escribir: el agrupado 16 con XML y PDF en INV-000808 e INV-000761; el
18 con el acuse XML; el XML del 15 descargado desde Books (`x-archivo-fuente: books`).

## Reportes: filtros, Excel y saldos (2026-12-14)

Excel real (`.xlsx`) sin dependencias: `src/lib/xlsx.ts` y `src/components/ExportarExcel.tsx`, iguales en las
tres pantallas. Cada libro trae el título, los filtros aplicados y la fecha. El encabezado va en negritas y
queda fijo, con filtros. Los importes son números con 2 decimales y las fechas son fechas de Excel. El texto
nunca se toma como fórmula. Excel reemplaza al CSV. El PDF usa la impresión del navegador e imprime la tabla
completa, sin el detalle.

Los filtros se aplican en la pantalla (`filtrarCfdis`, `filtrarPagos` en `cfdi.ts`; `BarraFiltros` en
`Comun.tsx`). Excel y PDF exportan lo filtrado.

- **CFDI emitidos** (`28b712f`):
  - Filtros: tipo, estado y origen (en la API); fechas de timbrado, cliente, moneda, método PUE/PPD y búsqueda
    (en la pantalla).
  - Excel: hoja "CFDI" (22 columnas) y, si hay complementos, la hoja "Documentos de complementos".
  - El PDF agrega las columnas Cliente y UUID.
- **Complementos de pago** (`bf1f1cd`):
  - Pagos por complementar: filtros por fecha del pago, cliente, moneda y búsqueda.
  - Complementos timbrados: ahora es una tabla completa, con filtros por estado, fechas, cliente y búsqueda.
  - Cada tabla tiene su Excel (los complementos con la hoja "Facturas pagadas") y su PDF, que imprime solo esa
    tabla.
- **Por timbrar** (`63d8df2`): Excel en lugar de CSV.
- **Saldos de CFDI** (nuevo; es una vista de CFDI emitidos, `?vista=saldos`, con su pestaña en las cuatro).
  Muestra cada CFDI de ingreso con:
  - total;
  - pagado con complemento (complementos vigentes o en cancelación);
  - saldo insoluto (total − pagado);
  - cobrado sin complemento (pagos de Books que esperan complemento, de `pagos-por-complementar`);
  - por cobrar (insoluto − cobrado sin complemento).

  Cada complemento aparece con su liga, parcialidad, importe y saldo que deja; los cancelados van tachados y no
  cuentan. Los PUE no llevan complemento y su insoluto es 0.
  - Filtros: fechas, cliente, moneda, método, situación (con saldo, con cobros sin complemento, liquidados, PUE,
    cancelados), incluir cancelados y búsqueda.
  - Totales por moneda en tarjetas y en el pie de la tabla.
  - Excel: hojas "Saldos" y "Complementos".

13 pruebas en cada pantalla (Excel leído de vuelta con su CRC, filtros, saldos y totales). Probado en Chrome con
datos reales, sin escribir: los 3 Excel abren en openpyxl con los filtros aplicados (5 CFDI de FLORA en USD,
17 saldos, 1 complemento), y la vista de impresión muestra la tabla completa.

Límite: la lista viene completa de `GET /cfdi` y se filtra en la pantalla. Si ReportesSandbox llega a
paginarla, habrá que mandar fechas y cliente a la API.

## Decisiones pendientes (de la respuesta de ReportesSandbox, 2026-11-25)

- Claves SAT propuestas: honorarios, fijos y gastos `80121600` / `E48` "Servicio" / objeto `02`;
  reembolsos fuera del CFDI (se registra el monto excluido).
- `al_facturar` siempre es PPD; el sandbox quedó en `al_pagar`.
- Callbacks: propuesta de ruta `/cfdi-callback` fuera del token, solo POST desde la IP de la API y con HMAC.
- ¿Permitir cancelar una PPD cuyos complementos estén en proceso (202)? Hoy se bloquea (regla del SAT).
- Escribir en Books: los adjuntos ya se suben (2026-12-14). El UUID no se escribe en Books por decisión: vive en la base de ReportesSandbox.
- Ninguna factura de Prebill se puede timbrar hoy sin corregir datos en Books (cliente sin RFC, línea
  sin IVA, factura en borrador).

## Pantallas (2026-11-25)

Tema Cielo (`theme-sky`). Las tres comparten `src/lib/cfdi.ts` y `src/components/Comun.tsx` (encabezado,
pestañas entre las tres Slates, aviso de modo prueba / proveedor, estado, archivos).

- **Por timbrar:** facturas sin CFDI (de Prebills o todas las de Books), motivo; al elegir una, vista
  previa (receptor con el origen de cada dato, conceptos con clave SAT, totales vs Books, bloqueantes y
  avisos), "Vista previa PDF" (borrador) y "Timbrar CFDI" con confirmación; sigue el trabajo cada 3 s hasta
  2 min y muestra UUID y archivos. `?invoice_id=` abre directo esa factura (botón CFDI del detalle de Prebill).
- **CFDI emitidos:** filtros (tipo, estado, origen) y búsqueda; detalle con datos, impuestos, documentos
  (complementos), XML/PDF/acuse, "Consultar estatus SAT" y "Cancelar CFDI" (motivo 01–04, UUID sustituto
  con 01, casilla "entiendo"). `?cfdi_id=` abre directo.
- **Complementos de pago:** pagos por complementar, vista previa (parcialidades y saldos) y timbrar; lista
  de complementos timbrados.
- Con otro proveedor (Creator, interno) las pantallas solo consultan y lo dicen.
- Detalle de Prebill: botón **CFDI** cuando la Prebill tiene factura. Menú principal: sección **CFDI**.

Probadas en Chrome con datos reales sin escribir: 113 facturas pagadas sin CFDI (todas las de Books; ninguna
de Prebill), INV-000851 bloqueada (sin RFC, concepto no reconocido) con Timbrar deshabilitado; 3 CFDI de
prueba en emitidos; diálogo de cancelar abierto y cerrado sin confirmar; PDF descargado; sin desbordes en
celular. Función 7 pruebas; cada pantalla 5.

## Pendientes

1. ~~Proyecto, función y repos~~ Hecho (2026-11-25): desplegada; en vivo responden proveedor (aptus,
   modo prueba, `al_pagar`), pendientes, preparar, lista, detalle, PDF y acuse.
2. ~~Slates y CORS~~ Hecho (2026-11-25): las 3 publicadas dan los mismos datos, sin escrituras ni errores.
3. Prueba del usuario (modo prueba): completar en Books los datos fiscales de un cliente de prueba,
   timbrar una factura, ver XML/PDF, cancelar con motivo 02 y timbrar un complemento de una factura PPD.
4. Prueba del usuario fase 3 (modo prueba): timbrar una factura dividida (por concepto y por importe), un
   agrupado, uno a una razón social hija y uno en otra moneda; sustituir uno; complemento con reparto a mano.
5. Prueba del usuario de adjuntos: timbrar una factura de prueba, ver sus adjuntos en Books y en "Archivos en
   Books", y quitarlos con "Quitar de Books". 
