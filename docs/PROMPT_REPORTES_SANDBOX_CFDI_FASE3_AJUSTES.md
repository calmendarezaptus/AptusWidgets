# Prompt para Claude Code en ReportesSandbox: CFDI, fase 3 (ajustes finales)

Gracias por cerrar las seis partes. Te pasé por error el contrato de la fase 1: **junto con este prompt va el
`API_V2_CONTRATO.md` vigente** del servidor de facturación, con la fase 3 en el §9. Si no lo ves, pídemelo antes
de seguir. Lo que comprobaste con `modo:"borrador"` sigue valiendo; donde el contrato diga otra cosa, manda el
contrato.

Haz una copia del código en `/home/ubuntu/respaldos/reportes-sandbox-codigo/2026-12-10-cfdi-fase3/ajustes/` antes
de empezar, como en las partes anteriores.

## Respuestas a tus decisiones

- **La cancelación en proceso sigue reservando saldo**, salvo que el CFDI ya tenga un sustituto vigente. De
  acuerdo, déjalo así.
- **"Por importe" es el total con IVA sobre el saldo timbrable**, y los reembolsos los cubre la parte que termina
  el saldo. De acuerdo.
- **Por conceptos**, una línea repetida o ya timbrada en parte es bloqueante con 200. De acuerdo.
- **Tipo de cambio Banxico** cuando la configuración dice `books`: con aviso. Si se pide `books` explícitamente,
  es bloqueante. De acuerdo.
- **Manual de la API:** sí, republícalo como artifact con la sección de la fase 3, en el mismo artifact de
  siempre.

## Ajustes

### 1. Folios de 6 a 8 caracteres

La plantilla del PDF rellena el folio con ceros hasta 6 caracteres y corta lo que pasa de unos 9. Con los folios
de la prueba (`875-1`, `G-1`, `589-S1`) el PDF imprime `0875-1` y `000G-1`. Cámbialos así:

- **Partes de una factura:** el número de la factura sin prefijo y con 6 dígitos, más `-{n}`. Ejemplo:
  `000875-1` y `000875-2`.
- **Sustitutos:** usan el mismo consecutivo `n` de la factura, que **nunca se reutiliza**. No uses `-S{n}`.
  - El sustituto de `000851-2` es `000851-3`.
  - El sustituto de una factura completa (que se timbró sin `folio`) es `000589-1`, o el siguiente `n` libre de
    esa factura.
- **Agrupados:** `G-` más un consecutivo de 6 dígitos del despacho. Ejemplo: `G-000001`.
- **Complementos de un mismo pago:** si su folio con `-{k}` pasa de 8 caracteres, avisa en la vista previa.
- **Folio de más de 8 caracteres** (por ejemplo, con `n` de 10 en adelante): permítelo, pero avisa en la vista
  previa que el PDF lo puede cortar.
- Una factura completa sigue sin mandar `folio`.

Los CFDI de prueba ya timbrados se quedan como están. Que el consecutivo siga a partir de ellos: el próximo de
INV-000875 es `000875-3`.

### 2. Tolerancia de los pagos

El servidor de facturación dice que la tolerancia **no es un porcentaje**. Son límites por redondeo, y si no
cuadra responde `422 PAGO_MONTO_NO_CUADRA` con `limite_inferior`, `limite_superior` y una sugerencia.

- Calcula `EquivalenciaDR` así: la parte del `Monto` que le toca a cada documento ÷ `ImpPagado` **ya
  redondeado**, sin redondear la equivalencia. No mandes el FIX redondeado a 4 decimales.
- **Último pago:** `ImpPagado` = saldo del CFDI, `ImpSaldoInsoluto` = 0 y `EquivalenciaDR` = `Monto` ÷
  `ImpPagado`.
- **Quita tu bloqueante del 0.5 %** cuando la moneda del pago y la del CFDI son distintas. Entre la factura y el
  cobro el tipo de cambio se mueve más que eso, y es normal. En ese caso, si la equivalencia se aleja más de 10 %
  del FIX del día del pago, es un **aviso**, no un bloqueante.
- **Con la misma moneda** se queda el bloqueante si el importe no cuadra con el saldo.
- Si la API responde `PAGO_MONTO_NO_CUADRA`, devuélvelo como bloqueante con sus límites. No reintentes con otro
  importe por tu cuenta.

Si tu 0.5 % significaba otra cosa, explícamelo en el resumen antes de cambiarlo.

### 3. Tipo de cambio en el PDF

Si el TC tiene más de 4 decimales, avisa en la vista previa que el PDF lo imprime redondeado a 4; el XML lleva
el exacto.

## Al terminar

- Corre `cfdi-fase3` y `cfdi-aptus` y reinicia `sandbox-wip`.
- En modo prueba, timbra un caso nuevo: una división en dos partes de una factura que no hayas usado, para
  comprobar el folio `000xxx-1` en el PDF. Si puedes, timbra también un agrupado para comprobar `G-000002`.
- Actualiza `prebill-api.html`, la consola y el `README.md`.
- Dame:
  - los UUID nuevos;
  - qué imprime el PDF en el folio;
  - cualquier cambio en la forma de las respuestas que me diste en el resumen anterior.
