# Guía de uso de LUDOMUNDO 2.0

## Primer acceso
Abre la dirección privada en Safari o Chrome. En iPhone o iPad, con HTTPS, usa Compartir y Añadir a pantalla de inicio. En ordenador puedes usar el menú de instalación del navegador. La primera visita debe realizarse con conexión. Espera a que termine de cargar el catálogo. Las pruebas automatizadas cubren Chromium y WebKit. Falta validar la instalación en dispositivos Apple físicos.

En Sincronización introduce el token de este servidor. El estado **Solo local** indica que los cambios siguen en el navegador. **Confirmado por el NAS** indica que la aplicación ha recibido y contrastado la respuesta del servidor. Si hay un error, no borres los datos del navegador. Comprueba Tailscale, la dirección y el token. Pulsa el indicador para volver a intentar. La aplicación también consulta al volver a la pestaña y cada minuto mientras está visible.

Si aparece **Hay dos versiones**, compara ambas copias. Puedes aplazar la decisión, aceptar la versión del NAS o autorizar reemplazarla por la local. Una baja remota impide reactivar el mismo ID por accidente. No edites a la vez en varias pestañas del mismo navegador.

## Juegos y vídeos
En Biblioteca escribe varias palabras. Puedes omitir tildes y combinar filtros. Marca la estrella de una ficha para localizarla con Favoritos. Usa Añadir juego o Editar ficha para completar los datos. Mantén separadas las reglas originales de las adaptaciones y anota las medidas de seguridad.

En la edición de la ficha escribe palabras del título o de las reglas en Buscar vídeos explicativos. Abre el resultado del catálogo para revisarlo y selecciona Usar este vídeo. También puedes abrir la búsqueda externa y pegar la URL comprobada. Sustituye la URL para cambiar el vídeo o vacía el campo para retirar la asociación. Esto no elimina el archivo. Las URL de imágenes y vídeos deben seguir siendo accesibles. La reproducción depende del navegador, de las autorizaciones y del servidor de medios.

## Sesiones y unidades
Desde el constructor añade juegos de la biblioteca y revisa las fases. En LUDO IA, el generador local funciona sin clave. Indica curso, alumnado, espacio, minutos por fase y cantidades de material. Distingue entre material disponible y obligatorio. Para excluir o exigir juegos usa nombres exactos o ID separados por punto y coma.

Para una unidad elige su nombre, el número de sesiones y la progresión. La selección estricta puede quedarse sin juegos compatibles. Revisa los materiales y los juegos recientes antes de decidir si permites repetir la vuelta a la calma. La aplicación no debe guardar una unidad incompleta.

Despliega cada sesión, ajusta minutos y agrupamientos, bloquea juegos y sustituye los demás. Usa Subir sesión para cambiar el orden de la propuesta. Antes de guardar verifica que el reparto y el material sean posibles y que nadie quede excluido. El cálculo automático es orientativo. Guarda la planificación y espera la confirmación del NAS. No se atribuyen referencias curriculares sin contrastar.

## LUDO IA
Usa el botón flotante o Consultar en LUDO IA desde la ficha o unidad. Puedes incluir la sesión actual. Revisa el proveedor y el consumo antes de enviar. Para crear una ficha describe edad, propósito, espacio y material. Pide cambios en la misma conversación. Verifica las coincidencias, edita la propuesta y pulsa Guardar fichas revisadas. Las propuestas de planificación también admiten revisión antes de importar. Una conversación no equivale a un registro guardado.

## LUDO Studio
Añade alumnado y material, selecciona un elemento y arrástralo. Cambia su color, tamaño o giro. Con Selección múltiple marca varios objetos y desactiva la casilla para arrastrar el grupo desde uno de ellos. El botón de equipo reúne los del mismo tipo y color.

Usa el modo de trayectoria y toca la pista para crear puntos. Mueve los puntos y decide si cerrar el recorrido. Para representar un pase, crea el recorrido del balón. Para relevos asigna intervalos de inicio y fin diferentes en porcentaje. Ajusta segundos y velocidad. Reproduce, pausa, reinicia y revisa a pantalla completa. Exportar SVG descarga una vista gráfica.

Selecciona el juego, nombra la escena y guarda en la biblioteca. Puedes crear varias escenas del mismo juego, buscar por nombre, abrir, renombrar y actualizar. Revisa la confirmación de sincronización. Una propuesta gráfica de IA requiere comprobar alumnado, equipos, materiales y movimientos antes de guardar.

## Vídeos públicos y proporciones de material
En la ficha pulsa **Buscar en Wikimedia Commons** para enviar solo las palabras que escribiste al servicio de búsqueda a través de tu NAS. Se requiere el token de sincronización. No incluyas datos personales. Reproduce el resultado, revisa su página de autoría y licencia y pulsa **Asociar este vídeo**. Guardar la ficha conserva la dirección original y el enlace de atribución. No se descargan ni redistribuyen archivos. El resultado puede ser irrelevante o no reproducirse en Safari. Usa el enlace a la fuente para comprobarlo. Si modificas la URL, se retira la referencia anterior.

