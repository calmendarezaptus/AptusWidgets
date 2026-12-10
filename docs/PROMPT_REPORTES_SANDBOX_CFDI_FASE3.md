# Prompt para Claude Code en ReportesSandbox: CFDI, fase 3

En ReportesSandbox (`/var/www/html/NodeProyects/ReportesSandbox`, pm2 `sandbox-wip`, org de Books `636939444`)
quiero ampliar el proveedor `aptus` de CFDI (`cfdiAptus.js`, `cfdiApiV2.js`, `cfdiRutas.js`) con cuatro formas
nuevas de timbrar. Hoy el modelo es **una factura de Books = un CFDI**; después de esta fase una factura puede
tener varios CFDI y un CFDI puede cubrir varias facturas, **sin perder nunca la liga** entre ellos.

1. **Razones sociales hijas:** el CFDI de una factura puede salir a nombre de otra razón social que pertenece al
   mismo cliente. El cliente de Books sigue siendo el **cliente padre** y la factura no cambia de cliente; solo
   cambia el receptor del CFDI. Además, administración y reporte de las razones sociales hijas de cada cliente.
2. **Varios CFDI de una factura:**
   - **por conceptos**, por ejemplo uno de honorarios y otro de gastos;
   - **por importe**: el usuario decide cuánto lleva cada CFDI. Puede timbrar una parte ahora y el resto después,
     así que hay que guardar **cuánto falta por timbrar**.
3. **Otra moneda:** hoy se puede timbrar en MXN una factura en USD o EUR. Ahora también una factura en MXN en USD
   o EUR, siempre con control del tipo de cambio y sus validaciones.
4. **Un CFDI de varias facturas:** el usuario elige varias facturas y las timbra en un solo comprobante.

La API v2 de facturación ya tiene (o tendrá con su fase 3) lo que hace falta: **folio alfanumérico** propio por
CFDI, **`pdf.referencias`** para imprimir a qué facturas corresponde, y complementos con varios documentos y
monedas cruzadas. Te paso su contrato actualizado (`API_V2_CONTRATO.md`) y su resumen junto con este prompt. Si
algo de lo que pido no está en el contrato, dímelo antes de inventarlo.

## Reglas (las mismas de las fases 1 y 2)

- **Solo modo prueba** (`prueba:true`, emisor `pruebas-eku`). No escribas en Books. No toques
  ReportesSandboxECLegal. `node respaldo.js` antes de cambiar la base.
- **Compatibilidad:** las rutas y respuestas actuales siguen igual para el caso de siempre (una factura completa,
  a nombre del cliente, en su moneda). Lo nuevo son campos opcionales o rutas nuevas. Los CFDI ya timbrados se
  migran al modelo nuevo sin perder nada.
- Mismo formato de error (`{error, bloqueantes?, avisos?, detalle?}`). Sin `confirmar:true`, nada timbra ni
  cancela.
- Trabaja **por partes, en el orden de abajo**. Al terminar cada parte: pruebas, commit y un resumen corto de
  rutas y campos nuevos. Si una decisión de diseño no está clara, propón y sigue con la opción por omisión que
  indico; anótala en el resumen.

## Parte 1. Modelo: muchas facturas ↔ muchos CFDI

- Tabla nueva **`cfdi_factura`**: una fila por factura incluida en un CFDI. Guarda:
  - `cfdi_id`, `invoice_id`, `invoice_number`, `cliente_id` (el contacto de Books de la factura);
  - la **porción** de la factura: subtotal, IVA y total **en la moneda de la factura**, y lo mismo en la moneda
    del CFDI con el TC usado;
  - las **líneas** incluidas, cada una con su importe asignado.
- En `cfdi` agrega:
  - `modo`: `completa`, `por_conceptos`, `por_importe` o `agrupada`;
  - `division_id` y `parte` (por ejemplo 2 de 3) para relacionar los CFDI de una misma división;
  - `solicitud_id`;
  - el **receptor como copia**: `razon_social_id` (null = el cliente padre), RFC, nombre, régimen, CP y uso.
  - `invoice_id` se queda con la factura cuando el CFDI tiene exactamente una (compatibilidad) y en `null` si es
    agrupado.
- **Saldo por timbrar** de cada factura = total de la factura − Σ porciones de sus CFDI en `timbrando` o
  `vigente`. Un CFDI cancelado (o en error) **libera** su porción. Se calcula en la moneda de la factura con los
  importes originales, no con los convertidos, para que el tipo de cambio no deje centavos sueltos.
