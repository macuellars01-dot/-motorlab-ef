# LUDOMUNDO 2.0 en UGREEN

Para la base items de MotorLab y la instantánea RC45, empieza por [la guía de originales](ORIGINALES.md).

**Estado de integración. No instalar en producción.** Falta comparar la base y los medios de Alpha y Beta con los originales. Estas instrucciones describen la instalación aislada y los controles necesarios para aprobar el paso definitivo. No hace falta mantener encendido el Mac.

## Antes de cambiar nada

1. Guarda en una carpeta privada el paquete y su archivo de suma SHA-256. Comprueba en la máquina que lo generó que la suma coincide. Conserva el paquete anterior.
2. En la aplicación Docker de UGREEN identifica por separado producción, Alpha y Beta, sus carpetas, puertos y volúmenes. Registra las versiones de las imágenes. No reutilices conexiones, nombres de proyecto ni volúmenes existentes.
3. Antes de migrar, deja de editar en todos los dispositivos y confirma qué cambios solo están en cada navegador. No borres datos de Safari ni la aplicación anterior. Conserva los archivos de importación y exportación locales. Una copia de PostgreSQL no captura lo que nunca se sincronizó.
4. Para cada servidor original se necesita una copia lógica de PostgreSQL, una copia independiente de los medios y otra privada del Compose y la configuración. El código recibido usa public.items. Verifica las rutas y el esquema de cada instalación antes de continuar. No copies el directorio de una base en ejecución como sustituto de una copia lógica. Verifica una restauración en una base aislada antes de continuar. No subas estas copias al repositorio.

## Instalación limpia en entorno vacío

1. Descomprime en una carpeta nueva. Dentro de ludomundo deben aparecer compose.yaml y la carpeta scripts. Los nombres que empiezan por punto pueden estar ocultos.
2. Abre la terminal del equipo de pruebas en esa carpeta. Comprueba que Docker Compose v2 y OpenSSL están instalados. Ejecuta las órdenes de una en una. Detente ante cualquier error.

```sh
docker compose ls
docker ps
sh scripts/prepare.sh
sh scripts/preflight.sh
```

Continúa únicamente si aparece «Comprobación inicial correcta» y tienes autorización para instalar en el destino. Se revisan los permisos y las variables iniciales, la disponibilidad del puerto y la existencia del proyecto, su red y su volumen. Este diagnóstico se ejecuta en Linux con Docker local antes del primer arranque. No comprueba la capacidad del disco ni garantiza que el puerto siga libre después. Si detecta una instalación anterior, conserva sus datos. No borres los recursos para eliminar el aviso.

```sh
docker compose up -d --build --wait
docker compose ps
```

El proyecto usa el nombre ludomundo-final y el puerto 8096 por defecto. Si el puerto está ocupado, cambia solo LUDO_PORT en .env, repite el diagnóstico y utiliza ese número en los pasos siguientes. El archivo .env se genera una sola vez. Protege su copia como una contraseña. No envíes capturas ni lo compartas. Si ya hay un .env, el asistente se detiene. No cambies DB_PASSWORD después de crear el volumen.

3. Comprueba desde el propio servidor que http://127.0.0.1:8096 abre Inicio. La primera compilación descarga PostgreSQL 16, Python y psycopg. La base no publica puertos. La aplicación comprueba cada 30 segundos que la API acepta el token y puede consultar PostgreSQL. Si aparece unhealthy, detén la migración y revisa el estado de ambos servicios. Los servicios vuelven a arrancar con Docker salvo parada manual.
4. Para iPhone, iPad y ordenador se necesita una dirección HTTPS privada y exclusiva de Tailscale que apunte al puerto local de la aplicación. Mantén todos los accesos bajo el mismo origen, incluida la ruta /api. No reemplaces una regla existente. Verifica el modo de red de Tailscale antes de configurar la ruta, pues el bucle local de otro contenedor es distinto. Restringe el acceso al usuario y dispositivos autorizados. No habilites Funnel ni reenvíes puertos del router. La interfaz y el catálogo estático están disponibles para quien alcance esa ruta. La API requiere además el token.
5. En cada dispositivo entra en Sincronización. Copia únicamente el valor de MOTORLAB_TOKEN desde el archivo privado a la casilla de token. El navegador lo conserva durante la sesión de la pestaña. Configura la dirección HTTPS de la carpeta de medios existente si procede. Comprueba el mensaje Confirmado por el NAS y la recepción desde otro dispositivo.

