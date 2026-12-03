# Prompt para Claude Code en ReportesSandbox: instancia nueva y migración de datos (Ríos Legal)

Quiero migrar los datos del sistema anterior de **Ríos Legal** (República Dominicana) a una **instancia nueva** de
ReportesSandbox, contra **su propia org de Zoho Books**. Es la misma operación que hicimos con RVA: **reutiliza la
instancia `ReportesRVA` y su cargador (`migrar.js`) como base**, con lo que ya aprendimos ahí. Ni el sandbox
`sandbox-wip` ni la instancia de RVA se tocan.

| Dato | Valor |
|---|---|
| Org de Books destino | `<ORG_RIOS_LEGAL>` (cuenta nueva, Donatello ya activo para ella) |
| Datos a migrar | `migracion_v2_2026-12-01` (mismo formato v2 que RVA, CSV UTF-8 con BOM). Los subo al servidor; dime en qué carpeta los quieres. |
| Volumen | 160 clientes, 5 niveles, 10 abogados (6 activos, 4 inactivos), 446 proyectos, 36 tarifas, 20 conceptos de gasto, 2,396 tiempos (2,199 WIP + 197 ligados a notas), 97 gastos (79 WIP + 18 ligados), 70 notas por cobrar. `10_notas_por_facturar_cfdi.csv` viene **vacío**: no hay CFDI en República Dominicana. |
| Totales de control | `00_control.txt` y el cuadre factura por factura en `00_cuadre_notas.csv`, en la misma carpeta |

Reglas de trabajo de siempre: **toda escritura a Books necesita mi aprobación**, primero con vista previa;
respaldo de la base antes de cada fase; nunca crear usuarios de Books; nunca mandar correos a clientes.

## Qué cambia frente a RVA

1. **Dos monedas: USD y DOP.** Clientes (153 USD / 7 DOP), proyectos (435 / 11), tarifas (25 / 11), tiempos
   (2,381 / 15) y notas (68 / 2). Cada registro conserva su moneda; **nunca se suman USD y DOP** en reportes ni en
   el cuadre. El cliente en Books lleva la moneda del CSV. Si un proyecto o tiempo trae una moneda distinta a la de
   su cliente, repórtalo antes de cargar.
2. **Sin CFDI.** El módulo CFDI queda **apagado** en esta instancia: no aparece el menú y no se timbra. La fase 5b
   de RVA no aplica.
3. **Impuesto: ITBIS 18%**, no IVA 16%. 50 de las 70 notas cumplen total = honorarios × 1.18; en las demás la
   diferencia son gastos. Los clientes extranjeros que no lleven ITBIS me los listas para decidir; no lo supongas.
4. **RNC en lugar de RFC.** La columna `rfc` del CSV trae el **RNC** (o cédula; `0415` trae un CIF español).
   `regimen_fiscal` y `residencia_fiscal` vienen vacíos en los 160: no se exigen. 12 clientes no tienen RNC:
   repórtalos, no inventes valores.
5. **Tarifas de 3 tipos** (en RVA eran solo por abogado):
   - 14 por **nivel** (`tipo_abogado`, sin abogado),
   - 9 por **abogado**,
   - 13 por **abogado y proyecto**.

   Cárgalas en el nivel que corresponda de las reglas de tarifa del sistema y enséñame cómo quedó cada tipo antes de
   aplicar. Después repórtame la cobertura (`/api/tarifas/cobertura`) por moneda.
6. **Ningún tiempo trae tarea** (los 2,396). Todos toman la **tarea estándar por omisión**, la misma que usamos en
   RVA (`General` o la que quedó). Confírmamela.
7. **Mucho tiempo no facturable**: 1,006 de 2,396. Entran como vienen (`facturable = 0`) y van a Books como no
   facturables.
8. **Abogados inactivos** con tiempos: KALEJO (158), MPAYANO (26), PFIGUEROA (8) y MARGARITAA (1). Entran con
   `activo = 0` y sus tiempos se respaldan igual que en RVA (usuario de Books por omisión + `[Nombre]` en la nota),
   salvo que yo les cree usuario. Dime cuántos tiempos quedan en ese caso.

## Fase 0: la instancia nueva

1. Copia de la instancia de RVA. Propuesta: carpeta `/var/www/html/NodeProyects/ReportesRiosLegal`, pm2
   `reportes-rioslegal`, puerto `3213`, ruta pública `/reportes/rioslegal` (mismo esquema de token). Revisa antes que
   el puerto esté libre; si ves un nombre mejor, dímelo.
2. Base **limpia**: esquema y migraciones de `db.js`, sin datos `[DEMO]` (`/demo` y `/api/demo/sembrar`
   deshabilitados) y **sin nada de RVA**.
3. `config.js` propio: org `<ORG_RIOS_LEGAL>`, Donatello para esa org, IDs de campos personalizados **de la org nueva**,
   CFDI apagado, impuesto ITBIS 18%. Si en Books faltan "Clave Asunto" del proyecto o razón social / RNC del contacto,
   dime cuáles y los creo yo, o pídeme permiso para crearlos.
