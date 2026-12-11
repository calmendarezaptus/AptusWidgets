# Prompt para Claude Code en ReportesSandbox: CFDI, archivos en Books

Hoy el proveedor `aptus` guarda el XML, el PDF y el acuse de cada CFDI en `data/cfdi/{uuid}/` y no escribe en Books.
Con muchos despachos y CFDI ese disco se va a saturar. Quiero que **Books sea el almacén de los archivos**: cada
CFDI se adjunta a su factura (o a su pago) en Books, y este servidor deja de guardarlos.

Haz una copia del código en `/home/ubuntu/respaldos/reportes-sandbox-codigo/2026-12-11-cfdi-adjuntos/` y otra de
`data/cfdi/` en `/home/ubuntu/respaldos/cfdi-archivos/2026-12-11/` antes de empezar.

## Reglas

- **En Books solo puedes escribir dos cosas:** adjuntos de la factura o del pago, y el campo del UUID de la
  factura. Nada más: ni montos, ni estado, ni contactos, ni campos personalizados nuevos.
- **No borres nada de Books**, salvo con la ruta de limpieza de pruebas de la parte 7.
- Sigue en **modo prueba**. No toques ReportesSandboxECLegal.
- No pongas el token de Books en URL, logs, base de datos ni respuestas.
- **Un archivo local solo se borra después de comprobar que está en Books:** se descarga otra vez y su SHA-256
  coincide. Si algo falla, el archivo se queda hasta que el reintento lo suba.
- Las rutas y respuestas actuales siguen igual. Lo nuevo son campos y rutas adicionales.

## 1. Verifica primero en Books, sin escribir

Antes de programar, revisa en la documentación de Books y con lecturas reales:

- La ruta para adjuntar a una factura, la de descargar un adjunto y la de borrarlo, con su `document_id`.
- **Límites de adjuntos por factura:** cuántos archivos, qué tamaño máximo y qué tipos acepta (XML incluido).
  Una factura dividida en 3 partes con una sustitución ya suma 8 archivos.
- **Si el pago (`customerpayments`) acepta adjuntos por API.**
- Si el token actual tiene permiso para adjuntar y para actualizar facturas. Si le falta un scope, **dime cuál y
  detente**: no generes otro token.
- Si la factura tiene ya un campo personalizado para el UUID (`cf_uuid` o parecido), y de cuántos caracteres.
- Qué hace `can_send_in_email`: si el XML y el PDF adjuntos se pueden mandar con el correo de la factura.

Pon lo que encuentres en el resumen final. Si algo impide el diseño de abajo, propón cómo resolverlo.

## 2. Tabla de archivos

Agrega una tabla `cfdi_archivo`. La tabla `cfdi` conserva las rutas viejas solo mientras dura la migración.

Campos:
- `id`, `cfdi_id`;
- `tipo`: `xml` | `pdf` | `pdf_original` | `acuse_xml` | `acuse_pdf`;
- `entidad`: `invoice` | `customerpayment`, y `entidad_id`;
- `document_id` de Books, `nombre`, `bytes`, `sha256`;
- `estado`: `pendiente` | `subido` | `error`;
- `intentos`, `error`, `subido_en`, `verificado_en`.

Un CFDI que va a varias facturas (un agrupado) tiene una fila por factura.

**Nombre del archivo:**
- Formato: `CFDI_{serie}{folio}_{uuid primeros 8}.xml` y `.pdf`.
- Complemento: `REP_…`. Acuse de cancelación: `ACUSE_…`. PDF con leyenda de cancelado: `CFDI_…_CANCELADO.pdf`.
- En modo prueba, todos empiezan con `PRUEBA_`.

## 3. Al timbrar

Al terminar el timbrado, ya con XML y PDF en mano:

1. Guarda el CFDI en la tabla `cfdi` como hoy. Los archivos se escriben en una carpeta temporal (`data/cfdi/cola/`),
   no en la de siempre.
2. Sube cada archivo a Books según el caso:
   - **Factura completa, parte de una división o CFDI a una razón social hija:** a la factura.
   - **Agrupado:** a **cada** factura del grupo, el mismo XML y PDF.
   - **Complemento de pago:** al pago, si Books lo acepta. Si no, a cada factura que liquida, con nombre `REP_…`.
3. Verifica cada subida: descarga el adjunto, compara el SHA-256 y marca `subido`. Luego borra el archivo de la
   cola.
4. Escribe el UUID en el campo de la factura, si existe:
   - Con varios CFDI vigentes (división o sustitución), los UUID van separados por coma.
   - Si no caben en el campo, pon los que quepan y agrega un aviso.
   - El campo se actualiza al cancelar.
5. El timbrado **no falla** si Books falla: el CFDI queda `vigente` y sus archivos quedan `pendiente`. El trabajo
   termina con un aviso `ADJUNTO_PENDIENTE`.

