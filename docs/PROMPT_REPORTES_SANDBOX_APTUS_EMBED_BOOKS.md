# Prompt para el servidor de aptuslegal.app: las 22 pantallas de Aptus en /aptus/ (incrustables en Books y Creator)

> Para la sesión del servidor de aptuslegal.app. Es lo mismo que ya se hizo con `/aptus-cfdi/`
> (`docs/PROMPT_REPORTES_SANDBOX_CFDI_EMBED_CREATOR.md`), ahora para todas las pantallas.
> **Antes de recargar Apache, di exactamente qué vas a cambiar.**

## Por qué

Los slates de Catalyst (`*.onslate.com`) mandan `X-Frame-Options: DENY`, y Catalyst no deja cambiarlo.
Por eso, dentro de una pestaña web de Zoho Books o de un embed de Creator, el navegador muestra
"…onslate.com rechazó la conexión". Desde aptuslegal.app se puede permitir incrustarlas solo en Zoho.

Las pantallas ya están listas para esto (commits del 2026-12-17): si se construyen con
`VITE_PANTALLAS_BASE=https://aptuslegal.app/aptus`, sus enlaces entre pantallas apuntan a
`https://aptuslegal.app/aptus/<nombre>/`. Sin la variable siguen apuntando a onslate.

## Reglas

- No toques ReportesSandbox, ReportesSandboxECLegal ni ninguna ruta `/reportes/...`.
- No cambies los encabezados del resto del sitio. Solo la ruta nueva `/aptus/`.
- `/aptus-cfdi/` se queda como está, porque Ava Firm la usa en Creator.
- No guardes tokens ni secretos en los archivos, en la configuración ni en el script. Las pantallas
  no llevan secretos.
- Respalda la configuración de Apache antes de tocarla, en
  `/home/ubuntu/respaldos/apache/2026-12-17-aptus-embed/`.
- Si algún repositorio es privado y no puedes clonarlo, detente y avisa. No uses credenciales que no
  sean de este servidor.

## Pantallas: repositorio → carpeta

Todas están en `https://github.com/calmendarezaptus/<repo>.git`, rama `main`.

| Repo | Carpeta en `/var/www/aptus/` (= URL `/aptus/<carpeta>/`) |
|---|---|
| UniversalAptusHome | universal-aptus-home |
| UniversalAptusTimeEntryV2 | universal-aptus-timeentry |
| UniversalTimesCalendarV2 | universal-timeentry-calendar |
| UniversalAptusExpenseEntry | universal-aptus-expenseentry |
| UniversalAptusReimbursements | universal-aptus-reimbursements |
| UniversalExpensesCalendar | universal-expenseentry-calendar |
| UniversalAptusFixedFeeEntry | universal-aptus-fixedfeeentry |
| UniversalFixedFeesCalendar | universal-fixedfeeentry-calendar |
| UniversalAptusCalendar | universal-aptus-calendar |
| UniversalAptusLiberaciones | universal-aptus-liberaciones |
| UniversalAptusProjectConfig | universal-aptus-projectconfig |
| UniversalAptusFirmSettings | universal-aptus-firmsettings |
| UniversalAptusLawyerSettings | universal-aptus-lawyersettings |
| UniversalAptusRateSettings | universal-aptus-ratesettings |
| UniversalAptusPrebills | universal-aptus-prebills |
| UniversalAptusPrebillDetail | universal-aptus-prebilldetail |
| UniversalAptusWip | universal-aptus-wip |
| UniversalAptusIngresos | universal-aptus-ingresos |
| UniversalAptusCobranza | universal-aptus-cobranza |
| UniversalAptusCfdiPorTimbrar | universal-aptus-cfdi-portimbrar |
| UniversalAptusCfdiEmitidos | universal-aptus-cfdi-emitidos |
| UniversalAptusCfdiPagos | universal-aptus-cfdi-pagos |

## Pasos

1. **Script `/home/ubuntu/aptus/actualizar.sh`.** Lleva la tabla de arriba dentro del script. Para cada
   pantalla:
   - clonar el repo en `/home/ubuntu/aptus/src/<repo>`, o hacer `git pull --ff-only` si ya existe;
   - `npm ci` (o `npm install` si no hay lockfile);
   - `VITE_PANTALLAS_BASE=https://aptuslegal.app/aptus npm run build`. **No pongas otras variables
     `VITE_*`:** las direcciones de las funciones ya vienen por omisión en el código;
   - copiar `dist/` a `/var/www/aptus/<carpeta>/` con `rsync -a --delete`;
   - si una pantalla falla, seguir con las demás y al final listar cuáles fallaron.

   El script se puede volver a correr cuando cambien las pantallas.
2. **Apache** (en el mismo VirtualHost de aptuslegal.app donde quedó `/aptus-cfdi/`):
   ```apache
   Alias /aptus/ /var/www/aptus/
   <Directory /var/www/aptus/>
       Options -Indexes
       AllowOverride None
       Require all granted
       Header always unset X-Frame-Options
       Header always set Content-Security-Policy "frame-ancestors 'self' https://books.zoho.com https://*.zoho.com https://creatorapp.zoho.com https://creator.zoho.com https://*.zohocreator.com https://*.zohocreatorportal.com https://creatorapp.zohopublic.com"
       <FilesMatch "\.html$">
           Header always set Cache-Control "no-cache"
       </FilesMatch>
   </Directory>
   ```
   - `/aptus/` queda fuera de cualquier `ProxyPass` y de la autenticación del sitio, igual que
     `/aptus-cfdi/`. Si existe un `ProxyPass /` general, agrega `ProxyPass /aptus/ !` antes.
   - Cuida que `/aptus/` no choque con `/aptus-cfdi/`: son rutas distintas.
   - Corre `apachectl configtest` y solo después `systemctl reload apache2`.
3. **Verificar con curl:**
   - `curl -sI https://aptuslegal.app/aptus/universal-aptus-home/` → 200, sin `X-Frame-Options`, con
     el `frame-ancestors` de arriba.
   - Lo mismo para `universal-aptus-prebills/` y `universal-aptus-cfdi-emitidos/`.
   - Que `index.html` de Inicio contenga `https://aptuslegal.app/aptus/` en su JS:
     `grep -l "aptuslegal.app/aptus" /var/www/aptus/universal-aptus-home/assets/*.js`.
   - Control: `/`, `/reportes/sandbox-wip/` y `/aptus-cfdi/universal-aptus-cfdi-emitidos/` (o la ruta
     que tenga hoy) siguen con sus encabezados de antes.

## Reporte

Reporta:
- los cambios exactos en Apache y dónde quedó el respaldo;
- qué pantallas se construyeron y cuáles fallaron;
- la salida de los `curl` de verificación.

La URL para la pestaña web de Books de Sandbox será
`https://aptuslegal.app/aptus/universal-aptus-home/?organization_id=636939444`.
