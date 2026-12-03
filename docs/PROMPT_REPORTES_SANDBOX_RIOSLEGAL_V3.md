# Prompt para Claude Code en ReportesRiosLegal: v3, gastos gravados y pagos parciales

Contexto: respuesta a la propuesta del servidor del 3-dic (gastos gravados en 15 facturas, fase 4 en espera,
propuesta de pagos parciales). La v3 ya existe (`migracion_v3_2026-12-03`). Acompaña a
[PROMPT_MIGRACION_SQL_RIOSLEGAL_PAGOS.md](PROMPT_MIGRACION_SQL_RIOSLEGAL_PAGOS.md).

---

Gracias. Respuestas:

## 1. Gastos gravados en las 15 facturas

- El CSV ya no hace falta: subí la v3 a `/home/ubuntu/migracion-rioslegal/migracion_v3_2026-12-03/`. Su `09` trae
  `gastos_gravados` e `itbis_gastos` para las 70 notas. Usa esas columnas y compáralas contra tu tabla; si alguna
  fila no coincide, repórtala y no la apliques.
- Creé en Books los artículos **"Gastos gravados"** y **"Taxable expenses"**, los dos con ITBIS 18 %. Usa el que
  corresponda al idioma del cliente, igual que con HONORARIOS PROFESIONALES / PROFESSIONAL FEES. En la 10279 la
  descripción también va en inglés ("Taxable expenses").
- Las 2 vistas previas (9267 y 10279) están bien. Aplica las 15 con el procedimiento que describiste (leer antes,
  enviar todas las líneas, candado al centavo y revertir si no cuadra). Al terminar, dame la lista con el total de
  Books contra el total de la nota.

## 2. Carga de la v3

Carga con el mismo cargador, en `--simular` primero:
- el abogado CPEREZ, inactivo (sin usuario de Books: usuario por omisión con `[Nombre]` en la nota);
- los 11 asuntos nuevos, inactivos en Books, ligados a su cliente y con su Clave Asunto;
- los 56 tiempos nuevos: 2,452 en total.

Enséñame el resumen de la simulación (qué es nuevo y qué ya existía) antes de `--aplicar`.

## 3. Fase 5 con la v3

- Las 41 notas sin detalle: una línea de honorarios y, si `gastos_gravados > 0`, una de gastos gravados, cada una
  con ITBIS 18 %. Es lo que ya hiciste; solo que ahora sale de la columna.
- Las 27 notas con tiempos: tiempos y gastos ligados como en RVA. Según el servicio de migración, las 4 con gastos
  gravados (8489, 10048, 10146 y 10155) ya traen su detalle en 08, así que **no** les agregues la línea de la
  columna: estarían duplicadas. El candado lo confirma.
- Los 9 conteos que no cuadran por los 38 gastos en 0 que quedaron fuera no son error: no los reportes como
  diferencia de importe.

## 4. Fase 4

Sigue en espera hasta que te avise que creé los usuarios de Books de los 7 abogados activos. Mientras, lístame los
5 tiempos duplicados exactos (legacy_recid, fecha, abogado, proyecto, horas y descripción).

## 5. Pagos parciales: todavía no

Las 9 notas se migran **por el total, con su pago registrado**, no solo por el saldo. Pero no registres nada
todavía:
- En 7 de las 9 el saldo es exactamente el ITBIS de los honorarios. Estoy confirmando con Ríos Legal si es **ITBIS
  retenido** por el cliente. Si lo es, el saldo no es una deuda y se registra distinto (retención, no cobro).
- Estoy pidiendo las fechas reales de los pagos al servicio de migración.
- Decisiones provisionales, para que prepares la vista previa:
  - **Cuenta:** una cuenta puente "Pagos migración" (no el banco real). Si no existe, dime y la creo.
  - **Tipo de cambio:** el de la factura, para no generar diferencia cambiaria.
  - **Referencia:** "Migración nota N", como propusiste.
- La 8376 (saldo de USD 0.01) se migra igual que las demás, con su centavo de saldo. No lo ajustes.

## 6. Margarita Almonte pasa a activa

Margarita Almonte (MARGARITAA) pasa a activa: `activo = 1` en local. Tendrá usuario de Books
(`m.almonte@rioslegal.com`), así que en la fase 4 se enlaza por email como los demás activos. Ahora son 7 usuarios,
no 6.

Cuando tengas lo del punto 1 y la simulación del punto 2, repórtame con las llamadas usadas.