El planificador local interpreta algunas cantidades explícitas en español, por ejemplo «dos aros y una pelota por equipo». Calcula un número común de equipos con el inventario disponible y descarta repartos imposibles cuando se indica un número fijo. Las expresiones ambiguas, las reglas especiales y los cambios manuales de agrupamiento exigen revisión docente.

## Recuperar registros guardados solo en el navegador

Para una transición de versión o una incidencia, abre **Sincronización → Copias privadas y recuperación**. La sincronización directa sigue siendo el procedimiento diario.

1. Elige el perfil de origen. El perfil actual incluye fichas personalizadas, sesiones, unidades, esquemas, escenas y marcas de baja admitidas. Alpha añade su biblioteca de Studio y MotorLab incorpora los diagramas de Beta en formato v1.
2. Usa una frase privada distinta del token de acceso y de al menos doce caracteres. Consérvala aparte. Pulsa **Descargar copia cifrada** y comprueba el archivo .ludo. No lo compartas en GitHub. Si pierdes la contraseña, la aplicación no puede recuperarla.
3. En el destino, configura el acceso al NAS. Selecciona el archivo en la sección de recuperación e introduce la contraseña de la copia. Pulsa **Comprobar antes de recuperar**. El navegador descifra el contenido localmente y compara los registros con los del NAS.
4. Si hay registros nuevos, revisa las cantidades y confirma solo si deseas incorporarlos al servidor seleccionado. Las coincidencias exactas se omiten. Cuando existen versiones diferentes del mismo ID, se detiene el lote. Guarda ambas copias para revisión.
5. Sincroniza y comprueba los datos desde otro dispositivo. Para editar un diagrama Beta recuperado, abre su juego y pulsa **Abrir esquema anterior**. Guarda la nueva escena en Studio. El esquema recuperado permanece intacto.

La copia necesita HTTPS o localhost. Solo puede acceder al almacenamiento de ese navegador y origen, con el mismo protocolo, dominio y puerto. Una dirección distinta, otro perfil o el almacenamiento aislado de una PWA pueden impedir que aparezcan los datos. No cambies rutas de producción ni borres la aplicación anterior para intentar acceder a ellos. Una ausencia de registros en esta pantalla no demuestra que se hayan perdido. No se incluyen los archivos multimedia, las contraseñas de conexión ni los cambios sin guardar. Las copias del navegador no sustituyen a las de PostgreSQL, medios y configuración. Límite de 5000 registros y 15 MB de datos antes del cifrado.

## Ajustar una unidad y preparar una sesión
En Unidades, abre «Editar planificación». Revisa los contenidos, objetivos, espacio y progresión. Reordena las sesiones y guarda. Si hay una edición más reciente en otro dispositivo, sincroniza y revisa sus cambios antes de volver a editar.

En el generador de sesiones de LUDO IA, indica el curso, el número de participantes, el espacio y las cantidades disponibles. Distingue el material que puedes usar del que debe aparecer en la sesión. Si faltan juegos compatibles, revisa las restricciones y el inventario real. Comprueba los turnos, las adaptaciones y el espacio en cada ficha. El cálculo de cantidades depende de las proporciones que el programa pueda reconocer en el texto.

## Enlaces multimedia en varios dispositivos
Utiliza una dirección accesible desde todos los equipos. En un teléfono, localhost apunta al propio teléfono. Para una aplicación HTTPS utiliza también HTTPS en los medios. Los enlaces completos conservan su puerto, sus carpetas y sus parámetros. Evita direcciones con credenciales o permisos temporales. Las miniaturas automáticas y la búsqueda de una variante H264 se limitan a vídeos MP4 sin parámetros en la carpeta videos de la base configurada. La sincronización guarda los enlaces y los archivos deben seguir disponibles en el servicio de medios.

## Si se interrumpe el guardado
Si la pantalla indica que el NAS no ha confirmado el cambio, conserva los datos del navegador. Recupera la conexión y pulsa Sincronizar. Una respuesta perdida puede corresponder a una operación que ya llegó a PostgreSQL. Reintentar el mismo cambio no crea otra versión.

Si aparece «NAS incompleto o anterior», detén las ediciones en los dispositivos. Comprueba que estás conectado a la instalación correcta y revisa el inventario de la última restauración. Conserva una copia privada del navegador antes de resolver discrepancias. No borres el almacenamiento local para quitar el aviso.

## Guardar una planificación de LUDO IA
Tras pedir una sesión o unidad, pulsa «Revisar e importar propuesta». Puedes cambiar los nombres, la duración total, los minutos de cada juego, las fases, los agrupamientos y las adaptaciones. Revisa el total de cada sesión. Debe incluir calentamiento, parte principal y vuelta a la calma en ese orden. Si necesitas cambiar los juegos, cierra la revisión y pide otra propuesta en el chat.

Pulsa «Guardar planificación» una sola vez. Se crean sesiones y unidades nuevas. Los identificadores de los juegos del catálogo se conservan. Si ves «Copia local. Pendiente del NAS», usa Sincronizar en el mismo dispositivo cuando recuperes la conexión. Espera la confirmación antes de usar otro dispositivo.