## Migración controlada

El importador acepta una instantánea JSON con items del contrato /sync original, hasta 5000 registros. Conserva el ID, la fecha, los enlaces y los datos. No lee tablas antiguas directamente. No convierte formatos desconocidos. No establece conexiones con servidores externos. Solo opera contra la base del nuevo proyecto.

Copia el fichero privado en una carpeta segura fuera del proyecto. Sustituye la ruta de ejemplo. Ejecuta primero el diagnóstico.

```sh
docker compose exec -T app python -B migrate.py < /ruta/privada/items.json
```

Compara input, unique y new con el inventario de partida. Si hay variantes para el mismo identificador, resuélvelas en una copia de trabajo y conserva los originales. Solo tras verificar la copia previa y con autorización para el destino ejecuta la aplicación del lote.

```sh
docker compose exec -T app python -B migrate.py --apply < /ruta/privada/items.json
docker compose exec -T app python -B migrate.py < /ruta/privada/items.json
```

La última comprobación debe indicar cero nuevos. Verifica además ID y contenido de sesiones, fichas, unidades, eliminaciones y escenas. Comprueba imágenes y vídeos desde cada dispositivo. Las URL por sí solas no incluyen los archivos. Mantén las instalaciones originales disponibles durante toda la verificación.

## Copia y restauración del proyecto nuevo

Elige una carpeta privada con espacio disponible, ajena al repositorio y al volumen de PostgreSQL. Haz una copia antes de cada migración o actualización y otra tras verificarla. Conserva una segunda copia fuera del NAS.

```sh
sh scripts/backup.sh /ruta/privada/copias
sh scripts/verify-restore.sh /ruta/privada/copias/nombre.dump
```

Conserva juntos los tres archivos privados .dump, .dump.inventory y .dump.sha256. Puedes trasladarlos a otra carpeta. La primera orden imprime el nombre del archivo .dump que debes usar en la segunda. La copia no está cifrada. Guárdala en almacenamiento protegido y conserva otra copia independiente. Las sumas detectan daños accidentales y no acreditan el origen de una copia desconocida.

La segunda orden valida las sumas y restaura en una base nueva dentro de una transacción. Busca «Inventario verificado». La comparación incluye contenido, identificadores, revisiones, historial, cuotas de Gemini y reservas de GPT. Se usa la misma instantánea de PostgreSQL que al generar el archivo. Las copias anteriores de esta rama con una sola suma requieren comparación manual. Si falta un archivo, el inventario difiere o hay un error, conserva el origen y no actives la restauración.

El simulacro deja una base independiente para revisión. No redirige el servicio. Cada simulacro conserva su base y ocupa espacio. La orden con un solo argumento cubre PostgreSQL. Guarda aparte .env, los paquetes y los borradores locales.

## Vuelta atrás

Antes del cambio definitivo conserva la dirección privada anterior. Si aparece una discrepancia, deja de editar, guarda una copia del destino y conserva los cambios recientes. Detén solo la aplicación nueva con `docker compose stop app` desde su carpeta verificada. Vuelve a la dirección original sin eliminar contenedores ni volúmenes. No mezcles automáticamente registros de ambas bases. Para recuperar el proyecto nuevo, valida primero una restauración separada y su inventario. No actives la base restaurada sin revisar también el consumo de IA posterior a la copia. Mantén GPT desactivado.

## Comprobar una copia de imágenes y vídeos antes de migrar

Prepara dos carpetas privadas distintas, una con los originales y otra con la copia. Cada una debe contener las subcarpetas images y videos. Sustituye las rutas y la URL de ejemplo por la base que figura en las fichas antiguas. Usa rutas absolutas. El contenedor debe poder leer los ficheros como usuario 65534. No publiques los directorios ni cambies sus permisos para dar acceso general.

```sh
docker compose run --rm --no-deps -T \
  -v /ruta/original:/original:ro -v /ruta/copia:/copia:ro \
  app python -B migrate.py --media https://ejemplo.invalid/motorlab/media /original /copia \
  < /ruta/privada/items.json
```

