# Aviso maestro

Todos los vencimientos con sonido activado (alarmas, temporizador, concentración y cuentas atrás) se comunican a un único maestro. Las herramientas no reproducen sonidos ni muestran alertas de vencimiento por separado. Las pruebas de sonido manuales utilizan el mismo canal de audio.

El primer vencimiento reciente aporta nombre, origen y sonido. Los demás vencimientos concurrentes se consumen sin sustituir el aviso, sin reiniciar su plazo y sin crear una cola. También se absorben mientras el maestro está aplazado. Las herramientas conservan su propio estado normal de finalización y las alarmas recurrentes mantienen sus próximas fechas.

Hay cinco avisos como máximo, al vencer y a los minutos 1, 2, 3 y 4. Al minuto 5, el maestro caduca y se elimina. Recuperar ODÍN no reinicia ese plazo ni reproduce en bloque los avisos atrasados. El sonido depende de la activación del audio por el navegador; si está bloqueado, se muestra un botón para activarlo.

Recordar en permite elegir entre 5 y 30 minutos, y seleccionar/probar otro sonido para ese recordatorio. Solo cambia el registro temporal: se conservan el nombre y el origen, y no se modifica el sonido de la herramienta original. Cada nuevo vencimiento aplazado dispone de su propio margen de cinco minutos. Parar elimina el registro; tampoco reactiva eventos absorbidos.

`odin-alert-master-v1` guarda un único estado temporal. No crea elementos en las listas de alarmas, temporizadores o cuentas atrás, ni se incluye en las copias de configuración. Se limpia al parar o caducar. El tiempo con el navegador cerrado cuenta; la recuperación se realiza al volver a abrir ODÍN, en el mismo navegador.

La coordinación entre pestañas utiliza un bloqueo compartido del navegador y un propietario temporal del aviso. Solo ese propietario muestra/reproduce la alerta; el centro flotante abierto tiene preferencia. Hay una protección con caducidad para navegadores sin Web Locks.

Si el centro flotante ya existe, se conserva su contenido y configuración y la alerta completa se coloca antes del reloj y de los módulos. Mientras se muestra, no se duplica la tarjeta compacta del aviso. Una ventana abierta expresamente desde la alerta se cierra al parar o caducar. Al aplazar permanece abierta y vuelve al centro flotante, con la tarjeta fija del recordatorio en primera posición. Si se cierra manualmente mientras hay un aviso, este permanece pendiente y puede recuperarse en la página de ODÍN.

El navegador exige una acción del usuario para abrir Picture-in-Picture y para cambiar su tamaño. Por eso, cuando no hay flotante se muestra una alerta dentro de ODÍN, con un botón para abrir el centro flotante. En un flotante ya abierto, el botón de ampliar solicita un tamaño mayor. La apertura, posición, foco y dimensiones efectivas de la ventana exterior siguen sujetos al navegador. No se simula una apertura automática garantizada fuera del navegador.

El aviso funciona en Noche y Día. El selector de sonido y Recordar en comparten columna; Probar y los minutos ocupan la columna derecha, y Parar utiliza todo el ancho.

Validación: `npm run test:master-alert`, `npm run test:time-control`, `npm run test:countdown`, `npm run build` y `npm run build:static`.

La tarjeta del aviso pendiente permanece visible durante el aplazamiento en el Centro de tiempo y en el flotante, por encima del reloj y de los módulos configurables. Permite consultar la cuenta atrás y parar el recordatorio desde cualquiera de las vistas, con protección frente a controles de un aviso anterior. No tiene selector para ocultarla ni controles de orden.

El aviso dentro de ODÍN y la tarjeta del recordatorio aplazado ofrecen un botón con texto «Abrir flotante». Requiere una pulsación para respetar las restricciones del navegador. Si la ventana Picture-in-Picture o la emergente de esta página ya existe, se enfoca y reutiliza sin reconstruir el contenido. En la tarjeta que ya está dentro del flotante no se repite este botón.

Los estados se muestran como «Aviso en curso» y «Aviso aplazado». El título conserva solo el nombre del aviso; una alarma con el título genérico «Alarma» se presenta como «Alarma sin nombre». La alerta completa ocupa la primera posición y al aparecer devuelve el desplazamiento del flotante al inicio.