En las sesiones del generador con IA, la revisión muestra el curso, los participantes, el espacio, las cantidades disponibles y los minutos de cada fase. Puedes redistribuir el tiempo entre juegos de la misma fase. Para cambiar el reparto entre fases o la duración solicitada, modifica los parámetros del generador antes de repetir la solicitud. Al guardar se vuelve a comprobar el material reconocido en las fichas del catálogo local. La revisión docente sigue siendo necesaria para las reglas y adaptaciones escritas en texto libre.

## Relevos y pases en Studio

Dibuja el recorrido de cada participante. Selecciona a quien sale primero, activa «Selección múltiple» y toca a los demás en orden. Pulsa «Repartir relevos» para distribuir la animación entre ellos. Si usas «Equipo del mismo color», se utiliza el orden de creación. El relevo reparte los turnos, pero debes situar tú los puntos de encuentro.

Para un pase, selecciona al lanzador, activa «Selección múltiple» y añade al receptor. Introduce el inicio y el fin como porcentajes de la animación y pulsa «Crear pase». Por ejemplo, del 25 al 75 % en una escena de ocho segundos representa un pase del segundo dos al seis. Studio añade un balón con un recorrido editable entre las posiciones calculadas para esos instantes. El balón espera al inicio y se detiene al llegar. Los pases nuevos se ajustan si cambias la trayectoria o los turnos de los participantes. Puedes añadir puntos intermedios sin perder ese vínculo. Pulsa «Desvincular balón» para conservar el recorrido y editarlo de forma independiente. Mover el balón a mano, modificar su destino, cerrar el recorrido o quitar un participante también lo desvincula. Los pases antiguos siguen siendo independientes. Puedes deshacer y rehacer las dos acciones.

## Comprobar una representación de IA
En Studio, selecciona el juego y escribe el número de participantes. Despliega «Equipos, movimientos y material». Las cantidades son exactas. Deja en blanco las que no quieras fijar y escribe cero para excluir un elemento. Por ejemplo, para un relevo de ocho participantes indica cuatro azules, cuatro rojos y el número de personas que deben desplazarse durante toda la escena. El movimiento de un balón no cuenta como desplazamiento del alumnado. El límite es de 100 objetos, contando participantes y material.

Revisa las posiciones, la seguridad, el orden y las trayectorias antes de guardar. La comprobación cuenta los elementos y detecta desplazamientos. No interpreta por sí sola todas las reglas del texto libre. Si cambias la solicitud, genera otra propuesta.

## Reimportar fichas de juegos
La importación conserva identificadores distintos aunque coincidan el título y la descripción. Si una ficha con el mismo identificador cambia en campos reconocidos, la importación se detiene antes de añadir el lote. Revisa las diferencias y edita la ficha existente si quieres actualizarla. Usa otro identificador solo para una variante independiente. La exportación de fichas conserva referencias a los medios, no los archivos de imagen o vídeo.

## Elegir juegos en la sesión con IA
Escribe nombres exactos o identificadores del catálogo en Juegos obligatorios y Juegos excluidos. Separa varias entradas con punto y coma. Si dos fichas tienen el mismo nombre, utiliza su ID. La opción de evitar recientes toma las tres últimas sesiones modificadas, aunque no se hayan impartido. Si un juego obligatorio queda excluido o no cumple las restricciones de la sesión, revisa los parámetros antes de generar. Se conservan los ID obligatorios en la sesión guardada.

### Crear una unidad desde Sesiones y unidades en LUDO IA
Elige 1 para preparar una sesión independiente o entre 2 y 8 para crear una unidad en una sola petición. Indica los juegos por sesión, los objetivos, la progresión y las adaptaciones. La duración y los tiempos por fase se aplican a cada sesión. El máximo conjunto es de 48 juegos por propuesta para limitar el tamaño de la respuesta.

Los juegos obligatorios se incluyen en la primera sesión. Las exclusiones y el material obligatorio se respetan en todas. Para practicar un juego en varias clases marca «Permitir repetir juegos entre sesiones». Dentro de una sesión no se admiten duplicados. Revisa las notas pedagógicas, las fases y la organización antes de guardar. La coherencia pedagógica requiere revisión docente.

### Sustituir juegos durante la revisión de LUDO IA
En una planificación generada con el formulario de sesiones y unidades, abre «Juego de la fase». Las alternativas proceden de los candidatos compatibles de la solicitud inicial. Se mantienen los minutos y la fase. Revisa las reglas, el agrupamiento y las adaptaciones del nuevo juego. Si vuelves al anterior durante la misma revisión, recuperas sus notas. No se hace otra consulta a la IA.

Marca «Bloquear juego» para proteger una elección durante la revisión y después de guardar. Los obligatorios de la primera sesión están bloqueados de partida. Si no quedan alternativas compatibles, el selector permanece desactivado. Al guardar se vuelve a comprobar el catálogo y se guarda únicamente la selección final.

