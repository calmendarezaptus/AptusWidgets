# Prompt para Claude Code en el server: diseño original del WIP y del Reporte 03 de ReportesAptus

En el servidor están ReportesAptus (`/var/www/html/NodeProyects/ReportesAptus`) y ReportesSandbox
(`/var/www/html/NodeProyects/ReportesSandbox`, que tiene copias textuales de `template.js`, `group.js`,
`htmlTreeCollapse.js` y `moneyFormat.js`).

Necesito un **paquete de referencia** con cómo se ven y cómo funcionan dos reportes originales de ReportesAptus:
el **WIP** y el **Reporte 03 (Ingresos)**. Con él voy a rehacer las pantallas de esos reportes en Zoho Catalyst.
Esas pantallas ya leen los datos de `/wip` e `/ingresos` de la API de ReportesSandbox. Hoy se ven bien, pero
para consultar toda la información hay que hacer demasiado scroll; quiero que se parezcan lo más posible al
original (tabla densa, grupos que se contraen), conservando los colores y la tipografía de Aptus.

**Esto es solo de lectura.** No se cambia código, base de datos ni configuración de ningún proyecto.

## Reglas

- **No modifiques** ReportesAptus ni ReportesSandbox. No reinicies procesos de pm2.
- **Sin datos reales de clientes.** Los HTML y las capturas salen de una de estas dos formas:
  - **Preferido:** con los datos de prueba del sandbox (por ejemplo, la copia aislada de
    `tests/copia-aislada.sh`).
  - **Si un reporte solo se puede generar con datos reales:** sustituye todos los nombres de clientes,
    proyectos, abogados y usuarios, y todas las descripciones y números de factura, por textos de ejemplo
    ("Cliente A", "Proyecto A-1", "Abogado 1"…). Multiplica los montos por un factor fijo que no digas en el
    paquete.
- **Sin secretos.** Nada de `config.js`, tokens, `.env`, URLs con `token=`, organizaciones de Books ni
  correos. Revisa el paquete completo con `grep` antes de entregarlo.
- Del código, copia solo lo de **presentación**: plantillas, CSS, JS del navegador y formato. Nada de acceso
  a Books ni a la base de datos.

## Qué incluir

Todo dentro de `/home/ubuntu/paquetes/reportes-aptus-diseno/`.

### 1. `html/`: los reportes ya generados

- `wip.html` y `reporte03.html` deben abrir solos en un navegador, sin servidor: con el CSS y el JS dentro
  del archivo o en una carpeta junto a él con rutas relativas.
- Si un reporte tiene varias vistas o pestañas, un archivo por vista (por ejemplo `reporte03-resumen.html`
  y `reporte03-detalle.html`).
- Que lleven suficientes datos para que se vea cómo agrupa: varios responsables, clientes, proyectos y al
  menos dos monedas.

### 2. `capturas/`: imágenes PNG con Puppeteer

Usa el Puppeteer de ReportesAptus, con ventana de **1440 px de ancho** y página completa.

| Reporte | Capturas |
|---|---|
| WIP | (a) recién cargado, (b) abierto al nivel de clientes, (c) con el detalle de un proyecto abierto |
| Reporte 03 | cada sección o vista; si tiene grupos, cerrado y abierto |

Agrega también una captura de cada reporte a **1920 px**.

### 3. `codigo/`: la presentación tal cual

- Los archivos completos: `template.js`, `group.js`, `htmlTreeCollapse.js`, `moneyFormat.js`, y las
  plantillas, CSS y JS del navegador que usan el WIP y el Reporte 03 en ReportesAptus.
- Si la copia de ReportesSandbox difiere de la de ReportesAptus, incluye las dos y dilo.

### 4. `ESPECIFICACION.md`: cómo funciona cada reporte

Este documento es lo más importante. Para **cada reporte** describe:

1. **Columnas en orden.** Para cada columna:
   - el título que se ve;
   - de qué dato sale;
   - el formato (decimales, separador de miles, símbolo o código de moneda, negativos, fechas);
   - la alineación y el ancho aproximado.
2. **Agrupación:** los niveles (por ejemplo responsable → cliente → proyecto → renglón), qué muestra la fila
   de cada nivel y qué subtotales lleva en cada columna.
3. **Estado inicial:** qué está abierto y qué cerrado al cargar.
4. **Interacciones:** contraer y expandir (por fila, por nivel, todo), ordenar, buscar o filtrar, imprimir o
   PDF, exportar. Explica cómo se activa cada una.
5. **Totales:** dónde aparecen (arriba, abajo, fijos al hacer scroll) y cómo se manejan varias monedas (si se
   suman, si se convierten o si se muestran por separado).
6. **Detalles visuales que ayudan a leer:**
   - encabezado o primera columna fijos;
   - colores de los niveles y de los estados;
   - sangrías;
   - altura de fila y tamaño de letra;
   - rayado de filas;
   - cómo se marcan los montos especiales.
7. **Correspondencia con la API JSON.** Para cada columna y subtotal, en qué campo de la respuesta de
   `GET /wip` o `GET /ingresos` de ReportesSandbox está ese dato. Señala lo que el original muestra y la API
   **no** devuelve, y lo que se calcula de otra forma.

### 5. `README.md`

Qué hay en cada carpeta. Cuál fue la fuente de datos de los HTML y las capturas (copia aislada del sandbox,
o datos reales sustituidos). Y cualquier diferencia que hayas notado entre el WIP original de ReportesAptus y
la copia de ReportesSandbox.

## Entrega

1. Empaqueta todo en `/home/ubuntu/paquetes/reportes-aptus-diseno.tar.gz`.
2. Confirma el resultado de la revisión de secretos y de datos reales: qué buscaste y que no quedó nada.
3. Dime el tamaño del archivo.