El diagnóstico no escribe registros. Compara los bytes mediante SHA-256 sin descargar enlaces. Cuenta archivos únicos iguales (checked), ausentes o vacíos (missing_source y missing_copy), distintos (changed), referencias con extensión no servida o incompatible con el campo (unsupported) y referencias fuera de esa base (other). Se comprueban también rutas relativas de images y videos, con o sin el prefijo del origen configurado. Si aparece unsupported, conserva el original, prepara una copia en formato compatible y actualiza la referencia en la copia de prueba antes de repetir el diagnóstico. Cambiar solo el nombre del archivo no convierte el formato. Revisa aparte las referencias other. El control cubre videoUrl e imageUrls de juegos activos. No cubre archivos sin asociar ni comprueba la reproducción. Si existe un fallo o no hay coincidencias verificadas, se bloquea la importación con esta opción.

Tras validar la copia, añade --apply después de /copia en la línea de Python para repetir la comprobación al importar. Conserva los archivos originales. La operación mantiene las direcciones anteriores y no aloja los medios. La disponibilidad desde cada dispositivo requiere un servicio de medios privado accesible en esas direcciones.

### Copias con fecha externa
Si el registro exportado incluye updatedAt y falta esa fecha dentro de data, conserva el archivo tal cual. Al sincronizar, el navegador usa la fecha externa. Si ambas fechas existen y difieren, detén la migración y comprueba la copia de origen antes de continuar.

Si aparece «La clave y el identificador de un registro no coinciden», conserva el perfil del navegador sin borrar sus datos. La copia se ha detenido para evitar asociar contenido a otro registro. Revisa la procedencia de la ficha, la baja o el diagrama antes de reintentar. No cambies los identificadores para forzar la importación.

### Localizar incidencias multimedia
El informe de --media muestra hasta 20 incidencias en issues sin imprimir nombres, direcciones ni identificadores. record empieza en 1 y corresponde al orden de los registros únicos del lote. imageUrls[0] indica la primera imagen, imageUrls[1] la segunda y videoUrl el vídeo. Los totales incluyen las incidencias que no caben en la lista. Comprueba los archivos en privado y repite el diagnóstico antes de aplicar la migración.

### Copia conjunta con imágenes y vídeos

El script usa Python 3.8 o posterior si está disponible. Si falta, usa la imagen local del servicio app mediante Docker. En ese caso ejecuta las órdenes en el NAS desde la carpeta del proyecto con el servicio creado y espacio libre para un contenedor temporal. Usa rutas sin comas y un usuario con permisos de lectura y escritura en las carpetas correspondientes. Comprueba que la carpeta de medios contiene los dos directorios images y videos, sin enlaces simbólicos. Elige un destino privado fuera del proyecto y de los medios. Evita ediciones durante toda la operación. PostgreSQL y el sistema de archivos se leen por separado.

Desde la carpeta del proyecto, adapta las rutas y ejecuta la primera orden. Usa el nombre completo del .dump que imprime para la segunda.

```sh
sh scripts/backup.sh /ruta/privada/copias /ruta/privada/medios
sh scripts/verify-restore.sh /ruta/privada/copias/nombre.dump
```

Conserva juntos el .dump, .dump.inventory, .dump.sha256 y la carpeta .dump.media. No uses copias parciales. Los archivos se guardan sin cifrar. Protege el destino y conserva otra copia en almacenamiento privado independiente. El simulacro comprueba nombres y contenido antes de crear la base de revisión. Busca «Medios verificados» e «Inventario verificado». Si falta alguno, detente.

Para recuperar los medios verificados en una carpeta nueva, ejecuta esta orden con tus rutas.

```sh
sh scripts/media-backup.sh /ruta/privada/copias/nombre.dump.media /ruta/privada/medios-recuperados
```

Compara la suma impresa con el inicio de la tercera línea del .dump.sha256. El destino debe estar libre. La herramienta conserva subdirectorios y contenido, sin copiar permisos ni cambiar la aplicación activa. No descarga enlaces externos. El control de referencias de las fichas se realiza aparte con --media.

### Servir la copia privada desde LUDOMUNDO

