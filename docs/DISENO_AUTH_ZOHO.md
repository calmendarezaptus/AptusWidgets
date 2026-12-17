# Diseño: "Entrar con Zoho" verificado en las funciones (opción A)

> 2026-12-17. **Solo diseño:** no hay código ni despliegue todavía. El acceso público sigue igual
> hasta que se encienda el modo `exigir` (§6). Reemplaza la decisión 6 de `CONTEXTO_CATALYST.md`
> ("las funciones no validan quién llama") cuando se termine el despliegue.

## 0. Estado de la implementación (2026-12-17)

**Hecho:**

| Paso | Estado |
|---|---|
| Verificador `shared/catalyst-core/src/pase.js` | Copiado a las 8 funciones. Pruebas en `shared/catalyst-core/tests/pase.test.js` |
| Funciones | Desplegadas. **Solo Sandbox (`636939444`) en `observar`**; las demás organizaciones quedan en `apagado` (decisión de Carlos, 2026-12-17). Se cambia con `APTUS_AUTH_ORGS`; el valor por omisión está en `pase.js`. Nada se bloquea. Todas responden `GET /:org/auth/yo` |
| Login | Rutas `/auth/login` y `/auth/callback` **dentro de `aptus_settings_services`** (`services/LoginZohoService.js`, pruebas en `tests/login.test.js`) |
| Llave de firma Ed25519 `k1` | La privada solo está en el `.env` de `aptus_settings_services` (git la ignora; viaja en el paquete de deploy como `AUTH_TOKEN`). La pública está en `pase.js` |
| Pantallas | 21 pantallas, todas menos Inicio, que no llama funciones. Tienen `src/lib/sesion.ts` (envuelve `fetch`) y `src/components/SesionZoho.tsx` (indicador en la esquina). Publicadas. El indicador solo aparece en Sandbox (`VITE_AUTH_ORGS`, por omisión `636939444`) |
| Encabezados a ReportesSandbox | `X-Aptus-Usuario-Id/-Email/-Nombre` ya se mandan cuando la llamada trae pase. El servidor todavía no los guarda (§8) |

**Cambios respecto al diseño:**
- No hay función nueva `aptus_auth_services`. El login vive en `aptus_settings_services`: así no hace falta otro repo ni otro proyecto, y la llave privada queda en una sola función.
- Para saber quién entró se usa `GET /books/v3/users` con el token del usuario y `is_current_user`, en lugar de `users/me`. Ese campo se confirmó en Books.
- CORS: Catalyst acepta el encabezado `X-Aptus-Pase` en el preflight; se probó el 2026-12-17.

**Login real probado en Sandbox (2026-12-17):** con la app OAuth "Aptus Widgets" y el permiso `ZohoBooks.settings.READ`, la ventana entregó el pase. `GET /636939444/auth/yo` de `aptus_cfdi_services` devolvió el usuario de Books (uid, correo, rol) con modo `observar`.

**Falta:**
3. Probar Sandbox una semana en `observar` y decidir si pasa a `exigir`.
4. Bitácora en el servidor (§8).
5. `exigir`, solo con aprobación de Carlos.

**Dirección de regreso registrada en Zoho:**
`https://settingsforaptusfinancials-730085095.development.catalystserverless.com/server/aptus_settings_services/auth/callback`

## 1. Problema y meta

Hoy las 8 funciones de Catalyst solo revisan que el `organization_id` de la ruta sea numérico
(`isValidOrganizationId` en `shared/catalyst-core/src/http.js`). Quien tenga la URL de una función y
un `organization_id` puede leer y operar. Por ejemplo, el 2026-12-16 se leyeron los CFDI de Ava Firm
con `curl`, sin ninguna credencial. CORS no protege nada aquí: solo limita a los navegadores de otros
sitios, no a scripts.

**Meta:**
- Cada llamada a una función debe probar que la hace un usuario activo del Books de esa organización.
- La función debe conocer su identificador (ID de usuario de Books, correo, nombre y rol).
- Ese usuario debe llegar a ReportesSandbox para la bitácora.

