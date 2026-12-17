# Prompt para ReportesSandbox: bitácora del usuario de Zoho

> Para la sesión del servidor de aptuslegal.app. Diseño completo en `docs/DISENO_AUTH_ZOHO.md` §8.
> Empieza solo en **Sandbox** (`/reportes/sandbox-wip`). No toques ReportesSandboxECLegal.
> No cambies el token general ni la configuración de Apache.

## Qué ya llega

Desde el 2026-12-17, las funciones de Catalyst agregan estos encabezados a cada llamada hacia
`/reportes/<instancia>/api`, cuando el usuario entró con Zoho:

| Encabezado | Valor |
|---|---|
| `X-Aptus-Usuario-Id` | ID del usuario en Books (solo dígitos) |
| `X-Aptus-Usuario-Email` | correo, codificado con `encodeURIComponent` |
| `X-Aptus-Usuario-Nombre` | nombre, codificado con `encodeURIComponent` |

Si la llamada no trae usuario, no hay encabezados. Hoy las funciones están en modo `observar`, así que
la mayoría de las llamadas todavía llega sin ellos. ReportesSandbox puede confiar en estos encabezados
porque solo las funciones tienen el token de la instancia.

## Qué hacer

1. **Tabla de bitácora**, con nombre sugerido `bitacora_usuario`:
   - `id`, `fecha` (UTC), `instancia`, `usuario_id`, `usuario_email`, `usuario_nombre`;
   - `accion` (`cfdi.timbrar`, `cfdi.cancelar`, `tiempo.crear`, `tiempo.editar`, `gasto.crear`,
     `prebill.crear`, `prebill.facturar`, `prebill.deshacer`, …);
   - `entidad`, `entidad_id`, `resultado` (`ok` / `error`), `detalle` (texto corto, sin tokens).
2. **Registrar** el renglón en cada escritura de esas rutas, con los encabezados decodificados. Sin
   usuario, se guarda con `usuario_id` vacío; **no se rechaza todavía**.
3. **Lectura** solo para administradores: `GET /bitacora?desde&hasta&usuario_id&accion`, paginada.
4. **Pruebas:**
   - una escritura con encabezados guarda el usuario;
   - sin encabezados, se guarda vacío;
   - un nombre con acentos se decodifica bien;
   - nunca se guarda el token.
5. **No hacer todavía:** rechazar escrituras sin usuario. Eso se activa solo cuando Carlos pase las
   funciones a `exigir` para esa instancia.

Al terminar en Sandbox, reporta qué tabla y qué rutas quedaron. Las demás instancias van después (RVA,
Ríos y Ava Firm; EC Legal con aprobación aparte).
