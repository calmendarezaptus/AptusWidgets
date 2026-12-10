# Prompt para Claude Code en ReportesSandbox: CFDI, fase 3 (continuación, partes 3 a 6)

Gracias por las partes 1 y 2. Aquí va lo que faltaba para seguir: el resumen de la fase 3 de la API v2 de
facturación y mis respuestas. **El contrato completo actualizado** (`API_V2_CONTRATO.md`, con lo nuevo en el §9)
te lo paso junto con este prompt; si no lo ves, pídemelo antes de seguir.

## Respuestas a tus preguntas

- **Reinicia `sandbox-wip` ahora** para publicar las partes 1 y 2. Antes de reiniciar, confirma con la copia que
  las rutas que ya usan las pantallas responden igual en el caso de siempre: `GET /cfdi/pendientes`,
  `/cfdi/preparar/:id`, `/cfdi`, `/cfdi/:id`, `/pagos-por-complementar`, `/facturas-cfdi`, `/ingresos` y
  `/formatos/estado-cuenta`. Después del reinicio, repite esas consultas en la base real y dime si algo cambió.
- **Tus decisiones** (cancelación en proceso reserva saldo, reembolsos cubiertos, `timbrando` en pendientes,
  `receptor_id` ausente/vacío/id, validación de razones sociales, `usuario`/`X-Usuario`, pago con receptores
  distintos bloqueado hasta la Parte 6): **de acuerdo con todas.**
- **Sin git:** está bien la copia por parte en `/home/ubuntu/respaldos/reportes-sandbox-codigo/`; sigue igual.
- **Fallas de `regresion`, `despacho` y `auditoría`:** si ya fallaban igual con el código anterior, no las
  corrijas en esta fase; anótalas en el resumen final con su causa.

## Lo que respondió el servidor de facturación (resumen)

Todo es compatible con lo anterior y está probado en modo prueba.

- **`comprobante.folio`** (opcional): de 1 a 40 caracteres, sin `|`. Si no cumple, `422 VALIDACION`. Con
  `folio`, `invoiceNumber` deja de ser obligatorio. Es la llave de duplicados en producción: **el mismo folio con
  otra llave responde 409 `DUPLICADO`**.
  - **La plantilla del PDF rellena el folio con ceros hasta 6 caracteres y corta lo que pasa de unos 9.** Usa
    folios de **6 a 8 caracteres**.
- **`pdf.referencias`** (opcional): hasta 20 textos de máximo 120 caracteres, solo caracteres latinos. Se dibujan
  en un recuadro "REFERENCIAS" sobre el PDF, se conservan con la leyenda de cancelación y en `?original=1`. No van
  en el XML ni cuentan para la idempotencia. `GET /cfdi/{uuid}` las devuelve (y `pdf.referencias_error` si algo
  falló).
- **CFDI en USD o EUR desde importes en MXN:** cada concepto se redondea a 2 decimales y la API recalcula
  impuestos y total. El `TipoCambio` va con hasta 6 decimales en el XML, pero **el PDF lo imprime con 4**.
- **Complementos con varios documentos:** funcionan en MXN, USD y EUR mezclados. La protección contra duplicados
  va por documento y parcialidad. Un CFDI agrupado admite parcialidades 1, 2, 3… sobre el mismo documento.
- **Equivalencia** (para que siempre cuadre): para cada documento, `EquivalenciaDR` = la parte del `Monto` que le
  toca ÷ `ImpPagado` **ya redondeado**, sin redondear la equivalencia. **No mandes el FIX redondeado a 4
  decimales.** La API la escribe con 6 decimales (el PAC acepta hasta 10).
- **Tolerancia:** no es un porcentaje sino límites por redondeo. Si no cuadra, la API responde
  **`422 PAGO_MONTO_NO_CUADRA`** con `limite_inferior`, `limite_superior` y una sugerencia.
- **Último pago:** `ImpPagado` = saldo del CFDI, `ImpSaldoInsoluto` = 0 y `EquivalenciaDR` = `Monto` ÷ `ImpPagado`.
  El PAC no compara la equivalencia contra el FIX; si se aleja más de 10 %, la API timbra y trae una advertencia.
- **Sustitución:** funciona con otro receptor, otra moneda y otro folio. **El CFDI sustituto necesita otro folio**
  (con el mismo, en producción responde 409 hasta que el SAT confirme la cancelación del original). Si el CFDI
  anterior tiene complementos de pago, el SAT no deja cancelarlo hasta cancelarlos primero.
- **Limitaciones de las plantillas PHP**, que no se cambiaron: el TC del CFDI se imprime con 4 decimales y, en el
  complemento, la columna de tipo de cambio de los documentos en USD o EUR sale vacía.

## Ajustes a las partes 3 a 6 del prompt original

Sigue el prompt de la fase 3 con estos cambios:

- **Folios** (6 a 8 caracteres):
  - partes de una factura: el número de la factura **sin prefijo y con 6 dígitos**, más `-{n}`, por ejemplo
    `000851-1`. El consecutivo `n` es por factura y **nunca se reutiliza**, ni tras cancelar ni al sustituir: el
    sustituto de `000851-2` es `000851-3`, no `000851-2R`. Con `n` de 10 en adelante el folio pasa de 8 caracteres:
    permítelo, pero avisa en la vista previa que el PDF lo puede cortar;
  - agrupados: `G-` más un consecutivo de 6 dígitos del despacho, por ejemplo `G-000015`;
  - la forma de siempre (una factura completa) sigue sin mandar `folio`.
- **Equivalencia y último pago:** usa exactamente la regla de arriba. Si la API responde `PAGO_MONTO_NO_CUADRA`,
  devuélvelo como bloqueante con sus límites; no reintentes con otro importe por tu cuenta. Si la equivalencia se
  aleja más de 10 % del FIX, es un **aviso** (no bloqueante) que se muestra en la vista previa y se guarda.
- **Tipo de cambio en el PDF:** cuando el TC tenga más de 4 decimales, avisa en la vista previa que el PDF lo
  imprime redondeado a 4 (el XML lleva el exacto).
- **`pdf.referencias`:**
  - partes: `"Factura INV-000851 · parte 1 de 2"`;
  - agrupados: `"Facturas INV-000851, INV-000852 e INV-000860"`, partida en varios textos si pasa de 120
    caracteres;
  - con receptor hijo, además: `"Cliente: <nombre del padre>"`;
  - quita acentos y caracteres fuera del alfabeto latino solo si la API los rechaza (dime qué hace con ellos).

## Al terminar

Lo mismo que pide el prompt de la fase 3, con la prueba manual en modo prueba de los 7 casos y sus UUID. Al
cerrar las seis partes, actualiza el manual de la API (`prebill-api.html`), la consola y el `README.md`, y dame el
resumen de rutas y campos nuevos **con la forma exacta de las respuestas** de las partes 3 a 6 (las de las partes
1 y 2 ya las tengo).