### Reabrir una planificación
Las nuevas planificaciones estructuradas de LUDO IA conservan los bloqueos y las exclusiones al sincronizar. En el constructor pulsa Desbloquear antes de quitar un juego protegido. Los obligatorios permanecen protegidos. Puedes redistribuir minutos si las tres fases mantienen su orden y suman la duración indicada. Al guardar se comprueban también curso, número de participantes, material y espacio. Las sesiones antiguas sin estas restricciones siguen funcionando como antes.

### Planificaciones locales sin IA
Al subir una sesión dentro de la unidad, sus juegos bloqueados y obligatorios se desplazan con ella. Las nuevas sesiones locales conservan el curso, el espacio, las existencias, el material obligatorio y los juegos excluidos al generarlas. El constructor vuelve a comprobar esos datos al guardar. Si eliges evitar repeticiones y permites repetir en la vuelta a la calma, el mismo juego solo se puede repetir si en ambas sesiones pertenece a esa fase.

### Cambios guardados sin conexión
Abre la configuración de sincronización para ver los registros pendientes por tipo y las bajas todavía sin confirmar. El recuento compara los datos guardados en este navegador con la última copia confirmada. La fecha usa el reloj del dispositivo. No incluye borradores abiertos ni indica si otro dispositivo ha realizado cambios desde entonces.

Si cierras la pestaña, vuelve a introducir el token en el mismo navegador y dirección cuando tengas conexión. Espera a que aparezca «Confirmado por el NAS». No borres los datos locales ni uses navegación privada para trabajar sin conexión. Si el navegador elimina su almacenamiento, esos cambios pueden perderse.

### Papelera del NAS
Abre la configuración de sincronización, pulsa «Consultar papelera» y comprueba el nombre, el tipo y la fecha. Pulsa «Recuperar» y confirma la elección. Se recupera el último contenido que el servidor tenía antes de la baja, con el mismo identificador. Si la conexión se interrumpe, sincroniza y consulta de nuevo la papelera.

Solo aparecen sesiones, unidades y representaciones de Studio sincronizadas antes de su eliminación y cuya baja ya llegó al NAS. Los borradores y registros que nunca recibió el NAS requieren una copia local anterior. Recuperar una unidad restaura sus datos sin trasladar las sesiones que se separaron de ella. Si recuperas una sesión cuya unidad ya no existe, aparecerá como independiente. No se modifica la organización posterior de otras sesiones.

En la papelera, busca «LUDO Studio» para recuperar una representación o animación. Se mantienen los objetos, las trayectorias y la asociación con el juego. Si falta la ficha, recupera antes el juego original con su identificador y vuelve a intentarlo. Una baja local todavía sin sincronizar no aparece en la papelera del NAS.

## Del planificador a Studio

Pulsa «Abrir distribución en Studio» en el juego de la propuesta local. Guarda antes cualquier dibujo pendiente. Se colocan los participantes y las cantidades de material reconocidas en la propuesta. Comprueba los grupos y las cantidades indicadas. Si falta información, completa la escena manualmente.

En «Distribución y movimientos» puedes crear otra distribución, consultar pistas de las reglas y aplicar movimientos a los objetos seleccionados. Usa selección múltiple en orden de turno. Para relevos elige al menos dos alumnos. Para pases selecciona un balón independiente y dos o más participantes sin trayectoria. Comprueba los obstáculos y los puntos de paso. Puedes deshacer los cambios y guardar una nueva representación con su velocidad y repetición.

### Biblioteca de RC45

Si ya tienes ludomundo-studio-backup.json, abre la configuración de sincronización, despliega «Copias privadas y recuperación» y selecciona el archivo en «Biblioteca antigua de Studio». Pulsa «Comprobar biblioteca RC45». Revisa el recuento y confirma la incorporación solo en el destino de pruebas. Si hay identificadores con contenidos distintos, el lote se detiene. No se recuperan las escenas marcadas como eliminadas en el archivo. Tras la confirmación del servidor, sincroniza el segundo dispositivo. Guarda ese JSON en privado porque carece de cifrado. Para nuevas copias utiliza la descarga cifrada .ludo.

En «Distribución y movimientos» puedes seleccionar al alumnado completo y aplicar un giro y una escala exactos al conjunto seleccionado.

### Repetir una importación de planificación
Con identificadores estables, la aplicación omite sesiones y unidades idénticas aunque cambie la fecha de edición del archivo. Si faltan identificadores se generan nuevos y no se garantiza reconocer una repetición. Cuando falte una unidad o una sesión vinculada, recupera el conjunto completo antes de reintentar. No borres las referencias del original.

## Trabajar con ChatGPT Plus sin una clave de API

En LUDO IA, abre **Usar ChatGPT Plus con texto**. No requiere conectar el NAS a Internet ni publicar el catálogo. No hay acceso directo de ChatGPT a la aplicación. Mantén LUDOMUNDO abierto mientras consultas ChatGPT.

