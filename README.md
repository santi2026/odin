# ODÍN

Colección de utilidades web cotidianas, rápidas y centradas en la privacidad. Funciona como sitio estático: los datos y preferencias se conservan en el navegador y no requieren una cuenta.

Implementado para pruebas locales: acceso opcional con Izar, datos separados por usuario,
sincronización con la Raspberry y resolución de conflictos por apartado. El despliegue sigue pendiente.
Estado y configuración: [Cuentas de Izar](docs/CUENTAS-IZAR.md).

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
| U19 | Mi IP y redes | Digital |
| U20 | Calculadora | Cálculo |
| U21 | Zodiacos y tradiciones | Tiempo |
| U22 | Autenticador TOTP | Digital |
| U23 | Extractor web | Texto y datos |
| U24 | Certificados web (online y local) | Digital |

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

### Certificados web: online y avanzado local

En `/preview-certificates/`, Consulta online es la pestaña inicial y usa exclusivamente Domainee mediante CORS, directamente desde el navegador. El usuario ve la procedencia y que se envían su IP y los dominios. El servicio anuncia 30 consultas/minuto y 500/día por IP, sin registro ni clave y sin compromiso de disponibilidad. ODÍN admite 10 dominios distintos y consulta secuencialmente con 3 s entre ellos; no reintenta automáticamente ni cambia de proveedor. Un 429 detiene el lote. No se contrata ningún plan. Las consultas no consumen solicitudes de nuestras Functions.

La respuesta externa no incluye algoritmos ni curvas de las autoridades. Se conservan como desconocidos; nunca se deduce P-256 a partir del tamaño de la clave o del nombre del emisor. Los informes indican Domainee y la fecha de consulta. No se equipara la validación del proveedor a la de Node ni se promete confianza futura de Chrome. Los informes locales existentes siguen siendo compatibles.

En la web de ODÍN, Avanzado · ejecución local muestra solo requisitos, instrucciones, un ZIP independiente y el código exacto. No consulta el motor ni muestra sus controles, la entrada de dominios, los resultados o su interpretación. El analizador y la ayuda están visibles solo al seleccionar Consulta online. Generación: `scripts/build-certificates-package.mjs`, invocado al final de `npm run build:static`; genera en dist el ZIP, su SHA-256 y los textos de código. No descarga código ni ejecuta comandos en el ordenador del visitante. El paquete contiene solo el motor y una pantalla local independiente con sus recursos: controles, dominios, resultados, exportación y ayuda. No contiene pestañas online/local, menú, accesos a otras herramientas, centro de tiempo ni selector de tema; no requiere npm install. El servicio local sirve esta pantalla en /preview-certificates/.

Primera vez: Node.js LTS 22 o posterior; descomprimir el ZIP; abrir Iniciar motor.cmd (Windows) o ejecutar `node motor/local-server.mjs`; visitar `http://127.0.0.1:4178/preview-certificates/?mode=local` y pulsar Activar motor. El motor arranca desactivado. Parar motor aborta consultas y desactiva nuevos análisis, dejando el servicio local abierto para poder reactivarlo. Ctrl+C o cerrar la ventana termina el proceso completo. Un navegador no puede arrancar un programa cerrado. No se instala ningún servicio persistente ni se habilita acceso desde la red.

Desde el repositorio: `npm run certificates:local`. Solo escucha en 127.0.0.1, valida Host y Origin, limita entrada a 8 KB y consultas a 10 dominios secuenciales. No persiste resultados ni reenvía sesiones. El motor local resuelve una vez y conecta a una IP pública fijada, con SNI del dominio. Lee certificados inválidos para explicar fallos, sin presentarlos como válidos. No comprueba revocación en tiempo real. La raíz disponible puede proceder del almacén local; una raíz ausente no equivale por sí sola a falta de confianza.

Pruebas: `test:certificates`, `test:certificates-online`, `test:certificates-local` y, después del build estático, `test:certificates-package`. El test del paquete lo extrae en un temporal y verifica que sirve la pantalla y el código sin el repositorio original. Las comprobaciones online automatizadas utilizan respuestas simuladas; la verificación real se hace manualmente con consentimiento y sin generar tráfico de pruebas masivo.