`can_send_in_email`: `true` para el XML y el PDF de un CFDI vigente, `false` para cancelados y acuses (si Books lo
permite).

## 4. Al cancelar o sustituir

- **No borres** de Books el XML ni el PDF del CFDI cancelado: son parte del expediente.
- Sube el acuse (XML y PDF) y el PDF con la leyenda de cancelado. Si Books lo permite, quita
  `can_send_in_email` a los archivos del cancelado.
- En una sustitución, el CFDI nuevo se adjunta con el paso 3 y el anterior con este paso.
- Si el límite de adjuntos de la factura no alcanza, no bloquees la cancelación. El archivo queda `error` con el
  motivo, y avisa en la respuesta.

## 5. Reintentos

- El barrido que ya existe reintenta los archivos `pendiente`/`error` cada 10 min, hasta 10 intentos, con espera
  creciente. Después queda en `error` y aparece en la consola.
- Rutas nuevas:
  - `GET /cfdi/adjuntos-pendientes`: lista los archivos sin subir.
  - `POST /cfdi/:id/adjuntar` con `{confirmar:true}`: reintenta ya.
- Si un archivo de la cola se perdió, vuelve a pedirlo a la API por UUID (parte 6).

## 6. Descargar y volver a generar

`GET /cfdi/:id/xml`, `/pdf` y `/acuse` responden igual que hoy, pero sacan el archivo de este orden:

1. La cola local, si todavía no se sube.
2. **Books**, con su `document_id`.
3. **La API de facturación v2**, por UUID: `GET /v2/cfdi/:uuid/xml`, `/pdf` y `/acuse`. Al encontrarlo ahí,
   vuelve a subirlo a Books.

**El XML timbrado no se puede reconstruir con los datos de las tablas.** El sello, el certificado y el timbre del
PAC solo existen en el XML original. Por eso el respaldo es la API de facturación, que guarda cada documento v2
por UUID. El PDF sí se puede volver a generar a partir del XML. Si la API ofrece regenerarlo, usa esa ruta e
indícala en el resumen.

`GET /cfdi/:id` agrega el campo:

```json
"archivos": [{ "tipo": "xml", "entidad": "invoice", "entidad_id": "…", "en_books": true, "estado": "subido", "nombre": "…", "subido_en": "…" }]
```

No incluyas el `document_id` ni enlaces con token.

## 7. Limpieza de pruebas

`DELETE /cfdi/:id/adjuntos` con `{confirmar:true}`:
- **Solo para CFDI de prueba.** Con uno real responde 403.
- Borra de Books los adjuntos de ese CFDI y deja sus filas en `estado: "eliminado"`.

Sirve para que los PDF de prueba no se queden en las facturas reales.

## 8. Migración de lo que ya existe

1. Para cada CFDI de `data/cfdi/{uuid}/` (los de prueba que hay hoy, ids 1 en adelante), crea sus filas en
   `cfdi_archivo` y súbelos según las partes 3 y 4. Esto incluye los cancelados y sus acuses.
2. Borra la carpeta de cada CFDI solo cuando **todos** sus archivos estén verificados.
3. Al final, `data/cfdi/` debe quedar sin carpetas de UUID, solo con `cola/`. Saca `data/cfdi/` del respaldo
   diario, salvo `cola/`.
4. Hazla en un script que se pueda volver a correr sin duplicar adjuntos: si ya hay una fila `subido` con el
   mismo `sha256`, sáltala. Antes de ejecutarlo, córrelo con `--simular` y dame la lista.

## 9. Configuración

- `config_despacho.cfdi.adjuntar_en_books` pasa a `true` por omisión.
- Si un despacho lo pone en `false`, los archivos se quedan en la cola y la consola lo avisa. No vuelvas al disco
  permanente.

## Al terminar

- Corre las pruebas (`cfdi-aptus`, `cfdi-fase3` y las nuevas) y reinicia `sandbox-wip`.
- Corre la migración con `--simular` y luego de verdad.
- En modo prueba, timbra:
  - una factura completa;
  - una división en dos partes;
  - un agrupado de dos facturas.

  Después cancela uno con motivo 02. Comprueba en Books los adjuntos de cada factura y la descarga por
  `/cfdi/:id/xml` desde Books.
- Actualiza `prebill-api.html`, la consola, el `README.md` y el manual de la API en el mismo artifact.
- Dame:
  - lo que encontraste en la parte 1 (rutas, límites, scopes, campo del UUID, pagos);
  - cuántos archivos migraste, cuánto espacio se liberó y si quedó alguno en `error`;
  - los UUID nuevos y los nombres de los adjuntos en Books;
  - la forma exacta de `archivos` y de las rutas nuevas, para ajustar la función de Catalyst y las pantallas.