**Lo que no se puede:** detectar "sin clic" la sesión de Books del navegador. Las pantallas viven en
`*.onslate.com` y `aptuslegal.app`, Books vive en `zoho.com`, y el navegador no deja que un sitio lea
la sesión de otro. La documentación de Zoho Accounts no ofrece entrada silenciosa
(`prompt=none`). Por eso hace falta **un clic de "Entrar con Zoho"**. Si el navegador ya tiene sesión
en Zoho, la ventana se abre y se cierra sola, sin pedir contraseña; solo la primera vez pide
autorizar.

## 2. Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| App OAuth de Zoho | api-console.zoho.com | Identifica a Aptus ante Zoho Accounts |
| Función nueva `aptus_auth_services` | Proyecto de Catalyst de Inicio (hoy sin función) | Inicia el login, recibe el regreso de Zoho, verifica con Books y firma el pase |
| `src/pase.js` en `shared/catalyst-core` | Se copia a las 8 funciones con `npm run sync` | Verifica el pase en cada llamada, revisa la pertenencia con caché y pasa el usuario a ReportesSandbox |
| Componente compartido `SesionZoho` y cambio en `api.ts` | Las 22 pantallas | Botón "Entrar con Zoho", guarda el pase, lo manda en cada llamada y muestra el usuario |
| Bitácora de usuario | ReportesSandbox (servidor) | Guarda quién timbró, canceló, capturó o facturó (§8) |

## 3. Registro de la app OAuth (lo hace Carlos)

1. En https://api-console.zoho.com, crear un **Server-based Application**:
   - Nombre: "Aptus Widgets".
   - Homepage: `https://aptuslegal.app`.
2. **Dirección de regreso (redirect URI): una sola, la de la función nueva.** No se registra una por
   pantalla:
   `https://<proyecto-inicio>-730085095.development.catalystserverless.com/server/aptus_auth_services/callback`.
   Todas las pantallas usan esa misma dirección. La función devuelve el pase a la pantalla que lo pidió
   (§4), así que agregar pantallas no requiere tocar la consola.
3. **Permiso mínimo:** solo lectura de usuarios de Books, para llamar
   `GET /books/v3/users/me?organization_id=…`. Se espera `ZohoBooks.settings.READ`; hay que confirmarlo
   en la primera prueba (§9, prueba 1). No se pide ningún permiso de escritura. Con `access_type=online`
   no hay refresh token.
4. El Client ID y el Client Secret van solo en el `.env` de `aptus_auth_services`, con el mismo
   tratamiento que hoy tiene `AUTH_TOKEN`. Nunca van en el código, en la URL, en los logs ni en la base
   de datos.
5. Multi-DC queda apagado mientras todas las organizaciones estén en `zoho.com`. Si alguna está en otro
   centro de datos, se usa el `accounts-server` que devuelve Zoho (§10, pregunta 4).

## 4. Flujo en ventana emergente

```
Pantalla (onslate / aptuslegal.app / iframe de Creator o pestaña web de Books)
 1. Sin pase válido para la org → muestra "Entrar con Zoho" (botón: la ventana necesita el clic)
 2. window.open(<auth>/login?organization_id=<org>&origen=<origin de la pantalla>)
aptus_auth_services /login
 3. Revisa que `origen` esté en la lista blanca (*.onslate.com de Aptus, https://aptuslegal.app)
 4. Arma `state` firmado (HMAC, 10 min): { org, origen, nonce }
 5. Redirige a https://accounts.zoho.com/oauth/v2/auth?client_id…&response_type=code
    &scope=<mínimo>&redirect_uri=<callback>&access_type=online&state=…
Zoho Accounts
 6. Si hay sesión de Zoho: consentimiento la primera vez, luego regreso inmediato con ?code=…
aptus_auth_services /callback
 7. Valida `state` (firma, vigencia, org)
 8. Cambia `code` por un access token del usuario (el code dura 2 min y se usa una vez)
 9. GET https://www.zohoapis.com/books/v3/users/me?organization_id=<org> con el token del usuario
    · 200 y usuario activo → sigue
    · 401/403/código 57 → página "Tu usuario de Zoho no pertenece a esta organización" (no hay pase)
10. Descarta el access token del usuario (no se guarda en ningún lado)
11. Firma el pase (§5) y responde una página mínima que hace
    window.opener.postMessage({ tipo: 'aptus-pase', pase, nonce }, origen); window.close()
Pantalla
12. Acepta el mensaje solo si event.origin es el de la función y el nonce coincide; guarda el pase
```

