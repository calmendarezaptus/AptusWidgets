# Prompt para el servicio de migración (Ríos Legal): fechas de pago e ITBIS retenido

Contexto: la v3 (`migracion_v3_2026-12-03`) trae `saldo` y `pagado` para las 70 notas, con 9 pagos parciales en
USD. No trae las fechas de los pagos, y en 7 de las 9 el saldo es exactamente el ITBIS de los honorarios.

---

Gracias por la v3. Decisiones: los 5 asuntos sin tiempos (0449.0142–0144, 0384 y 0385) no se agregan. Las 41
notas sin detalle se van a crear con una línea de honorarios y otra de gastos gravados cuando aplique.

Para las 9 notas con pagos parciales (8376, 8482, 8584, 9265, 9266, 9267, 9660, 9705 y 9782), con solo SELECT:

1. **Cada pago aplicado**: un CSV `pagos_notas_<fecha>.csv` con nota, fecha del pago, importe, moneda, forma de
   pago, referencia o número de recibo, y la tabla y el campo de donde sale. Si una nota tiene varios pagos, una
   fila por pago. La suma por nota debe dar la columna `pagado` de la v3.

2. **¿El saldo es ITBIS retenido?** En 8584, 9265, 9266, 9267, 9705, 9782 (y en parte 9660) el saldo es
   exactamente el ITBIS de los honorarios. Revisa si el sistema anterior registra retenciones (tipo de
   transacción, campo de retención, comprobante de retención, nota de crédito) y dime para cada una de las 9 si
   el saldo es:
   - retención de ITBIS (o de ISR) que el cliente hizo;
   - saldo realmente pendiente de cobro;
   - o no se puede saber con la base.

3. **El patrón en general**: ¿hay otras notas, migradas o no, ya pagadas, donde el cliente haya dejado sin pagar
   justo el ITBIS? Solo el conteo por año, para saber si es costumbre de algunos clientes.

4. **8482** (saldo 600 de un total de 5,900): no sigue el patrón. Dime qué hay detrás.

No cambies la v3. Si para esto necesitas una consulta nueva, regístrala en MAPEO.md §16.
