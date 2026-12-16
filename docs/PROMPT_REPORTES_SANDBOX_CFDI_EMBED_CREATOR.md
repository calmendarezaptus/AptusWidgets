# Prompt para Claude Code en el servidor de aptuslegal.app: pantallas de CFDI incrustables en Creator

Las 3 pantallas de CFDI (Slates de Catalyst en `*.onslate.com`) no se pueden incrustar en Zoho Creator: Catalyst
responde siempre `X-Frame-Options: DENY` y no deja cambiarlo. Quiero servir las mismas pantallas desde
aptuslegal.app, donde controlamos los encabezados, y permitir el iframe **solo** desde Creator.

Primer uso: la app de Creator `https://creatorapp.zoho.com/avafirm_aptus-legal/aptus-cfdi-avafirm` de Ava Firm
(organización de Books 897463505).

Haz una copia de la configuración de Apache en `/home/ubuntu/respaldos/apache/2026-12-16-aptus-cfdi/` antes de
cambiar nada.

## Reglas

- Las pantallas son archivos estáticos: no toques ReportesSandbox ni sus instancias, ni ReportesSandboxECLegal.
- Solo cambia lo de la ruta nueva `/aptus-cfdi/`. El resto de aptuslegal.app debe responder igual que hoy, con los
  mismos encabezados.
- La ruta nueva **no** lleva autenticación básica ni token: son archivos públicos. Los datos los protege la función
  de Catalyst.
- No guardes tokens en los archivos ni en la configuración.

## 1. Construir las pantallas

Repos (rama `main`):
- `https://github.com/calmendarezaptus/UniversalAptusCfdiPorTimbrar`
- `https://github.com/calmendarezaptus/UniversalAptusCfdiEmitidos`
- `https://github.com/calmendarezaptus/UniversalAptusCfdiPagos`

Si no puedes clonarlos (repos privados), **detente y dímelo**. No generes credenciales.

Clónalos en `/home/ubuntu/aptus-cfdi/src/` y construye cada uno con `npm ci && npm run build`, con estas
variables para que las pestañas se abran entre sí en la ruta nueva:

```bash
VITE_PENDIENTES_URL=https://aptuslegal.app/aptus-cfdi/portimbrar/ \
VITE_EMITIDOS_URL=https://aptuslegal.app/aptus-cfdi/emitidos/ \
VITE_PAGOS_URL=https://aptuslegal.app/aptus-cfdi/pagos/ \
npm run build
```

`VITE_API_BASE_URL` no se define: usa la función de Catalyst `aptus_cfdi_services`, como en las Slates. Vite ya
usa `base: './'`, así que funciona en una subruta.

Copia cada `dist/` a `/var/www/aptus-cfdi/portimbrar/`, `/var/www/aptus-cfdi/emitidos/` y
`/var/www/aptus-cfdi/pagos/`. Deja un script `/home/ubuntu/aptus-cfdi/actualizar.sh` que haga `git pull`, la
construcción y la copia de las tres, para repetirlo cuando cambien.

## 2. Apache

En el VirtualHost de aptuslegal.app (443):

```apache
Alias /aptus-cfdi/ /var/www/aptus-cfdi/
<Directory /var/www/aptus-cfdi/>
    Options -Indexes
    AllowOverride None
    Require all granted
    Header always unset X-Frame-Options
    Header always set Content-Security-Policy "frame-ancestors 'self' https://creatorapp.zoho.com https://creator.zoho.com https://*.zohocreator.com https://*.zohocreatorportal.com https://creatorapp.zohopublic.com"
    <FilesMatch "\.html$">
        Header always set Cache-Control "no-cache"
    </FilesMatch>
</Directory>
```

- Si hay un `X-Frame-Options` o un CSP global (`security.conf`, `Header always set` en el VirtualHost), revisa
  que la ruta nueva quede **sin** `X-Frame-Options` y con **solo** ese `frame-ancestors`. Dime de dónde venía el
  encabezado global y cómo lo resolviste.
- Si `/aptus-cfdi/` cae dentro de un `ProxyPass` o de una regla de autenticación existente, exclúyela
  (`ProxyPass /aptus-cfdi/ !` antes de los otros).
- Activa `mod_headers` si no está. Corre `apache2ctl configtest` antes de `systemctl reload apache2`.

## 3. Comprobar

```bash
curl -sI https://aptuslegal.app/aptus-cfdi/portimbrar/ | grep -iE "^HTTP|x-frame|content-security"
curl -sI https://aptuslegal.app/ | grep -iE "^HTTP|x-frame|content-security"          # igual que antes
curl -sI https://aptuslegal.app/reportes/avafirm/ | grep -iE "^HTTP|x-frame|content-security"  # igual que antes
```

La primera debe dar 200, sin `X-Frame-Options` y con el `frame-ancestors` de arriba. Las otras dos, lo mismo que
antes del cambio. Haz lo mismo con `emitidos/` y `pagos/`, y con un archivo de `assets/`.

## Al terminar dime

- Los encabezados de las tres rutas y de las dos de control, antes y después.
- Qué cambiaste en Apache (archivo y líneas) y dónde quedó el respaldo.
- Si la instancia `/reportes/avafirm` tiene el proveedor de CFDI `aptus` configurado (`GET /api/cfdi/proveedor`
  con su token) y en qué modo. Solo leer.