4. Cron de respaldo y de `reintentarBooks.js` para esta instancia, con logs separados.
5. El cambio en Apache (`ProxyPass` nuevo) me lo enseñas antes de aplicarlo.
6. Diagnóstico de la org nueva, **solo lectura**:
   - plan y límite diario de llamadas a la API;
   - moneda base y si USD y DOP están habilitadas;
   - impuestos (que exista ITBIS 18%);
   - usuarios existentes, idiomas y numeración de facturas.

   Con eso calcula el presupuesto de llamadas y cuántos días toma el respaldo.

**Alto aquí**: repórtame el diagnóstico y lo que tengo que crear a mano en Books (usuarios de los 6 abogados activos,
moneda, impuesto, campos, artículos).

## Fase 1: cargador

El mismo `migrar.js` de RVA: idempotente por `legacy_recid`, `--simular` por omisión, `--aplicar`, `--books`,
`--max-llamadas N`, bitácora en `migracion_log` y primero contra una copia aislada de la base. Ajustes:

- moneda por registro (USD/DOP) en todas las fases;
- los 3 tipos de tarifa del punto 5;
- que acepte `10_notas_por_facturar_cfdi.csv` vacío sin fallar.

Si al copiarlo encuentras algo que en RVA se resolvió a mano o se corrigió después, inclúyelo y dímelo.

## Fase 2: catálogos locales (sin Books)

Niveles (`02`, 5) → conceptos de gasto (`06`, 20) → tarea estándar por omisión.

## Fase 3: clientes, abogados y proyectos (escribe en Books)

1. **Clientes** (`01`, 160) → contactos de Books con su moneda, idioma, email, país y RNC, y la clave del cliente en
   el campo que corresponda. Antes de crear, busca duplicados por RNC o nombre y repórtalos. Llena `clientes_config`
   (idioma, ITBIS salvo los que te indique).
2. **Abogados** (`03`, 10) → enlazados **por email** al usuario de Books que yo habré creado. Sin usuario: repórtalo.
3. **Proyectos** (`04`, 446) → todos en Books con `crearProyectoEnBooks`, ligados a su contacto, con "Clave Asunto" =
   `codigo` (p. ej. `0013.0047`), su moneda, `tipo_cobro` (todos `horas`) e idioma. Asigna los usuarios de los
   abogados con tiempos en cada proyecto.
4. **Tarifas** (`05`, 36), como en el punto 5, y el reporte de cobertura.

## Fase 4: tiempos y gastos (escribe en Books)

Igual que RVA:
- la tarifa **no se recalcula** (`tarifa_nivel = 'migracion'`, `tarifa_id = NULL`);
- fechas, horas, descripciones, `facturable` y `liberado` como vienen;
- validaciones relajadas **solo** en el cargador;
- los tiempos con `nota` quedan pendientes de ligarse en la fase 5;
- proyectos con aprobación de horas (code 20102) reportados antes de cargar;
- gastos solo locales;
- respaldo a Books por lotes dentro del presupuesto diario.

## Fase 5: notas por cobrar (`09`, 70): Prebill + Invoice en borrador

Igual que la 5a de RVA: Prebill del cliente **en la moneda de la nota**, flujo normal hasta *Facturada*, Invoice en
borrador con `time_entry_ids`, `reference_number = Prebill-N`, número de nota en `legacy_nota` y fecha = `fecha` de
la nota. Candado: subtotal = `honorarios` y total = `total`. Si no cuadra, la nota se queda en Autorizada y me la
reportas; no metas ajustes.

Según `00_cuadre_notas.csv` vienen 3 grupos:
- **20 cuadran exacto**: van por el flujo normal.
- **41 sin tiempos ni gastos ligados** (cobro fijo; 43 si cuentas las 2 que solo traen gastos). En RVA eran
  excepciones y aquí son la mayoría. Propónme cómo crearlas. Mi idea es una Invoice en borrador con una línea de
  honorarios por el importe de `honorarios`, el concepto de la nota y el ITBIS que corresponda, todavía con la
  Prebill. Enséñame 2 o 3 en vista previa antes de aplicar.
- **El resto, con diferencia** (las 6 con registros rechazados y la que incluye gastos): repórtamelas con el
  detalle y no las factures hasta que lo decida.

## Fase 6: cuadre final

El mismo reporte de RVA contra `00_control.txt`, **separado por moneda** en cada total:
- conteos por catálogo: CSV vs local vs Books;
- tiempos: horas e importe, WIP vs ligados a notas, `books_estado`;
- gastos por tipo;
- notas por cobrar: CSV vs Books, con la lista de las que no cuadran.

## Qué no cambia

- `sandbox-wip`, `ReportesRVA` y sus bases: ni se leen ni se escriben desde la instancia nueva (solo se copia el
  código).
- La API y las reglas de negocio para la captura normal. Lo relajado vale solo para el cargador.
- No se crean usuarios de Books ni se mandan correos a clientes.

Al terminar cada fase: qué hiciste, qué quedó pendiente, cuántas llamadas a Books usaste y lo que necesitas de mí.