1. Elige fichas nuevas, una sesión o una unidad y describe tu clase sin nombres ni datos personales. Por ejemplo, pide tres juegos de equilibrio para 24 alumnos de tercero, seis aros y una pista.
2. Para sesiones o unidades busca y marca entre 3 y 24 juegos. Pulsa **Preparar petición**. Solo se incluyen los títulos elegidos y referencias temporales, salvo que actives los extractos. Revisa la petición completa y evita compartir datos privados.
3. Pulsa **Copiar petición**, abre ChatGPT y pega el texto. Copia la respuesta y pégala en LUDOMUNDO. Mantén los códigos y los separadores tal como aparecen en la petición. Si cambias la selección o recargas la página, prepara otra petición.
4. Pulsa **Revisar antes de guardar**. Corrige las fichas, comprueba los posibles duplicados y revisa la seguridad. Marca las que quieras habilitar para el planificador. También puedes habilitarlas después en **Editar ficha**. Para una sesión comprueba las tres fases, los tiempos, los grupos y el material. La revisión de texto no garantiza la viabilidad pedagógica.
5. Guarda. Si aparece «Pendiente del NAS», solo se ha registrado la copia local. Entra en sincronización y comprueba la confirmación antes de usar otro dispositivo.

### De una ficha a una animación

Pulsa **Crear animación** al guardar una ficha o al abrirla desde la biblioteca. Studio selecciona el juego por su identificador. Guarda primero los cambios pendientes en la pizarra anterior. Ajusta el número de participantes, equipos y material. Puedes usar las herramientas manuales sin proveedor. Para generar con IA necesitas un proveedor configurado en el servidor, independiente de ChatGPT Plus. Con «Pedir animación con desplazamientos» activado se rechazan propuestas estáticas. Al generar una propuesta válida, Studio abre y desplaza automáticamente a la nueva pizarra, previa autorización de sustituir la pizarra actual. Si cambias la pizarra o sales de Studio mientras responde la IA, conserva la propuesta para abrirla manualmente con **Aplicar a una nueva pizarra**. Edita, reproduce y guarda con **Guardar nueva**. Espera la confirmación de sincronización antes de abrir la representación desde otra pantalla.

## Filtrar juegos por curso, tipo y descripción

En Biblioteca pulsa **Filtrar juegos**. Curso indicado selecciona cursos concretos, incluidos intervalos como «2.º a 4.º». Si la ficha solo contiene «6 a 8 años», no se interpreta como sexto curso. Para buscar también entre registros sin curso indicado, deja el selector en «Todos los cursos». Puedes combinar palabras del tipo y la descripción sin tildes y en cualquier orden. En el móvil, **Aplicar filtros** confirma la selección y cerrar descarta los cambios sin aplicar. **Limpiar filtros** restablece la búsqueda.

### Inventario ampliado de los planificadores
En la planificación con IA, despliega **Otros materiales disponibles y obligatorios** para indicar existencias de conos, picas, cuerdas/combas, colchonetas, bancos, raquetas, pañuelos, globos, petos, tizas, porterías, vallas y redes. Cero significa que ese material no está disponible. Los materiales obligatorios deben tener existencias. El planificador local también admite otras etiquetas del catálogo. Ambos reconocen cantidades explícitas por persona, pareja o equipo para las familias indicadas; una regla ambigua o una variante especializada del material requiere revisión. Las sesiones antiguas con nombres en plural siguen consultando las existencias equivalentes, sin cambiar sus identificadores ni sus datos guardados.

### Preferencias pedagógicas en LUDO IA
Indica contenidos, edad orientativa, agrupamiento preferido y adaptaciones sin datos identificativos del alumnado. Puedes elegir intensidad Baja, Media o Alta en la parte principal; si la fijas, las alternativas y el guardado respetan también una intensidad Baja/Media en el calentamiento y Baja al final. El modo Flexible deja la decisión al docente. La opción de evitar indicios de eliminación o castigo excluye coincidencias textuales; puede omitir fichas que describan alternativas inclusivas. Revisa las reglas completas y el reparto real, aunque el sistema no encuentre indicios. Los materiales y preferencias se conservan al guardar y editar sesiones nuevas.

Si LUDO IA indica que hay fichas no sincronizadas o modificadas, confirma primero la sincronización con el NAS y vuelve a generar. La ficha de IA muestra su procedencia y requiere revisión de nuevo si editas cualquier campo tras aprobarla. Para habilitar una ficha nueva en el planificador completa edad, material (incluido «Sin material»), espacio, intensidad, reglas y seguridad. Puedes guardar un borrador incompleto como pendiente de revisión sin sustituir el original.

### Exportar una animación de Studio
**Exportar SVG** conserva la imagen de la pizarra en el instante visible. **Exportar animación SVG** crea un archivo autónomo sin JavaScript que reproduce desde el inicio los recorridos, turnos, pases, velocidad y repetición configurados. Abre el archivo directamente en un navegador compatible con animaciones SVG (SMIL); algunos visores de imágenes, aplicaciones de mensajería y procesadores de texto solo muestran la imagen estática. No es un MP4 ni sustituye al registro editable de Studio. Guarda la representación y confirma la sincronización si necesitas editarla después. La exportación no llama a la IA.

