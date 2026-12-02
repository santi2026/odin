# Autenticador TOTP · U22

Herramienta sin cuentas ni bóveda: introducir una clave Base32 o URI `otpauth://totp`, generar seis dígitos, copiar y limpiar. Formato admitido: TOTP, HMAC-SHA-1, seis dígitos y periodo de 30 segundos. Se rechazan URI con otros parámetros de cálculo para no producir silenciosamente un código incompatible. Una clave sintácticamente válida no demuestra que corresponda a una cuenta: debe proceder del servicio.

Web Crypto realiza el HMAC con una CryptoKey no exportable. La clave no se añade a almacenamiento, URL, registros, historial de operaciones ni copias de configuración. Permanece en el campo y en memoria durante el uso; Limpiar y salir de la página eliminan las referencias de la herramienta y el resultado. La recuperación de la página desde la caché de navegación también limpia los campos. No se afirma un borrado físico garantizado de la memoria ni del portapapeles del sistema. El botón Copiar copia únicamente los seis dígitos.

La generación utiliza la hora del dispositivo. No ofrece lectura QR, SMS, aprobaciones push, passkeys, gestión de contraseñas ni sincronización. El ejemplo utiliza exclusivamente la clave pública de prueba de RFC 6238. No introducir claves reales en el chat ni utilizar esta herramienta en un dispositivo ajeno.

La página comparte la cabecera y el ancho común de ODÍN, admite Noche/Día y tiene tarjeta en la categoría Digital. Las pruebas verifican los vectores oficiales SHA-1 de RFC 6238 (incluidos ceros iniciales y fechas posteriores a 2038), Base32, compatibilidad del enlace y el ciclo de generar/copiar/limpiar/salir, incluidas respuestas asíncronas tardías.

Validación: `npm run test:authenticator`, `npm run test:theme`, `npm run build`, `npm run build:static`.

Vista local: `npm run preview:static` construye la distribución estática y la sirve en `http://127.0.0.1:4176/preview-authenticator/`. Las carpetas `preview-*` no son rutas de Astro Dev; utilizar la vista estática para revisarlas.

El botón Pegar solicita leer el portapapeles únicamente tras pulsarlo, coloca la clave oculta y espera a que el usuario pulse Generar código. Si el navegador no permite leerlo, ofrece la alternativa de pegado manual. La lectura no sustituye cambios ni restaura una clave si el usuario ha limpiado o editado mientras esperaba el permiso.
