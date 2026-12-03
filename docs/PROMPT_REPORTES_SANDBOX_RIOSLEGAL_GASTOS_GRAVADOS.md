# Prompt para Claude Code en ReportesRiosLegal: gastos gravados y espera de la v3

Contexto: 15 de las 43 facturas en borrador quedaron por debajo de su nota por USD 3,137.62. El servicio de
migración confirmó que es un cargo de "Gastos gravados" guardado como monto global de la nota. Acompaña a
[PROMPT_MIGRACION_SQL_RIOSLEGAL_V3.md](PROMPT_MIGRACION_SQL_RIOSLEGAL_V3.md).

---

Sobre las 15 facturas por revisar: la diferencia es un cargo de "Gastos gravados" que el sistema anterior guardaba
como monto global de la nota, sin detalle ni descripción. Te paso `notas_gastos_sin_detalle_2026-12-03.csv` (nota,
importe_sin_itbis, itbis).

1. A cada una de esas 15 Invoices, mientras siga en borrador, agrégale una línea "Gastos gravados" por
   importe_sin_itbis con ITBIS 18%. Usa un artículo de Books para ese concepto; si no existe, dime y lo creo.
   Candado: el total de Books debe quedar igual al total de la nota, al centavo. Primero enséñame 2 en vista previa.

2. NO empieces la fase 4 todavía. Viene una exportación v3 que agrega:
   - el abogado CPEREZ (inactivo) y unos 16 asuntos inactivos con sus tiempos (56 más);
   - en 09, columnas de gastos gravados, saldo y pagado para las 70 notas.

   Cuando llegue, carga los catálogos y proyectos nuevos con el mismo cargador (es idempotente) y ajusta la fase 5
   para que la línea de gastos gravados salga de la columna, no de un parche.

3. Sigue pendiente explicarme la diferencia entre los ~2,383 tiempos que vas a subir y los 2,396 del CSV.

4. Pagos parciales: con la v3 sabrás cuáles notas ya tienen pagos. No registres nada; propónme cómo dejarlos en
   Books (las Invoices en borrador no aceptan pagos).