Referencias: [Domainee](https://domainee.dev/free-apis/ssl-certificate-checker), [límites de sockets en Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/#considerations), [SSL Labs](https://www.ssllabs.com/ssltest/), [SSL Shopper](https://www.sslshopper.com/ssl-checker.html).

Contraste manual realizado el 4 de diciembre de 2026 para odin.santiagosanz.info: SSL Labs (servidor 104.21.78.4, nota A) muestra certificados RSA/WR1 y ECDSA/WE1. El ECDSA coincide con ODÍN por SHA-256 `9c5f267df49a26e98bccecaee730a5d1e520ac3f902461626956d84822f1e46c`, serie `75a208903df78633135ef3277b8033c3` y caducidad `2027-02-12T07:13:55Z`. SSL Shopper coincide en emisor WE1, serie y 69 días restantes; muestra la fecha civil anterior, compatible con otra zona horaria, cuya configuración no se ha verificado. La nota de SSL Labs no se reproduce en ODÍN: el motor no realiza esa auditoría completa. No se afirma que todas las IP ni todas las cadenas posibles estén comprobadas. Mejoras incorporadas: serie, fechas UTC explícitas, enlaces externos por dominio y texto que distingue raíz ausente de fallo de confianza.

### Mi IP y redes (U19)

Siete pestañas en /preview-ip/ y /herramientas/mi-ip/: Mi IP y datos básicos del navegador; dominio a A/AAAA/CNAME; Whois mediante RDAP para dominio registrado o IP; conectividad IPv4/IPv6 desde el visitante; ubicación aproximada de IP o dominio con selector de direcciones; IPv4 mapeada a IPv6; y CIDR IPv4/IPv6. Mantiene el catálogo y su identificador U19. Ancho compartido de 1180 px, cabecera estándar y temas día/noche.

Conversión y CIDR usan BigInt en el navegador (sin enumerar rangos ni enviar datos). IPv4 /31 admite los dos extremos para punto a punto, /32 un host; IPv6 no tiene broadcast y muestra el total de direcciones, sin prometer que todas sean asignables. La conversión mapeada no habilita conectividad IPv6. No hay historial ni ajustes nuevos que incorporar a las copias.

/api/my-ip usa exclusivamente la petición Cloudflare (cabecera CF-Connecting-IP y request.cf). Si no está disponible, el navegador consulta api64.ipify.org solo para obtener su IP, sin ubicación. /api/network-tools admite DNS, Whois y localización: Google Public DNS (A y AAAA, EDNS subnet 0.0.0.0/0), registros RDAP elegidos desde los directorios IANA dns/ipv4/ipv6, e ipwho.is (endpoint gratuito, sin cuenta; anuncia 1.000 consultas/día compartidas por dominio al usar CORS, sin SLA). Solo se contacta con endpoints fijos o registros del directorio IANA; las redirecciones RDAP se limitan a sus orígenes HTTPS oficiales. No se consulta el servidor del dominio introducido. IP privadas o reservadas se rechazan para consultas externas.

Límites: una consulta por formulario, 15 s en el servidor, respuesta máxima 1 MB, 10 consultas/minuto por IP visitante y frenos por instancia de 100/minuto y 10.000/día. Los contadores son volátiles por instancia, no una cuota global ni un límite de facturación. Cloudflare continúa en Free; no se contratan planes ni se usan claves de pago. No hay almacenamiento, registros propios de consultas ni reintentos automáticos. Los proveedores aplican sus políticas y cuotas. Algunos ccTLD no ofrecen RDAP y algunos campos personales están ocultos; se explica sin inventar datos.

La prueba IPv6 usa api.ipify.org (IPv4) y api6.ipify.org (solo IPv6), directamente desde el navegador y con límite de 8 s. Un fallo significa que no se pudo confirmar la conexión, no demuestra ausencia de IPv6. La ubicación es de red/servidor, no de personas. El usuario ve fuentes y limitaciones, puede copiar resultados y descargar JSON.

Validación: npm run test:network (direcciones inválidas, formatos IPv6, /0 /31 /32 /64 /128, rangos grandes exactos, DNS/geo/RDAP, orígenes, cuotas, tamaño y Mi IP); npm run build; npm run build:static; npm run test:theme. Prueba real del 5-12-2026 con www.google.es, google.com y 8.8.8.8: DNS, RDAP de Verisign y ARIN y localización correctos. Revisadas las siete pestañas en navegador, incluido selector geo IPv6 y temas día/noche. La prueba de conectividad confirmó IPv4; no confirmó IPv6 en el entorno de prueba, sin deducir una causa.

Referencias: [Google DNS](https://developers.google.com/speed/public-dns/docs/doh/json), [IANA RDAP](https://www.iana.org/assignments/rdap-dns), [ipwho.is](https://ipwhois.io/documentation), [ipify](https://www.ipify.org/), [IPv6 RFC 4291](https://www.rfc-editor.org/rfc/rfc4291.html), [formato RFC 5952](https://www.rfc-editor.org/rfc/rfc5952.html), [IPv4 /31 RFC 3021](https://www.rfc-editor.org/rfc/rfc3021.html).

Ajuste validado en producción: las conexiones salientes de Cloudflare a ipwho.is agotaban su cuota compartida y ARIN devolvía 525. Localización y Whois de IP ahora se consultan directamente desde el navegador por CORS, sin intermediación de Cloudflare en esa petición. ODÍN solo resuelve DNS y obtiene el endpoint RDAP oficial de IANA. El proveedor recibe también la IP del visitante; se indica en la ayuda. DNS y Whois de dominios siguen pasando por ODÍN. No hay reintentos ni cambios de proveedor al llegar a una cuota. Los fallos del proveedor usan HTTP 424 para conservar el detalle JSON, evitando la página genérica 502.

### Certificados y PQC · revisión 6 de diciembre de 2026

La pantalla pública tiene tres pestañas independientes: Consulta online, Consultores externos y Avanzado · ejecución local. Domainee conserva la consulta de certificados y declara PQC no evaluado, porque no informa del grupo TLS. La pestaña online añade un botón de diagnóstico de la conexión del navegador con el frontal de ODÍN: lee /cdn-cgi/trace, valida hostname y TLS y conserva solo grupo/TLS, sin mostrar, guardar ni exportar IP o user-agent. kex es diagnóstico no contractual: ausente, desconocido o fallo significa no determinado, no ausencia de PQC. No analiza el dominio del formulario ni el origen detrás de la CDN. Solo se puede verificar completamente este botón en producción HTTPS.

Consultores externos enlaza manualmente Wiz, pqc.naiv.no, QSense, Cloudflare Radar, SSL Labs y SSL Shopper. Explica alcance, privacidad/cuotas y posible publicación en catálogos; no usa sus API ni envía automáticamente dominios. Radar comprueba el navegador y agrega estadísticas, no escanea cualquier dominio. Las páginas de estos proveedores se revisaron sin ejecutar análisis de terceros. Fuentes oficiales de contexto: [OpenAI/Anthropic 5-12-2026](https://openai.com/index/joint-statement-recent-advances-cryptography/), [NIST 3-12-2026](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security), [NSA 2-12-2026](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/). El texto no presenta una amenaza pública inmediata ni una ruptura de los estándares PQC de NIST.

El motor local incluye motor/pqc-probe.mjs en el ZIP independiente. Informa del Node/OpenSSL integrado y prueba en memoria qué grupos acepta su configuración local. No instala ni ejecuta OpenSSL externo. La conexión predeterminada captura getEphemeralKeyInfo().name cuando está disponible (incluido TLSGroup en Node reciente). La opción Probar grupos PQC realiza como máximo tres conexiones adicionales por dominio, secuenciales, solo TLS 1.3, a la misma IP pública fijada y con el mismo SNI: X25519MLKEM768, SecP256r1MLKEM768 y SecP384r1MLKEM1024. No envía HTTP ni prueba otros puertos. Cada conexión tiene límite de 8 s, cancelación y cierre de socket. La señal de parar el motor cancela también estas pruebas.

Un handshake TLS 1.3 con grupo informado coincidente confirma su uso. Si la API no expone el nombre, la oferta de un único grupo más el handshake TLS 1.3 se registra como evidencia de oferta única. Otro grupo o TLS inferior no se considera confirmación. Se conserva autenticación de cada prueba por separado (confianza, hostname y huella). Un alert de negociación significa no negociado en esa prueba; red/timeout/desconocido o motor sin ese grupo no significan servidor incompatible. No observado no es ausencia universal. La conexión predeterminada depende de este cliente, no revela preferencia universal del servidor. X25519Kyber768Draft00 se etiqueta borrador antiguo; no se equipara a ML-KEM. Las suites AES, ECDHE genérico, certificados RSA/ECDSA o TLS 1.3 sin grupo no prueban PQC. ML-KEM puro se distingue del híbrido. No se afirma que las firmas del certificado sean poscuánticas ni que la conexión a la CDN describa el origen.

Los informes JSON y CSV incluyen el grupo y la conclusión PQC; los informes antiguos siguen admitiéndose y muestran no evaluado. El código publicado y los comandos manuales documentan requisitos y ejemplos separados para PowerShell y macOS/Linux con verificación de certificados. No se añaden datos persistentes ni preferencias a las copias de seguridad.

Validación: test:certificates-pqc, test:certificates, test:certificates-online, test:certificates-local, test:certificates-package, test:theme y builds. Prueba real de ODÍN: Node v26.13.1/OpenSSL 3.5.9 negoció X25519MLKEM768 por defecto y forzado; los otros dos híbridos devolvieron alert de negociación. Certificado y hostname validados en la prueba aceptada. El resultado representa esa IP/conexión, no todas las rutas. Revisadas tres pestañas y el informe local en navegador.

Referencias técnicas: [Node TLS](https://nodejs.org/api/tls.html#tlssocketgetephemeralkeyinfo), [OpenSSL grupos](https://docs.openssl.org/3.5/man3/SSL_CONF_cmd/), [s_client](https://docs.openssl.org/3.5/man1/openssl-s_client/), [Cloudflare diagnóstico](https://developers.cloudflare.com/fundamentals/reference/cdn-cgi-endpoint/), [Radar alcance](https://radar.cloudflare.com/post-quantum), [NIST estándares](https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards).