## LUDO Vídeo IA (primera versión)
Abre LUDO Vídeo IA desde la pestaña principal. Pega un enlace público de YouTube/Shorts, selecciona el fragmento (hasta 180 segundos), el número de alumnos y autoriza el análisis por Gemini. No se descargan vídeos de YouTube: la ficha contiene su enlace original. Para guardar una copia local utiliza un MP4 propio o autorizado (hasta 8 MiB y 3 minutos) o el enlace directo a un MP4 de Wikimedia Commons con la página exacta de archivo y atribución/licencia. Se requiere habilitar el montaje adicional compose.video-ai.yaml y crear las subcarpetas videos/ludo-importados e images/ludo-importados en el directorio privado de medios con permisos exclusivos del usuario 65534. No modificar los permisos ni el montaje de los archivos históricos. Gemini consume una solicitud del cupo gratuito y nunca cambia a GPT para vídeo. Revisa y edita los campos de la ficha y la organización ilustrativa, actualiza la vista previa si cambias la distribución y confirma una única operación. Se crea una ficha pendiente de aprobación pedagógica, un vídeo H264/AAC y miniatura si la copia está autorizada, y una representación editable vinculada. La ficha y Studio se guardan en una transacción; si falla después de archivar, pueden quedar archivos no referenciados (con nombres por hash, reutilizables). La primera versión permite un juego por vídeo, detecta coincidencia exacta de fuente y no sobrescribe fichas. El análisis audiovisual depende de la compatibilidad del modelo y de que el vídeo sea público, y las plantillas no reproducen toda dinámica compleja. No se habilita descarga de YouTube ni acceso a enlaces arbitrarios.

### Redes sociales
El formulario detecta enlaces de Facebook, Instagram y TikTok al pegarlos. Para publicaciones de terceros sin acceso audiovisual autorizado, adjunta el MP4 ofrecido por la plataforma o el autor y conserva automáticamente su enlace original en la ficha. Para vídeos de cuentas autorizadas, el administrador puede configurar LUDO_FACEBOOK_READ_TOKEN y LUDO_INSTAGRAM_READ_TOKEN en el entorno del servidor (requieren permisos oficiales Meta; no incluidos ni habilitados por defecto). Facebook admite identificador numérico directo; los enlaces share/r y fb.watch necesitan copia autorizada. Instagram busca las primeras 100 publicaciones de la cuenta autorizada; TikTok requiere copia. No se extraen URL ocultas ni cookies. El límite actual es 8 MiB y 180 segundos.

Los tokens opcionales se pasan al contenedor desde el archivo privado .env mediante compose.video-ai.yaml; déjalos vacíos si no administras cuentas autorizadas. No se necesitan para adjuntar un archivo. La detección y la búsqueda de una ficha ya importada por su enlace no consumen cuota de IA.

La procedencia se consulta al pegar un enlace (sin consumo de Gemini): YouTube/TikTok mediante oEmbed, Wikimedia Commons mediante metadatos de licencia, Facebook e Instagram únicamente si la API autorizada facilita la cuenta. Meta retiró el campo público de autoría de oEmbed. Los datos no recuperados quedan desconocidos. En redes sociales el texto de atribución es opcional, pero la confirmación expresa del permiso de copia sigue siendo obligatoria; se registra como declaración del usuario, no como licencia comprobada. La licencia de YouTube/TikTok no se deduce de oEmbed.

### Obtención automática experimental (LUDO Media Engine)
Con el permiso explícito para obtención automatizada, el NAS intenta descargar un MP4 público mediante yt-dlp 2026.12.12 sin credenciales ni cookies. Solo se permite HTTPS a dominios de la plataforma, con comprobación de IP pública, límites de tiempo y tamaño y redirecciones restringidas. Máximo 32 MiB de origen y 180 segundos; compresión a menos de 8 MiB y verificación de duración/decodificación. La copia temporal queda en memoria (hasta tres propuestas, dos horas) y no se archiva hasta la revisión. Si se reinicia el servidor, hay que repetir el análisis. Se conserva el enlace y la cuenta cuando se obtiene. Deshabilitar con LUDO_SOCIAL_AUTO=no. No se garantiza la compatibilidad con todos los Reels ni autorización por el mero carácter público. Facebook ha superado una prueba real de descarga y compresión en el NAS fuera de la aplicación; Instagram/TikTok y el flujo integral siguen pendientes de prueba real.

Los juegos importados mediante LUDO Vídeo IA se agrupan por plataforma en «Fuente de procedencia» (Facebook, Instagram, TikTok y YouTube). El nombre del autor y la licencia se conservan en la ficha original. Las opciones de fuente se actualizan automáticamente al guardar o sincronizar juegos, sin necesidad de recargar ni analizar nuevamente el vídeo.

