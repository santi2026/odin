# ODÍN · Cuentas de Izar y sincronización

## Estado

El servicio, el transporte, la interfaz de cuenta y la sincronización están preparados y
probados en local. El despliegue y la comprobación con el Izar de la Raspberry quedan pendientes.

## Sincronización en la pantalla de cuenta

Al iniciar sesión, ODÍN descarga primero lo que ya hay en la Raspberry. Con la página abierta,
vuelve a consultar al recuperar la conexión, al volver a la pestaña y una vez por minuto si
sigue visible. Los cambios se guardan primero en el navegador y se envían tras una pausa
breve. **Sincronizar ahora** permite solicitarlo en cualquier momento. Tras un fallo de red,
los reintentos automáticos se separan progresivamente.

- Un cambio en un apartado y otro en un apartado distinto se aplican por separado. Cuando dos
  equipos cambian el mismo apartado, el panel muestra ambas versiones, incluido un borrado.
- **Conservar este equipo** envía la versión local con la revisión que se mostró al usuario.
  Si la Raspberry cambia de nuevo, hay un nuevo conflicto. **Usar la Raspberry** aplica la
  versión mostrada. La última pareja resuelta de cada apartado se conserva en este navegador
  y se puede descargar desde Cuenta.
- Las revisiones conocidas y los envíos pendientes de confirmación se guardan en IndexedDB
  por cuenta. Si se pierde una confirmación, el siguiente intento reconoce el valor ya recibido
  por la Raspberry y conserva las ediciones posteriores.
- Al recibir datos, la página abierta muestra **Actualizar vista**. Hasta actualizar, los
  formularios de un apartado recibido tienen bloqueada la escritura para evitar que un estado
  antiguo sobrescriba lo que acaba de llegar. Cambiar de cuenta sigue separando los datos.
- El modo local sigue disponible sin cuenta. Los cambios se guardan durante una caída de red
  y se sincronizan al reconectar con una sesión válida. Abrir ODÍN desde cero sin acceso a la
  web sigue dependiendo de una futura caché de la aplicación.

## Interfaz y perfiles locales

- Acceso **Cuenta** desde la cabecera común. Permite iniciar sesión con Izar, verificar la
  sesión, cambiar de cuenta, cerrar sesión y descargar una copia del perfil activo.
- El script síncrono `profile-bootstrap.js` fija el perfil **antes** de aplicar la apariencia
  y abrir las herramientas. Cada herramienta importa explícitamente `profile-store.js`.
  No se modifica `Storage.prototype` ni se intercepta el objeto nativo `localStorage`.
- El modo local conserva sus claves existentes. Una cuenta utiliza
  `odin-profile-v1:<ID estable de Izar>:<clave original>`. Iniciar sesión no migra ni borra
  los datos anteriores. El nombre editable de usuario no participa en las claves.
- La selección guarda solo el ID y nombre recibidos de Izar. La contraseña no se persiste;
  el token sigue exclusivamente en la cookie HttpOnly del servicio.
- Cambiar la selección cierra ventanas flotantes registradas y recarga las pestañas abiertas.
  Un documento antiguo no puede escribir después del cambio de cuenta. Se filtran eventos de
  almacenamiento ajenos y se separan los canales de calculadora y bloqueos de avisos por perfil.
- Solo el perfil seleccionado gestiona los avisos de ese navegador. Las configuraciones de
  otros perfiles permanecen guardadas; no se ejecutan como otro usuario en segundo plano.
- **Incorporar datos del modo local** muestra una selección explícita. Copia únicamente
  apartados vacíos, conserva el texto original y sus IDs, y deja intacta la copia local.
  Los apartados ocupados no se sustituyen. Si cambian desde la vista previa, se rechaza la copia.
- Las copias, importaciones y restablecimientos de Administración utilizan el perfil activo,
  identificado en pantalla. El restablecimiento de uno no afecta al modo local ni a otra cuenta.
- Sin conexión se puede cerrar la sesión en este equipo y volver al modo local. Queda una
  petición de cierre pendiente (solo ID/nombre); se intenta al recuperar conexión y antes
  del siguiente acceso. Los errores 401/409 no cierran una sesión de otra cuenta.
- Una sesión caducada o una Raspberry no disponible no borra los datos locales de la cuenta.
  La interfaz informa del estado; no afirma que exista sincronización ni una copia central.