- **Nunca se timbra de más.** Al crear un trabajo de timbrado, reserva las porciones con un candado por factura
  (transacción o lock), para que dos solicitudes simultáneas no tomen el mismo saldo. Si no alcanza, 409 con el
  saldo actual.
- Migración: cada CFDI actual pasa a `modo:'completa'` con su fila en `cfdi_factura` y el receptor copiado del
  contacto. `origen:'interno'` también.
- **Lecturas que deben entender el modelo nuevo:**
  - `GET /cfdi/pendientes`: facturas con saldo por timbrar, con `saldo_por_timbrar`, `timbrado` y un estado
    `parcial`;
  - `GET /cfdi` y `GET /cfdi/:id`: `facturas[]` con su porción, `hermanos[]` (las otras partes de la división),
    receptor y cliente padre;
  - el filtro `invoice_id` debe traer todos los CFDI de esa factura;
  - `/facturas-cfdi` (Cobranza), la conciliación de `/ingresos` (Reporte 03) y `/formatos/factura`:
    - una factura puede tener varios folios CFDI, y uno de ellos puede cubrir varias facturas;
    - "importes no cuadran" compara Σ porciones contra el total de la factura;
    - una factura con saldo por timbrar es un aviso nuevo (`TIMBRADO_PARCIAL`), no un error.

## Parte 2. Razones sociales hijas

- Tabla **`razones_sociales`**:
  - `id`, `cliente_id` (el padre: contacto de Books);
  - los datos fiscales: `rfc`, `nombre` (razón social exacta de la constancia), `regimen_fiscal`, `cp`,
    `uso_cfdi_omision`, y `residencia_fiscal` y `num_reg_id_trib` (extranjeros);
  - `email`, `notas`, `activa`, fechas y quién la creó o cambió.
  - El cliente padre no se guarda aquí: sus datos siguen saliendo del contacto de Books.
- Mismas validaciones que el receptor de hoy: formato de RFC (12 caracteres persona moral, 13 física), CP de 5
  dígitos, régimen del catálogo y compatible con persona física o moral, uso compatible con el régimen,
  extranjeros. Avisa (sin bloquear) si el mismo RFC ya es hija de otro cliente o es el RFC del propio padre.
- **Rutas:**

  | Ruta | Qué hace |
  |---|---|
  | `GET /clientes/:id/razones-sociales` | El padre (datos de Books, marcado `principal:true`) y sus hijas |
  | `POST /clientes/:id/razones-sociales` | Alta |
  | `PATCH /razones-sociales/:id` | Cambios |
  | `DELETE /razones-sociales/:id` | Si tiene CFDI, solo se desactiva (`activa:false`) y lo dice; si no, se borra |
  | `GET /razones-sociales` | **Reporte:** todas las hijas con su padre, validación de datos fiscales (lista/incompleta y qué falta), número de CFDI y monto timbrado por moneda, último uso. Filtros: `cliente_id`, `activa`, `q` (RFC o nombre) |

- **Receptor por omisión** por cliente: `razon_social_omision_id` en la configuración del cliente (`null` = el
  padre). Agrégalo en `GET/PATCH /clientes/:id/config`.
- **Al timbrar:** `preparar` y `timbrar` aceptan `receptor_id` (una hija activa de ese cliente, o vacío para el
  padre). El CFDI guarda la copia del receptor. La factura en Books no cambia.
- **El receptor de un CFDI es su copia, no el contacto de Books.** Esto aplica a los complementos de pago (su
  receptor es el del CFDI relacionado), a la sustitución y a los reportes. En `/facturas-cfdi` y en el estado de
  cuenta, muestra el receptor cuando sea distinto del cliente.

## Parte 3. Moneda del CFDI en ambos sentidos

Hoy `moneda` acepta `factura` o `mxn`. Ahora:

- **`moneda`**: `factura`, `MXN`, `USD` o `EUR` (`mxn` sigue funcionando como alias de `MXN`).
  - Una factura en moneda extranjera solo puede ir en su moneda o en MXN.
  - Una factura en MXN puede ir en MXN, USD o EUR.
  - No hay conversión directa entre dos monedas extranjeras (USD a EUR): bloqueante con el motivo.