### Circuitos y clasificación
LUDO Vídeo IA admite una plantilla de slalom y relevos por calles (1–6, máximo 12 alumnos por fila), que representa el primer turno, las colas, los conos y los materiales activos acompañando al participante. No pretende reconstruir todos los turnos del vídeo. Se puede ajustar la plantilla y editar en Studio. La biblioteca admite múltiples materiales y espacios, y en fichas procedentes de vídeo deriva ciclos, agrupamientos y objetivos de los datos existentes. Se conservan los textos originales; la aprobación pedagógica sigue siendo necesaria para el planificador. Filtro «Origen de creación: LUDO Vídeo IA» y orden «Añadidos recientemente» (para fichas anteriores sin fecha de creación se aproxima por su última edición).

Para mejorar un juego de vídeo ya guardado, abre su ficha y pulsa «Crear circuito sin IA» en LUDO Studio. El formulario propone las cantidades de su última representación; comprueba y ajusta alumnos, calles y materiales. Abre el circuito, reprodúcelo y guarda como nueva representación; la original se conserva. No consume cuota ni cambia la ficha.

Los chinos (conos bajos flexibles o setas) son un material independiente de los conos altos. LUDO Studio los representa con un símbolo bajo y ancho, permite añadirlos y editarlos, y los incluye en los circuitos y las propuestas gráficas. El filtro Chinos reconoce también «conos chinos», «conos bajos» y «setas». Se conservan las representaciones antiguas; para cambiar sus materiales, crea un circuito nuevo ajustando las cantidades.


## LUDO Studio: reproducción 3D (experimental)
- La pizarra SVG sigue siendo el editor de objetos, posiciones, colores, escalas, trayectorias y turnos. Las escenas antiguas siguen siendo válidas; las nuevas pueden guardar acciones 3D opcionales.
- En **Reproducción**, selecciona **3D animado** (predeterminado) o **Pizarra 2D**. Pulsa Reproducir para abrir la vista animada. La selección de cámara y formato afecta a la visualización, no al juego.
- **Volver a editar en 2D** conserva el punto de reproducción; **Reiniciar** vuelve al inicio editable. Los cambios de objetos continúan utilizando el editor original.
- Los alumnos son figuras 3D procedurales articuladas. El movimiento de carrera sigue las trayectorias y turnos existentes; los pases vinculados tienen un arco visual. Selecciona uno o varios alumnos en el editor 2D y utiliza **Acciones del personaje (3D)** para asignar caminar, correr, saltar, agacharse, recoger, lanzar, recibir, levantar brazos, girar o estar quieto, con intervalos desde/hasta en porcentaje (máximo 20 por alumno, sin solapamientos). Las acciones se guardan con la representación, pueden eliminarse y deshacerse. Los gestos de recoger, lanzar y recibir son animaciones corporales. El transporte se configura aparte en el objeto. No se deducen automáticamente reglas, tanteos ni narración.
- El motor Three.js r160 (MIT) está incluido en el paquete y el caché PWA. No se necesitan credenciales ni un proveedor de vídeo. Si WebGL o el motor no están disponibles, se vuelve al SVG.
- **Grabar vídeo 3D** captura la reproducción del lienzo desde el inicio. La grabación de una escena sin repetición termina al finalizar; para una escena con repetición pulsa Detener y descargar. MP4 o WebM según el navegador. No contiene audio ni elementos externos al lienzo. Comprueba el archivo antes de compartirlo.
- Pendiente de comprobación en dispositivos físicos, carga de escenas numerosas, compatibilidad del vídeo y validación visual respecto a la referencia.

### Recoger, transportar y soltar materiales
Selecciona un balón, aro, cono, chino, pica, cuerda o raqueta sin recorrido propio. En **Recoger y transportar material**, elige el alumno y los porcentajes de recogida y suelta; el alumno debe estar cerca del objeto al comienzo. El objeto seguirá su mano derecha en 3D y la posición del alumno en 2D; al terminar se queda en el suelo en el punto de entrega. Puedes encadenar varios transportes no solapados (hasta 20 por objeto; un objeto por alumno a la vez). Añade al alumno los gestos de agacharse o recoger si los necesitas. El transporte no genera una trayectoria de lanzamiento ni una simulación física; revisa la proximidad tras cambiar recorridos. Al borrar un alumno se eliminan sus vínculos; al duplicar un material se crea una copia independiente. Añadir una trayectoria propia al material sustituye su transporte. Las escenas anteriores permanecen compatibles. Para exportar una escena con transportes utiliza la grabación de vídeo 3D: el SVG animado no admite este vínculo.

### Generación de acciones 3D con LUDO IA
Activa **Pedir animación con desplazamientos** y **Generar acciones y transportes 3D según las reglas**. Indica el número de alumnos y revisa las cantidades de materiales. El servidor solicita una propuesta de trayectorias, acciones y transportes basada en la ficha del juego. Comprueba los índices de objetos, intervalos, solapamientos, materiales admitidos y proximidad de recogida antes de devolverla; el editor vuelve a validar los datos al importarlos. Si las reglas no justifican una acción especial, la lista puede estar vacía. La propuesta no se guarda automáticamente y no certifica que la secuencia represente toda la mecánica del juego. Revisa los movimientos antes de guardar. La opción de generar solo las trayectorias sigue disponible. Requiere el servidor LUDO IA actualizado y un proveedor configurado; no se ha verificado todavía con una llamada real al proveedor del NAS.