Separar perfiles **no cifra** los datos del navegador ni protege frente a alguien con acceso
al almacenamiento del propio equipo. El cierre de sesión no elimina esa copia. La apertura
de la web sin red desde cero sigue pendiente de la caché offline.

## Separación de responsabilidades

| Componente | Responsabilidad |
| --- | --- |
| Administración de Izar | Único lugar para crear, renombrar, desactivar y restablecer las cuentas. |
| Identidad existente | Valida credenciales y sesiones contra las mismas cuentas usadas por GYM. |
| Servicio `odin-sync` | Guarda y sincroniza exclusivamente datos de ODÍN por el ID estable de Izar. |
| `odin.sqlite3` | Base propia: valores actuales e historial de revisiones. Sin usuarios, contraseñas ni verificadores. |
| Cloudflare Pages Function | Transporte restringido desde `/api/odin/*` al servicio propio de ODÍN. |

No se clonan las cuentas. El adaptador de identidad utiliza únicamente `/api/login`,
`/api/session` y `/api/logout` del servicio existente en `127.0.0.1:8771`. Nunca utiliza
`/api/sync` de GYM ni importa su código de almacenamiento. Ese servicio sigue alojando
provisionalmente la identidad común; extraerla a otro proceso no es requisito de este bloque.

Cada acceso desde ODÍN crea una sesión distinta de la de GYM. El token se entrega al navegador
en una cookie `__Host-odin`, HttpOnly, Secure y SameSite=Strict; el adaptador lo presenta
internamente con el nombre que espera Izar. Cerrar sesión en ODÍN no cierra otra sesión de GYM.
Izar puede invalidar todas las sesiones de la cuenta al desactivar, eliminar el acceso o
restablecer su contraseña. ODÍN consulta la sesión en cada sincronización y no mantiene una
copia independiente que pueda seguir autorizando una cuenta revocada.

Renombrar el usuario conserva su ID. La eliminación de acceso tampoco borra automáticamente
el historial de ODÍN. Una cuenta nueva con el mismo nombre tiene otro ID y no hereda esos datos.

## Datos y contrato

`account-data.js` define las 18 claves persistentes que cubren las 19 secciones de la copia
actual. Las tres secciones del calendario comparten una clave: se transporta una sola vez.
La transferencia preserva los identificadores y usa una forma JSON estable para comparar
versiones. El formato de exportación sigue destinado a copias e importaciones manuales.

La lista excluye secretos del autenticador, contraseñas generadas, documentos abiertos,
consultas web, sesiones y bloqueos o presencia de ventanas. Las preferencias del generador
de contraseñas sí están incluidas.

Las alarmas comparten su programación. Activarlas, la próxima ejecución y el estado de
entrega pertenecen al equipo. Cuenta atrás conserva el sonido y sus avisos por dispositivo.
El historial de Pomodoro se comparte con sus preferencias. El temporizador comparte la
duración elegida y el sonido. La sesión de Pomodoro, el cronómetro y el temporizador en
marcha permanecen locales. La calculadora comparte historial, memoria y preferencias.
La edición de una operación y el resultado que se está mostrando permanecen en el equipo.

Se comparan apartados completos. Cambiar simultáneamente dos elementos de una misma colección
produce un conflicto de esa colección.

### Endpoints propios

- `GET /api/odin/health`: proceso disponible, no verifica que Izar esté disponible.
- `GET /api/odin/session`: cuenta de la sesión actual.
- `POST /api/odin/login`: `{username,password}`.
- `POST /api/odin/logout`: `{}` y cabecera `X-ODIN-Account`.
- `POST /api/odin/sync`: cabecera `X-ODIN-Account` y cuerpo:

```json
{
  "version": 1,
  "cursor": 0,
  "changes": [
    {"id":"odin-appearance-v1","baseRevision":0,"value":"{\"mode\":\"dark\"}"}
  ]
}
```

`value:null` es un borrado explícito. Las revisiones de borrado se conservan para que un equipo
que vuelva después de estar offline no resucite datos borrados. La cuenta se obtiene de la
sesión, nunca de un `userId` facilitado en el cuerpo.

Respuesta: `{version,accepted,conflicts,updates,cursor,more,deferred}`. `accepted` confirma
revisiones; `conflicts` conserva la versión central sin sobrescribirla; `updates` pagina el
historial de la cuenta. `more` indica revisiones pendientes de lectura. `deferred` indica que
no se procesaron todos los cambios por el límite de respuesta: el cliente debe conservarlos
y reintentarlos, sin considerar confirmados cambios ausentes de `accepted`.