**Notas:**
- **La página del paso 11 es la única que sirve HTML** la función. No tiene `X-Frame-Options` especial:
  se abre como ventana, no en un iframe.
- **Pase en `localStorage`**, con llave `aptus-pase:<org>`, revisando que no esté vencido:
  - Las pantallas en `aptuslegal.app/aptus-cfdi/*` comparten el mismo origen, así que comparten el pase.
  - Cada pantalla de `onslate.com` es otro origen y pide su propio clic una vez por vigencia.
  - Dentro de un iframe (Creator o Books), el navegador separa el almacenamiento por sitio principal.
    Sigue funcionando, pero aparte de la pestaña normal.
- **Nunca en la URL.** El pase no va en la URL ni en el fragmento: se respeta la regla de no poner
  tokens en URLs.

## 5. El pase firmado

- **Formato:** `base64url(payload).base64url(firma)`. La firma es **Ed25519**.
  - La **llave privada** vive solo en el `.env` de `aptus_auth_services`.
  - La **llave pública** va en `shared/catalyst-core/src/pase.js`. No es secreta.
  - Así, ninguna de las 8 funciones puede fabricar pases.
- **Payload:**
  ```json
  { "v": 1, "org": "897463505", "uid": "<user_id de Books>", "email": "…", "nombre": "…",
    "rol": "admin", "iat": 1797500000, "exp": 1797528800, "jti": "<aleatorio>" }
  ```
- **Vigencia: 8 horas** (una jornada). Al vencer, el siguiente clic toma segundos porque Zoho ya
  conoce al usuario. No se renueva en silencio: no hay refresh token.
- **Cambio de llave:** se publica la llave nueva junto a la vieja en `pase.js` (`kid` en el pase) y se
  retira la vieja después de 8 h.
- **Cerrar sesión:** la pantalla borra su pase. No hay lista de revocación. Para sacar a alguien de
  inmediato se le desactiva en Books, y la revisión de pertenencia (§6) lo corta en minutos.

## 6. Pieza compartida de verificación (`shared/catalyst-core/src/pase.js`)

**Uso:** `app.use('/:organizationId', verificarPase())` antes de las rutas, en las 8 funciones, con el
flujo de `sync.mjs` ya existente.

**Modos**, controlados por la variable `APTUS_AUTH_MODO` de cada función. Es un ajuste, no un secreto:

| Modo | Sin pase | Pase inválido o vencido | Pase de otra org | Pase válido |
|---|---|---|---|---|
| `apagado` (al desplegar) | pasa | pasa | pasa | pasa y `req.usuario` queda puesto |
| `observar` | pasa y se registra | pasa y se registra | pasa y se registra | pasa con `req.usuario` |
| `exigir` | **401** `stage: auth` | **401** | **403** | pasa con `req.usuario` |

- **Por organización:** `APTUS_AUTH_EXIGIR_ORGS` (lista de IDs, o `*`) permite exigir primero en
  Sandbox (`636939444`) y después en las demás. Hasta encenderlo, **el acceso público sigue igual.**
- **Revisión de pertenencia con caché:**
  - Con un pase válido, la función confirma que el usuario sigue activo en la organización. Usa el
    token de Donatello: `GET /books/v3/users/<uid>?organization_id=<org>`.
  - Guarda el resultado en el segmento `APTUS_USUARIOS` de Catalyst Cache **por 10 minutos**, con llave
    `<org>_<uid>`.
  - Inactivo o no encontrado → 403 "Tu usuario ya no tiene acceso a esta organización". Si Books falla,
    se usa el último resultado en caché; si no hay ninguno, 503. Nunca se deja pasar sin verificar en
    modo `exigir`.
- **Respuestas:** usan el contrato de error común, `{ error, stage: 'auth', outcome_unknown: false }`.
  - 401: "Entra con Zoho para continuar."
  - 403: "Tu usuario de Zoho no pertenece a esta organización."
