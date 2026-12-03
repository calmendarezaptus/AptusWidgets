# Prompt para Claude Code en ReportesSandbox: revisión completa de funcionalidad y consistencia

En ReportesSandbox (`/var/www/html/NodeProyects/ReportesSandbox`, pm2 `sandbox-wip`) quiero una **revisión
completa**, para encontrar errores, inconsistencias y puntos frágiles antes de seguir agregando funciones.
Primero **reporta**; corrige solo lo que cumpla las reglas de abajo.

## Contexto

Ya hay 22 pantallas en producción (Zoho Catalyst) que dependen de esta API a través de 8 funciones: tiempos,
gastos, honorarios fijos, consolidado, configuración, Prebills, reportes y CFDI. El 2026-12-03 revisamos
desde fuera, en la org `636939444`:
- Todas las lecturas responden 200 con datos.
- Las validaciones responden 400 con `stage`.
- CORS está bien para los 22 dominios.

**Lo que no se ha revisado a fondo son las escrituras, los cambios de estado y la consistencia de los datos.**
Ahí es donde más importa esta revisión.

## Reglas

- Pruebas **solo** con `bash tests/copia-aislada.sh` (puerto 3299, `BOOKS_SOLO_LECTURA=1`). Nunca contra el
  servicio ni contra la base real.
- `node respaldo.js` antes de cualquier cambio de base.
- **No escribe en Books.** No toques ReportesSandboxECLegal.
- Sigue las reglas de §12 de `CONTEXTO.md`: lógica de Prebill solo en `prebillLogic.js`, armado de factura
  solo en `facturacion.js`, migraciones idempotentes en `db.js`, ruta nueva → `consola.js#RUTAS`.
- **El contrato no cambia sin preguntar.** Las rutas de abajo, sus campos de respuesta y el formato de error
  (`error`, `stage`, `outcome_unknown`; 404 con `stage` = "el registro ya no existe") los usan las pantallas.
  Agregar campos opcionales está bien. Quitar o renombrar campos, cambiar tipos o códigos de estado, o
  volver obligatorio algo que hoy es opcional va a la sección "Requiere decisión" del reporte, sin aplicarse.

### Qué puedes corregir directamente

Errores claros que no cambian el contrato. Por ejemplo:
- Un 500 que debería ser un 400 con mensaje.
- Una validación faltante.
- Un redondeo inconsistente entre la web y la API.
- Una transacción que deja datos a medias.
- Una consulta lenta.

Cada corrección lleva su prueba en `tests/` y la suite completa debe seguir pasando.

### Qué solo se reporta

- Cambios de reglas de negocio.
- Cambios de contrato.
- Cualquier cosa que toque Books.
- Limpieza de datos de la base real.

## Rutas que usan las pantallas (contrato que se conserva)

| Área | Rutas |
|---|---|
| Captura | `tiempos`, `gastos` (+ `/:id/reembolso`), `cargos-fijos`, `igualas/generar`: GET, POST, PATCH, DELETE |
| Catálogos | `clientes`, `proyectos`, `abogados`, `tipos-abogado`, `tareas-estandar`, `categorias-gasto`, `responsables` (+ `/resolver`), `tarifas` (+ `/resolver`, `/cobertura`), `zoho/usuarios`, `zoho/articulos`, `zoho/impuestos` |
| Despacho | `config-despacho` (+ `/restablecer`), `conceptos-factura` (+ `/faltantes`, `/crear-en-books`), `clientes/:id` (config) |
| Liberación | `POST liberaciones`, `GET liberado-disponible` |
| Prebills | `prebills` (GET, POST), `prebills/:id` (GET, DELETE), `/:id/{disponible,movimientos,vista-factura,edicion,formato}`, `PATCH /:id/{lineas,descuento-ajuste,tipo-cambio,idioma}`, `POST /:id/estado`, `POST /:id/deshacer-factura`, `prebills/generar` y `/generar/vista-previa` |
| Reportes | `reportes`, `wip`, `ingresos`, `formatos/estado-cuenta`, `formatos/ledes/:id`, `facturas-cfdi` |
| CFDI | `cfdi` (+ `/:id`, `/:id/estatus`, `/:id/cancelable`, `POST /:id/cancelar`), `cfdi/pendientes`, `cfdi/proveedor`, `cfdi/preparar/:id`, `POST cfdi/timbrar`, `cfdi/complemento/preparar/:id`, `POST cfdi/complemento`, `pagos-por-complementar` |