### Cámaras y presentación del vídeo
En **Cámara**, además de las tres vistas fijas, puedes seleccionar **Giro cinematográfico** (la cámara gira alrededor de la pista según el tiempo de la escena) o **Seguir a un alumno** (primer plano móvil del participante seleccionado). Para ver todo el grupo, vuelve a la perspectiva general. En **Textos y marcador del vídeo**, escribe un título y añade hasta 30 momentos del 0 al 100 %. El texto se mantiene hasta el siguiente momento; déjalo vacío para ocultarlo. Introduce las dos puntuaciones si quieres actualizar el marcador azul/rojo; en blanco conserva la puntuación anterior. Se actualiza al reproducir o desplazar la línea de tiempo, y se compone sobre el mismo lienzo WebGL que se graba. Los textos y marcadores se guardan con la representación, sin modificar escenas antiguas. Las puntuaciones son manuales y no resultado de una simulación deportiva. Los controles de cámara son de visualización y no se guardan en la escena. Los momentos se editan por separado y no forman parte del historial de deshacer de objetos.

### Narración y subtítulos
Activa **Narración durante la reproducción** y elige una voz en español disponible en el dispositivo. La narración lee el título antes del primer momento y los textos de la línea de tiempo al llegar a ellos; se detiene al pausar, cambiar de vista o empezar a grabar. Si un texto es demasiado largo para su intervalo, puede interrumpirse al comenzar el siguiente. La voz y su calidad dependen del sistema y del navegador; no se utiliza una API de pago desde LUDO Studio. Las voces del dispositivo no se incluyen directamente en el MP4/WebM. La opción de voz local del NAS permite crear una pista separada de narración y mezclarla al grabar. **Exportar subtítulos SRT** crea un archivo de subtítulos de una vuelta, con tiempos adaptados a la duración y velocidad configuradas, para editar o combinar posteriormente con el vídeo. Los personajes incluyen rasgos faciales, peinados, parpadeos y movimiento de reposo procedurales. Las capturas de prueba de WebGL se publican como artefacto `ludo-studio-3d-preview` en la ejecución de GitHub Actions, cuando finaliza correctamente el paso de captura.

### Grabación con narración local (experimental)
Marca **Incluir voz local del NAS en el vídeo**, desactiva la repetición y pulsa **Grabar vídeo 3D**. El NAS sintetiza los textos con eSpeak NG en español, sin API externa ni consumo de cuota de IA. La voz es sintética, no de calidad humana. El servidor necesita la nueva imagen Docker con espeak-ng. Si un texto no cabe en su intervalo, la generación devuelve un aviso: acórtalo o aumenta la duración. El navegador mezcla la pista WAV con el vídeo mediante Web Audio y MediaRecorder; la reproducción de esa grabación se sincroniza con el reloj de audio. Requiere acceso autenticado al NAS y compatibilidad del navegador. La prueba automatizada genera voz con el motor local y utiliza una respuesta simulada del endpoint para verificar la existencia de las dos pistas con ffprobe; no sustituye una prueba con el NAS real. El formato vertical incorpora ahora **Encuadre de la actividad**, que ajusta el zoom a los participantes y materiales. La captura de prueba comprueba el ajuste del lienzo antes de fotografiarlo.

### 3D automático y vista sencilla
Activa una vez **Crear una animación 3D al guardar una ficha nueva** en LUDO Studio o al revisar una ficha de LUDO IA/importación de vídeo. El número habitual de alumnos se usa solo cuando la ficha no contiene una cantidad inequívoca; es una hipótesis de demostración editable. La preferencia queda en el navegador, no en la base de datos. Una vez guardada y sincronizada la ficha, se solicita a Gemini una escena de una ronda, con trayectorias, gestos y transportes, sin recurrir automáticamente a GPT. Mantén abierta la aplicación mientras se procesa. Para los juegos de vídeo se usan las cantidades de la propuesta de importación confirmada y se conserva la representación ilustrativa inicial; la nueva escena es igualmente un borrador y no supone aprobar la ficha para el planificador. La importación sigue requiriendo acceso autorizado al vídeo o a una copia permitida. Una ficha de IA pendiente de revisión genera su borrador después de aprobar las reglas y la seguridad. Si falta cuota, conexión, desplazamiento válido o un material no puede representarse, se informa del fallo y no se sustituye ninguna escena. En las fichas del catálogo puedes pulsar **Generar 3D automáticamente** y posteriormente **Ver 3D automático**. El modo sencillo oculta los controles avanzados y permite volver a mostrarlos; conserva las herramientas originales. Los nuevos personajes son modelos procedurales propios con proporciones revisadas, pies y manos articulados, poses interpoladas de marcha/carrera y fases de salto. No son modelos escaneados ni animaciones capturadas de personas reales. Calidad **Automática** reduce resolución y desactiva sombras para 18 alumnos o más; también puedes elegir Alta o Fluida manualmente. El rendimiento real depende del dispositivo. No se ha certificado aún una clase completa en iPad ni el proveedor real de Gemini.