- **MXN a USD o EUR:**
  - cada importe se divide entre el TC y se redondea como lo hace la API; se manda `moneda` y `TipoCambio`;
  - el TC de Books no existe para una factura en MXN: solo `banxico` (FIX) o `manual`, con las mismas reglas de la
    fase 2 (rango de la API, más de 10 % del FIX exige `confirmar_tipo_cambio`);
  - en la vista previa, la diferencia contra el total de Books ÷ TC;
  - en la descripción de cada concepto, el importe original y el TC (por ejemplo "Honorarios (MXN 25,520.00 a
    TC 19.3668)"), como ya se hace al pasar a MXN.
- La porción de la factura (Parte 1) se guarda en la moneda de la factura y en la del CFDI.
- **Complementos de pago cuando la moneda del CFDI no es la de Books** (por ejemplo, factura en MXN, CFDI en USD,
  pago en MXN):
  - el documento relacionado va en la moneda del CFDI, con la equivalencia que acepte la API;
  - el saldo insoluto se lleva **en la moneda del CFDI**;
  - cuando Books da la factura por pagada, la última parcialidad liquida el saldo del CFDI con la regla que te
    confirme la API (en su resumen de fase 3). Si la equivalencia se aleja más de lo permitido, bloqueante con el
    detalle.

## Parte 4. Varios CFDI de una factura

- **`GET /cfdi/preparar/:invoice_id`** devuelve las líneas de la factura con un `linea_id` estable, su concepto
  (honorarios, fijos, gastos…), importes e impuestos, el saldo por timbrar de cada línea y de la factura, y los CFDI
  que ya tiene.
- **Plan de división.** Nueva **`POST /cfdi/preparar-division`**: valida sin timbrar y devuelve la vista previa de
  cada parte (conceptos, impuestos, totales, receptor, moneda, bloqueantes y avisos, y lo que queda por timbrar).
  Recibe:

  ```json
  { "invoice_id": "…", "modo": "por_conceptos" | "por_importe",
    "partes": [ { "lineas": [ { "linea_id": "…", "importe": 1000.00 } ] | null, "total": 5800.00 | null,
                  "receptor_id": null, "moneda": "factura", "tc_fuente": "…", "tipo_cambio": null } ],
    "solicitud_id": "…" }
  ```

  - **Por conceptos:** cada parte trae líneas completas. Una línea no se repite entre partes ni se parte.
    Atajo: `"agrupar": "concepto"` arma una parte por tipo de concepto (honorarios / fijos / gastos).
  - **Por importe:** cada parte trae el **total con impuestos** que decide el usuario. Se reparte entre las líneas
    con saldo **en proporción a su saldo**, respetando la tasa de impuesto de cada línea. Los redondeos van a la
    última línea; si la parte termina el saldo de la factura, se ajusta exacto al centavo. Mínimo 0.01 por parte.
  - Σ partes ≤ saldo por timbrar. **No hace falta timbrar todo**: lo que no se incluya queda como saldo y la
    factura sigue en pendientes como `parcial`.
  - Cada parte puede tener su propio receptor y su propia moneda (con las reglas de las Partes 2 y 3).
- **Timbrar.** `POST /cfdi/timbrar` acepta las mismas `partes` (más `confirmar:true`):
  - responde 202 con un `cfdi_id` por parte y timbra cada una como un trabajo propio;
  - cada parte es independiente: si la 2 falla, la 1 queda timbrada y el saldo de la 2 sigue libre para
    reintentar;
  - folio de la API: `{invoiceNumber}-{n}`, con `n` consecutivo por factura (nunca se reutiliza, aunque se cancele);
  - `idempotencyKey`: `{org}:div:{solicitud_id}:{parte}`; repetir la misma solicitud no timbra de nuevo;
  - `pdf.referencias`: `"Factura INV-000851 · parte 1 de 2"`; si hay receptor hijo, también el cliente padre.
- La forma de siempre (una factura completa, sin `partes`) sigue funcionando igual y usa la llave y el folio de
  hoy.

## Parte 5. Un CFDI de varias facturas

- Nueva **`POST /cfdi/preparar-agrupado`** `{ facturas: [{ invoice_id, lineas?: [...] | null, total?: … }],
  receptor_id, moneda, tc_fuente, tipo_cambio, consolidar: false, solicitud_id }`. Valida sin timbrar y devuelve
  la vista previa. `lineas` y `total` funcionan como en la Parte 4; vacío = todo el saldo de esa factura.