- **Bitácora de la función:** solo `org`, `uid`, ruta y resultado. Nunca el pase completo.
- **`OPTIONS` (preflight de CORS)** pasa siempre sin revisión.
- **Ruta nueva en cada función:** `GET /:org/auth/yo`. Devuelve `{ uid, email, nombre, rol, exp }` del
  pase, para el encabezado de la pantalla.
- **Hacia ReportesSandbox:** `PrebillApiClient` agrega los encabezados de §8 cuando `req.usuario`
  existe. El token general de la instancia no cambia.

## 7. Cambios por pantalla (22 pantallas)

**Componentes compartidos.** Se copian iguales a cada pantalla, como hoy con `Comun.tsx`:
- `src/lib/sesion.ts`:
  - `getPase(org)` y `guardarPase(org, pase)`, con revisión de `exp`;
  - `entrarConZoho(org)`, que abre la ventana y espera el `postMessage` (con nonce y origen revisados);
  - `salir(org)`.
- `src/components/SesionZoho.tsx`: en el encabezado muestra **"Entrar con Zoho"**, o el nombre del
  usuario con "Salir".

**`src/lib/api.ts` de cada pantalla:**
- Todas las llamadas llevan el encabezado `X-Aptus-Pase: <pase>` si hay pase.
- Con 401 `stage: auth`: borrar el pase y mostrar el aviso con el botón. La acción no se reintenta
  sola; el usuario la repite después de entrar. Esto evita, por ejemplo, timbrar dos veces.
- Con 403 `stage: auth`: mostrar el aviso de que no pertenece. Sin botón de reintento.

**Variable nueva en cada pantalla:** `VITE_AUTH_URL`, la URL de `aptus_auth_services`. Las de
`aptuslegal.app` se construyen con `/home/ubuntu/aptus-cfdi/actualizar.sh`, que también la necesita.

**Pantallas:**
- Inicio: Home.
- Tiempos: TimeEntry y TimesCalendar.
- Gastos: ExpenseEntry, Reimbursements y ExpensesCalendar.
- Honorarios fijos: FixedFeeEntry y FixedFeesCalendar.
- Consolidado: Calendar, Liberaciones y ProjectConfig.
- Configuración: FirmSettings, LawyerSettings y RateSettings.
- Prebills: Prebills y PrebillDetail.
- Reportes: Wip, Ingresos y Cobranza.
- CFDI: PorTimbrar, Emitidos y Pagos.

**CORS:** el encabezado propio provoca un preflight. En la consola de Catalyst de cada proyecto hay que
confirmar que los dominios autorizados aceptan `X-Aptus-Pase` (§9, prueba 2). Si Catalyst no lo
permite, el pase iría en `Authorization: Aptus <pase>`; nunca en la URL.

## 8. Lado del servidor (ReportesSandbox)

Propuesta de la sesión "CFDI aptus fase 3", incluida aquí para que el diseño quede completo:

- **Encabezados:** la función manda el usuario en
  - `X-Aptus-Usuario-Id` (ID de Books),
  - `X-Aptus-Usuario-Email`,
  - `X-Aptus-Usuario-Nombre` (codificado como URL).

  Apache no revisa encabezados, así que pasan sin cambiar su configuración.
- **El token general de cada instancia no cambia.** ReportesSandbox confía en estos encabezados porque
  solo las funciones, que tienen el token, pueden llamarlo.
- **Bitácora:** el servidor guarda el usuario en una bitácora de:
  - timbrados,
  - cancelaciones,
  - capturas de tiempo (y gastos y honorarios fijos),
  - prebills (crear, facturar, deshacer).

  Campos sugeridos: fecha, organización, usuario (id, correo, nombre), acción, entidad e id, y
  resultado.
- **Opcional:** rechazar escrituras sin usuario (`400 "Falta el usuario"`). Solo cuando todas las
  funciones estén en modo `exigir` para esa instancia; si no, se rompería la operación actual.
- **Orden:** primero Sandbox, después EC Legal, RVA, Ríos y Ava Firm. **No tocar
  ReportesSandboxECLegal** sin aprobación aparte, como en todo el proyecto.
- **Pantallas de ReportesSandbox:** pueden mostrar "Timbrado por: …" con la bitácora. Es un cambio
  aparte, después de la bitácora.