## Qué revisar

1. **Flujo de punta a punta en la copia aislada:**
   1. Capturar tiempo, gasto y honorario fijo.
   2. Liberar.
   3. Generar la Prebill (manual y masiva, agrupación por cliente y por proyecto).
   4. Editar líneas, descuento, ajuste, tipo de cambio e idioma.
   5. Cambiar de estado.
   6. Ver la vista de factura y los formatos.
   7. Preparar el CFDI y el complemento de pago.

   En cada paso verifica que los totales coincidan entre `GET /prebills/:id`, `vista-factura`, el formato
   impreso, LEDES y los reportes (WIP, ingresos, estado de cuenta).
2. **Estados y transiciones de la Prebill:**
   - Que no se pueda llegar a un estado inválido.
   - Que deshacer la factura regrese todo como estaba.
   - Que una línea nunca quede en dos Prebills.
   - Que `liberado`, `facturado` y `prebill_id` sean coherentes. Busca en la base real (solo lectura)
     registros que no lo sean y reporta cuántos y cuáles.
3. **Dinero:**
   - Redondeo a 2 decimales en un solo lugar.
   - Moneda y tipo de cambio.
   - IVA y gastos gravados.
   - Descuento y ajuste en monto y en porcentaje.
   - Tarifas por nivel, abogado, cliente y proyecto, según `tarifas/resolver`: nunca inventar una tarifa.
4. **Validación y errores:**
   - Cada ruta de escritura con cuerpo vacío, tipos incorrectos, IDs inexistentes, IDs de otro cliente o de
     otra moneda, y fechas inválidas.
   - Resultado esperado: 400 o 404 con mensaje y `stage`, nunca 500 ni HTML.
   - Revisa `pm2 logs sandbox-wip` de los últimos días y agrupa los errores reales que aparezcan.
5. **Concurrencia e idempotencia:**
   - Doble envío de `prebills/generar`, `POST /:id/estado`, `cfdi/timbrar` y `liberaciones`.
   - Escrituras de varios pasos sin transacción.
6. **Borrados:** que §5.8 de `CONTEXTO.md` se cumpla en la API igual que en la web, y que borrar no deje
   huérfanos.
7. **Web contra API:** que las dos llamen a las mismas funciones y respondan igual ante el mismo caso.
8. **Rendimiento:**
   - Tiempos de respuesta de cada GET.
   - `GET /clientes` devuelve unos 2,570 registros completos en cada pantalla: evalúa si conviene un modo
     ligero (campo opcional, sin cambiar la respuesta por omisión).
   - Cachés que puedan servir datos viejos después de una escritura.
9. **Huecos de §11 de `CONTEXTO.md`:** confirma si siguen abiertos y qué tan riesgoso es cada uno.

## Entregable

Un archivo `docs/AUDITORIA_2026-12.md` en ReportesSandbox con:

1. **Resumen:** cuántos hallazgos hay por severidad y si hay algo urgente.
2. **Hallazgos**, ordenados del más grave al menor:
   - **Severidad:**
     - *crítico*: datos o dinero incorrectos, o pérdida de datos.
     - *alto*: una pantalla falla.
     - *medio*: inconsistencia.
     - *bajo*: mejora.
   - **Ruta o archivo con línea.**
   - **Cómo reproducirlo** en la copia aislada.
   - **Qué pasa y qué debería pasar.**
   - **Estado:** *corregido* (con el commit), *requiere decisión* (con tu recomendación) o *pendiente*.
3. **Datos inconsistentes en la base real:** consulta, conteo e IDs. No se corrigen; solo se listan.
4. **Pruebas:** resultado de `regresion`, `pantallas`, `despacho` y `formatos` antes y después, y las
   pruebas nuevas que agregaste.

No reinicies `sandbox-wip` hasta que todo pase en la copia aislada. Al terminar, dime qué cambios necesitan
reinicio.
