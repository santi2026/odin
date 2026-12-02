# Centro de control flotante

Los avisos de vencimiento se gestionan ahora mediante el [aviso maestro](AVISO-MAESTRO.md), que sustituye temporalmente el contenido del centro sin alterar su orden ni su configuración.

El Centro de tiempo de la cabecera y la herramienta Relojes permiten abrir una ventana compacta con la hora y módulos para temporizador, cronómetro, concentración, próxima alarma y cuenta atrás. El icono de configuración despliega los botones de tamaño Normal, Compacta y Mini, la elección del reloj digital o de fichas y los selectores para mostrar u ocultar módulos. La configuración se conserva en el navegador y se incluye en Administración, en «Centro de control flotante».

Los controles de pausa y continuación comparten el estado de las herramientas existentes. Los enlaces «Abrir» llevan a la herramienta correspondiente en una pestaña auxiliar que se reutiliza, dejando abierta la pestaña que sostiene la ventana flotante. Una sesión o temporizador que llega a cero se gestiona mediante los avisos de ODÍN; el centro flotante no reinicia automáticamente una sesión finalizada.

Cuando el navegador admite Document Picture-in-Picture, la ventana puede mantenerse sobre otras ventanas mientras permanezca abierta la página que la creó. Si se navega esa página a otra herramienta, el navegador cierra automáticamente la ventana siempre visible; hay que volver a abrirla. En otros navegadores se abre una ventana emergente compacta sincronizada, pero el navegador o el sistema operativo deciden si permanece siempre visible. Si el navegador bloquea ventanas emergentes, hay que permitirlas para ODÍN. El tamaño real también depende de los límites del navegador y de la pantalla.

La ventana flotante necesita que exista una página de ODÍN abierta para sus avisos; las restricciones del navegador, el sonido y los permisos del dispositivo pueden afectar a su funcionamiento. Cerrar una ventana no borra la configuración ni detiene los temporizadores activos.

En la configuración, cada módulo tiene flechas Subir y Bajar junto a su selector de visibilidad. El orden cambia inmediatamente y se guarda automáticamente, junto al tamaño y al diseño del reloj. Ocultar un módulo conserva su posición. La sección «Centro de control flotante» de Administración incluye el orden al exportar e importar la configuración; las configuraciones nuevas y las copias anteriores sin orden empiezan por Alarmas, Cuentas atrás, Temporizador, Cronómetro y Concentración. Un orden personalizado guardado se conserva. El reloj permanece en la cabecera.

Mientras exista un aviso maestro pendiente, una tarjeta fija aparece en primer lugar tanto en el Centro de tiempo como en el flotante. Muestra origen, título, tiempo restante y «Parar recordatorio». No forma parte de los módulos configurables: no se puede ocultar ni ordenar. Al aplazar conserva una cuenta atrás hasta el siguiente aviso; al parar o caducar desaparece.

Los estados se muestran como «Aviso en curso» y «Aviso aplazado». El título conserva solo el nombre del aviso; una alarma con el título genérico «Alarma» se presenta como «Alarma sin nombre». La alerta completa ocupa la primera posición y al aparecer devuelve el desplazamiento del flotante al inicio.