Opción para una instalación nueva con HTTPS de Tailscale y un nombre de host exclusivo de la aplicación. Mantén el directorio privado fuera del proyecto. Debe contener images y videos. Comprueba que el usuario 65534 del contenedor puede leer los archivos y acceder a las carpetas sin hacerlas públicas. Usa una copia verificada y conserva los originales aparte.

Antes del primer arranque, añade estas dos líneas al .env privado del NAS adaptando la ruta absoluta.

```dotenv
LUDO_MEDIA_DIR=/ruta/privada/medios-recuperados
COMPOSE_FILE=compose.yaml:compose.media.yaml
```

El segundo archivo monta la carpeta en modo de solo lectura. Sin esta opción no se sirven medios privados locales. Abre LUDOMUNDO por HTTPS, configura el token y sincroniza. Las imágenes y vídeos del mismo origen se autorizan durante una hora mediante una cookie privada del navegador compartida entre pestañas. Al caducar, vuelve a sincronizar y abre de nuevo la ficha. En equipos compartidos borra los datos del sitio tras guardar los cambios y comprueba antes que no quedan datos locales pendientes.

Se admiten /images/, /videos/ y sus equivalentes bajo /motorlab/media/. Las direcciones absolutas de otro servidor siguen apuntando a ese servidor. La opción no mueve archivos, no reescribe enlaces antiguos ni publica los medios fuera del servicio. No habilites otros servicios en el mismo nombre de host.

### Usar archivos recuperados con enlaces absolutos de Alpha y Beta

Si las fichas apuntan a servidores anteriores, activa el montaje privado descrito arriba y añade al .env privado las bases antiguas separadas por espacios. Por ejemplo, sustituye estos dominios ficticios por las direcciones que precedían a /images/ y /videos/ en tus fichas.

```dotenv
LUDO_LEGACY_MEDIA="https://alpha.invalid:8443/club https://beta.invalid/media"
```

Usa solo bases sin credenciales, consultas ni fragmentos. Comprueba primero que los archivos de los dos orígenes están en la copia y coinciden cuando comparten ruta. Si dos archivos diferentes usan la misma ruta, deja sin configurar ese origen hasta resolver la diferencia.

Después de sincronizar, el reproductor y las imágenes usan la copia local para los enlaces coincidentes. La comparación incluye protocolo, servidor, puerto y carpeta. Los parámetros de consulta antiguos se conservan en la ficha y en la exportación, sin enviarse al nuevo servidor. La opción presupone archivos identificados por su ruta. Si el servidor antiguo seleccionaba el archivo mediante parámetros, conserva el acceso original. Sin configurar esta opción se siguen usando los enlaces anteriores.

### Combinar las copias multimedia de Alpha y Beta

Trabaja sobre dos copias privadas estables. Cada una debe contener images y videos. Comprueba primero que se pueden combinar, sin indicar destino.

```sh
sh scripts/combine-media.sh /ruta/privada/alpha /ruta/privada/beta
```

identical cuenta archivos con igual ruta y contenido. conflicts indica cuántas rutas tienen contenido distinto o son archivos en un árbol y carpetas en el otro. conflict_positions indica las primeras 20 posiciones en la lista combinada de rutas relativas, incluidas las carpetas, ordenada por caracteres Unicode desde 1. Los nombres se omiten por privacidad. Si hay conflictos, archivos vacíos o enlaces simbólicos, conserva ambas copias por separado y revisa las diferencias en privado. No actives los dos orígenes sobre una carpeta incompleta.

Si la comprobación termina correctamente, repite con una tercera ruta nueva fuera de los dos originales.

```sh
sh scripts/combine-media.sh /ruta/privada/alpha /ruta/privada/beta /ruta/privada/combinada
```

Solo usa la carpeta combinada si aparece «Copia combinada verificada». Se vuelven a comprobar ambos orígenes y el resultado. Una interrupción puede dejar un destino parcial. Elige otra ruta libre al reintentar. No se modifican las fichas ni se inicia el servicio. Verifica además las referencias de cada exportación con --media antes de instalar.

