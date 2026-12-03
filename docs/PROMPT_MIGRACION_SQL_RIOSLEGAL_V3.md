# Prompt para el servicio de migración (Ríos Legal): exportación v3

Contexto: la v2 (`migracion_v2_2026-12-01`) dejó fuera los tiempos de CPEREZ y de algunos asuntos de 0449, y 15
notas sin tiempos traían un cargo de "Gastos gravados" (`bills.taxable_disb_amount`) que no venía en el CSV
(detalle en `notas_gastos_sin_detalle_2026-12-03.csv`).

---

Gracias, queda claro. Decisiones y lo que necesito:

1. CPEREZ entra como abogado inactivo, con sus tiempos aprobados. Los asuntos 0449.0141–0147, 0449.0380–0386,
   0390.0028 y 0169.0075 se dan de alta como inactivos, con sus tiempos. Igual que con KALEJO. Los gastos en 0
   siguen fuera.

2. Saca una exportación nueva, `migracion_v3_<fecha>`, sin tocar la v2, con:
   - 03, 04 y 07 con lo del punto 1;
   - en 09, columnas nuevas para las 70 notas: `gastos_gravados` (`bills.taxable_disb_amount`), `itbis_gastos`
     (`bills.disbursements_tax_amount`), `gastos_no_gravados` (si existe ese campo), `saldo` (saldo actual en SQL)
     y `pagado` (total - saldo);
   - el cuadre de `00_cuadre_notas.csv` recalculado, ahora contra honorarios + gastos_gravados +
     gastos_no_gravados, separado por moneda.

3. Con la v3, dime:
   - cuántas de las 70 notas traen gastos_gravados sin detalle en 08;
   - cuántas tienen pagos parciales y por cuánto, por moneda;
   - qué notas siguen sin cuadrar y por qué.

Todo con solo SELECT. No cambies decisiones ya tomadas sin preguntarme.