- **Reglas** (bloqueantes con el motivo):
  - todas las facturas son del **mismo cliente padre**; el receptor es el padre o una hija suya;
  - un solo método de pago: con `momento: al_pagar`, todas pagadas (PUE); con `al_facturar`, PPD;
  - una sola moneda de CFDI: si las facturas tienen monedas distintas, solo se pueden agrupar convirtiendo todo a
    MXN, cada una con su TC;
  - cada factura con saldo por timbrar suficiente;
  - mínimo 2 facturas y máximo 50.
- **Conceptos:**
  - por omisión, una línea del CFDI por línea de cada factura, con el número de factura al inicio de la
    descripción;
  - con `consolidar:true`, una línea por tipo de concepto y tasa (honorarios, fijos, gastos), con las facturas en
    `descripcionPDF`.
- **Timbrar.** `POST /cfdi/timbrar` con `agrupado: {…}` (más `confirmar:true`) responde 202 `{cfdi_id}`:
  - folio `G-{n}`, con un consecutivo propio del despacho;
  - `idempotencyKey`: `{org}:grp:{solicitud_id}`;
  - `pdf.referencias` con la lista de facturas (y el cliente padre, si el receptor es una hija);
  - una fila en `cfdi_factura` por factura, con su porción.

## Parte 6. Cancelación, sustitución y complementos con el modelo nuevo

- **Cancelar** un CFDI libera **todas** sus porciones, sea de una parte de una factura o de varias facturas.
  `GET /cfdi/:id/cancelable` dice qué facturas vuelven a quedar con saldo.
- **Sustituir** (motivo 01). Nueva `POST /cfdi/:id/sustituir` con el mismo cuerpo que el timbrado:
  - arma un CFDI nuevo con `tipoRelacion:"04"` hacia el anterior, que puede cambiar receptor, moneda o
    división;
  - mientras ambos estén vigentes, el nuevo **toma** las porciones del anterior (no cuenta doble ni exige saldo);
  - al timbrar el nuevo, solicita la cancelación del anterior con motivo 01 y el UUID sustituto;
  - si la cancelación no procede, los dos quedan registrados y lo avisa.
- **Complementos de pago** (`al_facturar`):
  - un pago de Books a una factura **dividida** se reparte entre sus CFDI vigentes **en proporción a su saldo
    insoluto** (redondeo a la última parte);
  - un pago a una factura **agrupada** se aplica a ese CFDI como una parcialidad más (la parcialidad se cuenta por
    CFDI, no por factura);
  - un complemento solo puede llevar documentos de **un mismo receptor**: si las partes de una factura tienen
    receptores distintos, son complementos separados;
  - `GET /cfdi/complemento/preparar/:payment_id` muestra el reparto y acepta un reparto manual (`documentos:
    [{cfdi_id, importe}]`) que debe sumar el pago;
  - `GET /pagos-por-complementar` refleja todo esto.

## Al terminar

- **Pruebas con la API v2 simulada** (ninguna prueba llama al otro servidor):
  - migración sin pérdidas;
  - saldo por timbrar con cancelaciones y reintentos;
  - candado contra dos divisiones simultáneas;
  - reparto por importe al centavo (varias tasas, descuentos, última parte exacta);
  - división por conceptos con líneas repetidas o partidas (bloqueante);
  - razones sociales: validaciones, baja con CFDI y receptor en complementos;
  - las tres direcciones de moneda, el bloqueo USD→EUR y el último pago con la regla de la API;
  - agrupado: cliente distinto, métodos distintos, monedas distintas, consolidado y detallado;
  - cancelar o sustituir un agrupado y una parte;
  - complementos repartidos;
  - idempotencia por solicitud.
- `pm2 restart sandbox-wip` y **prueba manual en modo prueba**, con los UUID de cada caso:
  1. una factura dividida en honorarios y gastos;
  2. otra por importe (una parte timbrada y el resto pendiente);
  3. una en MXN timbrada en USD;
  4. una a nombre de una razón social hija;
  5. un CFDI de 3 facturas;
  6. la cancelación del agrupado, viendo que las 3 vuelven a pendientes;
  7. una sustitución que cambie el receptor.
- Documenta en `prebill-api.md` (sección CFDI, una fila en "Cambios del …" y la consola) y en `README.md`.
- Dame el resumen de rutas y campos nuevos **con la forma exacta de las respuestas**. Con eso ajusto la función
  de Catalyst `aptus_cfdi_services`, las tres pantallas de CFDI y la pantalla de razones sociales.