Esto se le pide a la sesión del servidor con un prompt aparte, cuando Carlos lo apruebe.

## 9. Orden de despliegue y pruebas

**Orden.** Cada paso se puede revertir sin afectar el siguiente:

1. Carlos registra la app OAuth (§3) y confirma el permiso mínimo.
2. Crear y desplegar `aptus_auth_services` (`/login`, `/callback`) con pruebas unitarias. Hasta aquí
   nadie lo usa.
3. Agregar `pase.js` a `shared/catalyst-core`, hacer `sync` a las 8 funciones y desplegarlas en
   **`apagado`**. Nada cambia para los usuarios.
4. Publicar las pantallas con `SesionZoho`. El botón es opcional y nada se bloquea.
5. Pasar las 8 funciones a **`observar`** por una semana. Revisar en los logs cuántas llamadas llegan
   sin pase y de dónde.
6. Servidor: bitácora en Sandbox (§8), después en las demás instancias.
7. **`exigir` en Sandbox** (`APTUS_AUTH_EXIGIR_ORGS=636939444`). Probar todo y luego agregar las demás
   organizaciones una a una. Desde aquí se quita el acceso público para esa organización.
8. Al final, opcional: el servidor rechaza escrituras sin usuario.

**Pruebas:**

| # | Prueba | Esperado |
|---|---|---|
| 1 | Login real con la app registrada, organización Sandbox | Pase con uid, correo y rol; `users/me` responde con el permiso mínimo |
| 2 | Preflight CORS con `X-Aptus-Pase` desde onslate y aptuslegal.app | 204/200 con el encabezado permitido |
| 3 | Unitarias de `pase.js`: firma alterada, vencido, otra org, sin pase, `kid` desconocido, en los 3 modos | 401/403/pasa según la tabla de §6 |
| 4 | Unitarias del callback: `state` alterado o vencido, `origen` fuera de la lista blanca, `code` inválido | Página de error, sin pase |
| 5 | Usuario de Zoho que no está en el Books de la organización | Página "no pertenece", sin pase |
| 6 | Usuario desactivado en Books con pase vigente | 403 en 10 min o menos |
| 7 | `curl` sin pase con `exigir` en esa org | 401 |
| 8 | Login desde onslate, desde aptuslegal.app, dentro del embed de Creator y dentro de una pestaña web de Books | Funciona en los 4 (ver pregunta 2) |
| 9 | Revisar logs de las funciones y del servidor | Ningún pase, code ni access token en logs |
| 10 | Acción de escritura con el pase vencido a mitad (timbrar) | 401 sin efectos; no se reintenta sola |
| 11 | Bitácora del servidor después de timbrar, cancelar, capturar tiempo y facturar prebill | Registro con el usuario correcto |

## 10. Preguntas abiertas

1. **¿Todos los usuarios del embed de Creator de Ava Firm son usuarios de su Books?** Si alguno no lo
   es, con `exigir` no entraría. Habría que darlo de alta en Books o diseñar otra entrada para él.
   *Sin respuesta todavía.*
2. **¿El embed de Creator y la pestaña web de Books dejan abrir ventanas emergentes**
   (`allow-popups` en el iframe)? Se confirma con la prueba 8. Si no, el botón abre la pantalla en una
   pestaña nueva y el login se hace ahí.
3. **¿Cuál es el permiso mínimo exacto** para `users/me` y `users/<id>` de Books? Se confirma con la
   prueba 1.
4. **¿Alguna organización está fuera del centro de datos `.com`?** Si sí, hay que usar
   `accounts-server` y el dominio de API que devuelve Zoho.
5. **¿8 horas de vigencia está bien** o se prefiere otra?

## 11. Límites

- No es "sin clic": siempre hay un clic por vigencia, y uno por pantalla de `onslate.com`.
- Protege los datos (las funciones), no los archivos estáticos de las pantallas. Sin pase, una pantalla
  abre pero no muestra datos.
- Un usuario con acceso a Books de la organización entra a todas las pantallas. Este diseño no aplica
  permisos por pantalla ni por rol; el rol viaja en el pase para hacerlo después si se quiere.
- La seguridad depende de que la llave privada y el Client Secret solo estén en el `.env` de
  `aptus_auth_services`.
