# Prompt para Claude Code en el servidor de `facturacion`: API v2, fase 3

En `/home/ubuntu/html/facturacion` (guía en `CLAUDE.md` y `SISTEMA_DETALLADO.md` §23) quiero preparar la **API
v2** para cuatro formas nuevas de timbrar que va a usar ReportesSandbox (contrato en `docs/API_V2_CONTRATO.md`):

1. **Otro receptor:** el CFDI de una factura sale a nombre de una razón social distinta a la del cliente de
   Books (una "razón social hija" del mismo cliente).
2. **Varios CFDI de una factura:** dividida por conceptos (p. ej. uno de honorarios y otro de gastos) o por
   importe (el usuario decide cuánto lleva cada CFDI; lo que falte se timbra después).
3. **Otra moneda:** una factura en USD timbrada en MXN (ya existe) y ahora también una en MXN timbrada en USD
   o EUR.
4. **Un CFDI de varias facturas:** el usuario agrupa varias facturas de Books en un solo comprobante.

La lógica (qué factura va en qué CFDI, cuánto falta por timbrar, a qué razón social) vive en ReportesSandbox, que
seguirá mandando el comprobante armado. Aquí hacen falta los cambios de abajo para que esas formas funcionen y no
choquen con lo que ya existe.

## Reglas (las mismas de las fases 1 y 2)

- **Nada de lo que llama Deluge cambia.** Si tocas código o plantillas compartidas, compara antes y después
  (misma respuesta y XML idéntico byte por byte en una llamada borrador de `/procesar` y de `/procesarPago`).
- **Solo modo prueba**, emisor `pruebas-eku`. Nada en producción.
- Todo cambio de la API es **compatible hacia atrás**: campos nuevos opcionales; lo que hoy responde, sigue igual.
- Sin secretos ni XML completo en logs. Commit en git al terminar cada parte.

## 1. Folio propio (lo indispensable)

Hoy `Folio = invoiceNumber` y, en producción, duplicadoGuard usa `CFDI|rfc|serie|folio`. Con varios CFDI de una
misma factura el segundo choca con el primero (`409 DUPLICADO`), y un CFDI de varias facturas no tiene un número
de factura único.

- Acepta en `comprobante` un **`folio` alfanumérico opcional** (reglas del Anexo 20: 1 a 40 caracteres, sin `|`;
  valida y responde `422 VALIDACION` si no cumple). Si viene, es el `Folio` del XML y la llave de duplicadoGuard;
  si no viene, todo sigue como hoy con `invoiceNumber`.
- ReportesSandbox mandaría, por ejemplo, `000851-1` y `000851-2` para las partes de una factura y `G-15` para un
  CFDI agrupado. Si piensas que es mejor que el servidor asigne un **consecutivo por emisor y serie**
  (`"folio": "auto"`), dímelo con pros y contras antes de implementarlo.
- Revisa **todo lo que depende de `invoiceNumber`**: `pathBase` y nombres de archivo (que un folio con guiones o
  letras no rompa rutas), el registro de timbrados, recovery, el PDF (`invoice_number=` y `folio=` del PHP) y la
  respuesta (`folio`). Dime qué cambiaste en cada uno.
- La idempotencia no cambia: cada CFDI trae su propia `idempotencyKey`.

## 2. Referencias en el PDF

Quien recibe un CFDI dividido o agrupado necesita ver a qué factura(s) corresponde:

- Campo opcional **`pdf.referencias`**: arreglo de hasta 20 textos cortos (≤ 120 caracteres cada uno), por
  ejemplo `"Factura INV-000851 · parte 1 de 2"`, `"Facturas INV-000851, INV-000852 e INV-000860"` o
  `"Cliente: Grupo Ejemplo, S.A. de C.V."`.
- Que salgan en el PDF de forma legible (cerca de los datos del receptor o al pie). Igual que con la leyenda de
  cancelación: **la forma menos invasiva**, sin tocar las plantillas PHP de los despachos; si la única opción
  razonable es un parámetro nuevo en las plantillas, dímelo antes y no las cambies.
- Que se conserven al regenerar el PDF (leyenda de cancelación, PDF pendiente, `?original=1`).
- El XML no lleva estas referencias. `descripcionPDF` por concepto sigue igual.

## 3. Moneda: MXN timbrada en USD o EUR

Para el CFDI no hay nada nuevo (es un CFDI en USD con `TipoCambio`), pero quiero confirmarlo con pruebas:

- Un CFDI en USD y otro en EUR cuyos importes vienen de una factura en MXN dividida entre el TC: redondeo de los
  conceptos, recálculo del total, `TipoCambio` con hasta 6 decimales, la validación de rango contra el FIX y lo
  que imprime el PDF.
- **Complementos de pago con la moneda del CFDI distinta a la de Books.** Caso principal: factura de Books en
  MXN, CFDI en USD, pago en MXN. El documento relacionado va en la moneda del CFDI (`MonedaDR: USD`) y el pago en
  MXN. Confirma con pruebas reales en el PAC de pruebas:
  - qué `EquivalenciaDR` y cuántos decimales acepta el PAC, y qué tolerancia aplica a `Σ ImpPagado × EquivalenciaDR`
    contra `Monto`;
  - el **último pago**: por el tipo de cambio, el saldo en USD del CFDI no coincide con lo que Books da por pagado en
    MXN. La regla que quiero es que la última parcialidad liquide el saldo del CFDI (`ImpSaldoInsoluto: 0`) con la
    equivalencia que resulte. Dime si el PAC lo acepta, hasta qué desviación contra el FIX del día, y qué error
    devuelve si no;
  - los mismos casos con EUR.

## 4. Complementos con varios documentos y CFDI con varias facturas

Confirma con pruebas (y corrige lo que haga falta) que:

- Un complemento con **varios `DoctosRelacionados`** (un pago de Books que cubre varias partes de una factura
  dividida) cuadra, con parcialidad y saldos por cada documento, y que duplicadoGuard
  (`CP|rfc|IdDocumento|NumParcialidad`) no bloquea un documento por otro.
- Un CFDI que agrupa varias facturas se puede pagar con **varios complementos** (un pago por factura): parcialidad
  1, 2, 3… sobre el mismo `IdDocumento`, con el saldo insoluto bajando en cada uno.
- La sustitución (`tipoRelacion: "04"` y luego cancelar con motivo 01) funciona cuando el CFDI nuevo cambia el
  receptor, la moneda o la forma de dividir (otro folio, otros importes).

## Al terminar

- Pruebas automatizadas nuevas (PAC, SAT y Banxico simulados): folio alfanumérico (válido, inválido, duplicado
  en producción simulada, mismo `invoiceNumber` con dos folios distintos), nombres de archivo con folios raros,
  `pdf.referencias` (con leyenda y `?original=1`), CFDI en USD y EUR desde importes en MXN, complementos con
  varios documentos y con varias parcialidades del mismo documento, último pago con equivalencia calculada.
- Prueba manual en modo prueba de cada caso, con los UUID.
- Comparación de Deluge antes y después (byte por byte, como en las fases anteriores).
- Actualiza `SISTEMA_DETALLADO.md`, `CLAUDE.md` y **`API_V2_CONTRATO.md`** (campos nuevos, reglas y ejemplos), y
  dame el resumen para ReportesSandbox: el contrato completo actualizado y lo que encontraste en el §3 (decimales,
  tolerancias y la regla del último pago).