Un reintento con el mismo valor ya aceptado devuelve la revisión existente. Una edición con
una revisión antigua devuelve conflicto. Todo lote se confirma en una transacción SQLite.

Límites de protección: 800.000 bytes por valor; 900.000 por petición; menos de 1 MB por respuesta;
20 MiB de datos actuales y 100 MiB de historial por cuenta. Alcanzar la cuota devuelve 507 y
revierte el lote. No se eliminan revisiones automáticamente. Estos límites no constituyen una
garantía de coste de Cloudflare; el despliegue deberá conservar el plan gratuito existente.

## Configuración para el futuro despliegue

Servicio Node.js 24 actualizado, con `node:sqlite` (la misma familia que el servicio de GYM):

- `ODIN_DB`: ruta obligatoria de **otra base de datos**, por ejemplo `/data/odin.sqlite3`.
- `ODIN_PORT`: `8773` por defecto; escucha solo en `127.0.0.1`.
- `ODIN_ORIGIN`: `https://odin.santiagosanz.info` por defecto.
- `IZAR_IDENTITY_URL`: `http://127.0.0.1:8771` por defecto. Solo admite loopback.
- `IZAR_IDENTITY_ORIGIN`: origen que espera el servicio existente; por defecto `https://gym.santiagosanz.info`.

Arranque, una vez configurado el entorno: `npm run accounts:server`.
El servicio rechaza una base con tablas ajenas a ODÍN antes de crear sus tablas: configurar
por error la base de GYM o Izar no añade tablas ni modifica sus cuentas.
Si se usa Docker en la Raspberry, habrá que resolver el acceso entre procesos locales
(por ejemplo, red de host en Linux); `127.0.0.1` dentro de contenedores separados no es compartido.
No se abre el panel local de Izar a Internet ni se modifica el servicio existente.

Variables de Pages, todavía **sin configurar**:

- `ODIN_SYNC_ORIGIN`: origen HTTPS del servicio de ODÍN a través del túnel existente.
- `ODIN_ACCESS_ID` y `ODIN_ACCESS_SECRET`: credencial de servicio para esa ruta, distinta de GYM.

El transporte admite únicamente las cinco rutas y sus métodos. Filtra cookies y cabeceras,
limita tamaños, rechaza redirecciones y marca respuestas `no-store`. Sin configuración responde
503: no cae a otro servidor ni abre acceso a GYM. No añadir secretos al repositorio.

Antes de arrancar: comprobar esquema y contratos de la identidad realmente instalada, hacer
copia de su SQLite, preparar el directorio propio con permisos restrictivos y verificar el
acceso al origen exclusivamente por el túnel protegido. No se han ejecutado estos pasos.

## Copias y recuperación

`openOdinStore().backup(destino)` usa la copia consistente de SQLite, incluida la información
confirmada que pueda estar en WAL. No copiar a mano solo el archivo principal mientras está
en uso. La prueba automatizada restaura la copia en otra base y compara ambas cuentas.

Pendiente: programar la copia, mantener versiones y una copia fuera de la Raspberry. La copia
de ODÍN contiene los IDs de las cuentas; la identidad de Izar necesita su propia copia para
restaurar la asociación completa. No se ha creado ninguna automatización.

## Siguientes bloques

1. **Completado localmente:** contrato, servicio independiente, transporte e integración con el contrato de identidad existente.
2. **Completado localmente:** almacenamiento por usuario, incorporación voluntaria, interfaz de cuenta y copias por perfil.
3. **Completado localmente:** sincronización al recuperar conexión, conflictos y actividad separada por equipo.
4. **Pendiente:** caché para abrir ODÍN sin red, despliegue en Raspberry y Cloudflare, pruebas con PC y móvil y copias programadas.

Pruebas específicas en `npm run test:accounts`, `npm run test:profiles` y `npm run test:sync`.
Compilación en `npm run build` y `npm run build:static`.

En Chrome se probó la misma cuenta ficticia en dos orígenes locales separados, con un SQLite
común. Se cortó la conexión de uno, se hicieron dos ediciones del catálogo y se eligió la
versión del servidor al reconectar. Falta probar en dos dispositivos con el Izar de producción.
