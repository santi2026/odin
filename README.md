# ODÍN

Colección de utilidades web cotidianas, rápidas y centradas en la privacidad. Funciona como sitio estático: los datos y preferencias se conservan en el navegador y no requieren una cuenta.

- Producción: <https://odin.santiagosanz.info/>
- Publicación: GitHub → Cloudflare Pages
- Catálogo: 24 herramientas disponibles, numeradas de U01 a U24
- Administración: acceso independiente desde la cabecera; no forma parte del catálogo ni recibe número U

## Herramientas

| ID | Herramienta | Categoría |
|---|---|---|
| U01 | Relojes | Tiempo |
| U02 | Calendario | Tiempo |
| U03 | Cuenta atrás | Tiempo |
| U04 | Alarmas | Tiempo |
| U05 | Temporizador y cronómetro | Tiempo |
| U06 | Concentración · Pomodoro | Tiempo |
| U07 | Gastos compartidos | Cálculo |
| U08 | Editor JSON, CSV y XML | Texto y datos |
| U09 | Calculadora de fechas | Cálculo |
| U10 | Conversor universal | Cálculo |
| U11 | Relojes del mundo | Tiempo |
| U12 | Fases lunares | Tiempo |
| U13 | Taller de texto | Texto y datos |
| U14 | HTML a texto | Texto y datos |
| U15 | Codificador de texto y URL | Texto y datos |
| U16 | Códigos QR | Digital |
| U17 | Generador de contraseñas | Digital |
| U18 | Identificadores y dígitos de control | Digital |
| U19 | Mi IP | Digital |
| U20 | Calculadora | Cálculo |
| U21 | Zodiacos y tradiciones | Tiempo |
| U22 | Autenticador TOTP | Digital |
| U23 | Extractor web | Texto y datos |
| U24 | Certificados web (motor local) | Digital |

La fuente única del orden, numeración, categorías, rutas y textos es `catalog-data.json`. No se deben mantener listas paralelas.

## Desarrollo y comprobación

```powershell
npm install
npm run check:catalog
npm run test:calculator
npm run test:zodiac
npm run build:static
```

El resultado publicable queda en `dist/`. El constructor valida primero que los IDs sean consecutivos, que no existan duplicados y que cada ruta tenga su página.

## Arquitectura

- `catalog-data.json`: registro central del catálogo.
- `preview-home/`: portada y carátulas dinámicas.
- `preview-*/`: herramientas independientes.
- `time-center.js` y `global-timer.js`: cabecera común, avisos y control temporal compartido.
- `preview-admin/`: copias, importación y restablecimiento.
- `build-static.mjs`: genera `dist/` para Cloudflare Pages.
- `calendar-data.js`: datos base del calendario.

El árbol Astro de `src/` se conserva como base tipada, pero la publicación actual utiliza el constructor estático. Su adaptador de catálogo también lee `catalog-data.json`.

## Datos y copias

ODÍN usa principalmente `localStorage`. Administración permite exportar una copia completa o secciones independientes, analizar una importación antes de aplicarla y restablecer los datos seleccionados. Los CSV usan punto y coma (`;`).

Consulta [Operación](docs/ODIN-OPERATIONS.md), [formatos de datos](docs/ODIN-DATA-FORMATS.md), [centro flotante](docs/CENTRO-FLOTANTE.md), [ampliación del proyecto](docs/ODIN-EXTENDING.md) y [próximos pasos](docs/PROXIMOS-PASOS.md).

### Extractor web

Herramienta estática en `/preview-web-extractor/`, con intermediario propio en Cloudflare Pages Functions. Acepta HTML pegado, archivos de hasta 2 MB y URL públicas que permitan CORS. No ejecuta scripts ni conserva datos. Incluye metadatos/JSON-LD, imágenes (vista previa opcional), enlaces, correos, texto/encabezados, tablas CSV y HTML. Exporta análisis JSON y ZIP de tablas o imágenes seleccionadas. No recorre páginas enlazadas ni CSS externo. Las imágenes se descargan directamente con límites de 20 archivos, 5 MB por archivo y 20 MB en total.

Comprobación: `npm run test:web-extractor`.