### Referencias ausentes al migrar
Si el diagnóstico de migrate.py muestra missing_references, el lote queda bloqueado. El informe indica hasta 20 incidencias, sin nombres ni identificadores. record empieza en 1 dentro del lote de registros únicos. games[0] señala el primer juego de una sesión y sessionOrder[0] la primera sesión de una unidad. unitId identifica el vínculo de la sesión a su unidad y gameId el de un gráfico a su juego.

Busca la ficha original o la exportación completa con los registros relacionados. Los registros pueden aparecer en cualquier orden dentro del lote. También se reconocen el catálogo incluido y los datos activos del destino. Una baja no satisface una referencia. No inventes identificadores ni elimines actividades para que el lote pase la comprobación.

### Recuperación desde una copia .ludo
Las copias cifradas se abren en el navegador. El servidor comprueba todos los registros del lote en una sola transacción antes de confirmar la recuperación. Si aparece «Faltan registros vinculados», busca una copia completa que incluya las fichas o actividades de las que depende el lote. Si aparece un conflicto, conserva las dos versiones y revisa los cambios del otro dispositivo. El servidor no reemplaza registros existentes durante esta operación. Actualiza el navegador y la API juntos antes de recuperar una copia.

### Fechas desconocidas

En juegos, sesiones y unidades del almacenamiento local antiguo sin fecha de modificación, el inicio de 1970 UTC es una marca técnica de fecha desconocida. No indica cuándo se creó la actividad. La sincronización compara revisiones del servidor para detectar conflictos.

Esta convención se aplica también al recuperar perfiles Alpha y Beta y a instantáneas de registros activos. Si falta la fecha externa, se conserva la de la ficha cuando existe. Una fecha inválida o una baja sin fecha requiere revisión. La recuperación no corrige esos casos automáticamente.

### Comparar Alpha y Beta antes de importar

Si conservas dos exportaciones JSON del contrato /sync, trabaja sobre copias privadas. En una terminal del proyecto de pruebas define esta función con las rutas de esas copias.

```sh
comparar_ludomundo(){
  {
    printf '['
    cat /ruta/privada/alpha.json || exit 1
    printf ','
    cat /ruta/privada/beta.json || exit 1
    printf ']'
  } | docker compose exec -T app python -B migrate.py --pair "$@"
}
comparar_ludomundo
```

Cada fichero debe contener al menos un registro. El máximo conjunto es de 5000 registros únicos. Revisa antes los medios de cada origen con --media. shared cuenta los registros iguales por tipo e identificador, ignorando solo la revisión del servidor de origen tras normalizar las fechas ausentes. Si conflicts es positivo, se detiene el lote completo. issues indica hasta veinte pares de posiciones en las listas items, contando desde uno. Revisa las diferencias en privado y conserva ambos originales. No se elige automáticamente la versión más reciente.

Solo después de comprobar el diagnóstico completo, las copias de seguridad y el destino aislado, ejecuta `comparar_ludomundo --apply`. Vuelve a ejecutar `comparar_ludomundo` y verifica que new sea cero. Los dos perfiles se insertan en una única transacción y se permiten referencias entre ellos.

### Comprobar la lectura de la base restaurada

Tras obtener «Inventario verificado», copia el nombre completo de la última línea «Base independiente creada» y úsalo en lugar del ejemplo. El servicio app debe estar en marcha.

```sh
sh scripts/check-restored.sh restore_20260101090000_123
```

El comando ejecuta el lector del servidor en modo de solo lectura sobre la base del simulacro. Comprueba los identificadores, las revisiones, la estructura de los registros y las referencias de las actividades. Busca «Lectura y referencias verificadas» y contrasta el número con records del inventario, incluidas las bajas. Si falla, conserva la copia y la base de origen sin activar la restauración. Los medios se verifican por separado.

## Paquete candidato y límites de recursos
Consulta ACEPTACION.md antes de utilizar el ZIP. El workflow de entrega conserva el archivo y la suma SHA-256 como artefacto de revisión si las pruebas del mismo commit pasan. Se fijan límites iniciales de 1 GiB de RAM y 1,5 CPU para PostgreSQL y 1,5 GiB y 2 CPU para la aplicación (256 PID por servicio). No son una medición de consumo del DXP2800; comprueba el espacio, la carga y los servicios previos antes de autorizar un arranque. Los medios originales siguen en solo lectura. No se autoriza el cambio de producción mediante la descarga del paquete.