Carga de URL: `functions/api/extract-html.js` acepta dominios públicos por HTTPS, sin IP literales, credenciales ni puertos especiales. Revalida cada redirección. `wrangler.toml` activa `global_fetch_strictly_public` para que Cloudflare conecte a través de su red pública, evitando el acceso privilegiado al origen de la zona. No hay DNS/proxies externos. No reenvía cookies ni cabeceras de sesión. Entrada 4 KB, HTML 2 MB, máximo 3 redirecciones y 15 s. No guarda contenido ni historial; Cloudflare puede conservar metadatos operativos según la configuración de la cuenta.

Frenos adicionales en memoria por instancia: 10 consultas/minuto por IP, 100/minuto y 10.000/día en total. Son complementarios y se reinician o multiplican con las instancias: NO son un contador global ni un tope de facturación. No se contrata ningún servicio de pago. La cuota gratuita de Cloudflare (100.000 solicitudes/día compartidas) depende de que la cuenta esté en Workers Free; en una cuenta de pago estos frenos no garantizan coste cero. Antes de tráfico intenso comprobar el plan y sus límites de gasto en Cloudflare. La previsualización estática no ejecuta Functions. Pruebas: `npm run test:extractor-proxy`.

Plan de la cuenta verificado en el panel el 2 de diciembre de 2026: Workers Gratuito (0 USD), 100.000 solicitudes/día. No se ha actualizado ni contratado ningún plan. Mantener Workers Free para que la cuota del proveedor bloquee el exceso sin facturación por uso.

### Prueba técnica de certificados (sin publicar)

Motor experimental propio, sin dependencias ni servicios externos: `npm run probe:certificates -- dominio.com otro-dominio.com`. Genera JSON con la cadena observada, clave de cada certificado, caducidad, coincidencia del dominio, confianza según Node, TLS negociado y presencia de autoridades P-256. Máximo 10 dominios distintos y conexiones secuenciales; sin peticiones HTTP ni acceso a redes privadas. Resuelve una vez y conecta a una IP pública fijada, conservando el dominio para SNI. Lee certificados inválidos únicamente para diagnosticarlos: el informe conserva el fallo de validación. No equivale al almacén de confianza ni al comportamiento futuro de Chrome. Una cadena incompleta no se clasifica como libre de autoridades P-256.

Pruebas: `npm run test:certificates`. La interfaz `/preview-certificates/` tiene ficha en portada. Las consultas en vivo solo se ejecutan con el motor local; una publicación estática únicamente permite abrir informes. La extracción remota universal no es viable con las API nativas actuales de Workers: `getPeerCertificate` no está implementado y TCP bloquea las IP de Cloudflare. Antes de integrar la herramienta, elegir un servicio Node propio o una ejecución local; no usar un parser TLS 1.2 como sustituto universal, pues omitiría servidores y cadenas alternativas. No se ha modificado el alojamiento ni el plan gratuito. Referencias: [TLS de workerd](https://github.com/cloudflare/workerd/blob/main/src/node/internal/internal_tls_wrap.ts), [restricciones TCP](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/#considerations), [anuncio de Chrome](https://blog.google/security/keeping-https-connections-safe-in-chrome/).

Uso de Certificados web: ejecutar `npm run certificates:local` y abrir `http://127.0.0.1:4178/preview-certificates/`. El servidor escucha exclusivamente en 127.0.0.1, sirve solo `dist`, comprueba Host y Origin, no habilita CORS, acepta una consulta a la vez y limita el cuerpo a 8 KB. La interfaz cancela consultas, busca en resultados y exporta CSV/JSON y certificados PEM. No persiste resultados ni arranca procesos externos. El cierre del proceso detiene el servicio local. Pruebas del servicio: `npm run test:certificates-local`.

Contraste manual realizado el 4 de diciembre de 2026 para odin.santiagosanz.info: SSL Labs (servidor 104.21.78.4, nota A) muestra certificados RSA/WR1 y ECDSA/WE1. El ECDSA coincide con ODÍN por SHA-256 `9c5f267df49a26e98bccecaee730a5d1e520ac3f902461626956d84822f1e46c`, serie `75a208903df78633135ef3277b8033c3` y caducidad `2027-02-12T07:13:55Z`. SSL Shopper coincide en emisor WE1, serie y 69 días restantes; muestra la fecha civil anterior, compatible con otra zona horaria, cuya configuración no se ha verificado. La nota de SSL Labs no se reproduce en ODÍN: el motor no realiza esa auditoría completa. No se afirma que todas las IP ni todas las cadenas posibles estén comprobadas. Mejoras incorporadas: serie, fechas UTC explícitas, enlaces externos por dominio y texto que distingue raíz ausente de fallo de confianza.
