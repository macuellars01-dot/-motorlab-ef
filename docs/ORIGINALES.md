# Cómo comprobar los originales sin enviar credenciales

**No envíes bases de datos, JSON de juegos, vídeos, rutas privadas, archivos .env, cookies ni contraseñas.** Todo lo indicado a continuación se realiza localmente. No se necesita contratar servicios ni abrir puertos. No copies originales a la carpeta del proyecto ni a un directorio servido por la web.

## 1. Identificar lo que usa cada instalación

En UGOS abre Docker → Contenedores. Para cada instalación anota en privado el nombre del contenedor PostgreSQL, el de la API Python y las carpetas montadas. El servidor facilitado usa /motorlab-images y /motorlab-videos. La web estática de Alpha puede carecer de API o base propias. En ese caso revisa su carpeta de datos y el navegador que utilizabas. Si Alpha y Beta comparten la misma base, haz una sola copia de esa base.

En el administrador de archivos busca la carpeta original de RC45. La aplicación carga site/data/migration-snapshot.json, o data/migration-snapshot.json si la raíz publicada ya corresponde a site. El puente usa además data/games.json. Copia ambos si existen a una carpeta privada distinta. No los sustituyas por los del paquete nuevo. Los cambios posteriores pueden estar solo en el navegador. Conserva sus datos y usa la recuperación de perfiles descrita en INSTALACION.md.

## 2. Obtener una copia privada de la tabla items

Para una instalación con servidor original, pausa la edición en todos los dispositivos. En una terminal ya autorizada del NAS, entra en la carpeta ludomundo del ZIP extraído, donde está scripts. Usa una carpeta privada existente del NAS como destino padre. Estas órdenes se ejecutan en el NAS, fuera de los contenedores. Cambia los nombres de ejemplo. La primera orden solo lista nombres e imágenes.

```sh
docker ps --format '{{.Names}}  {{.Image}}'
umask 077
DB='nombre-contenedor-postgres'
API='nombre-contenedor-python'
DEST='/ruta/privada/existente/original-alpha'
sh scripts/original-db.sh "$DB" "$DEST"
```

La carpeta final debe ser nueva. Deben aparecer dos comprobaciones OK. El script utiliza la cuenta local configurada en el contenedor. No imprime claves ni solicita contraseñas. Ejecuta una lectura de public.items en transacción de solo lectura y crea un volcado lógico de la base completa. Las lecturas son independientes, por eso es importante evitar escrituras durante ambas. No modifica la base. Si el nombre de la base difiere de POSTGRES_DB, añade como tercer argumento su nombre simple, nunca una URL de conexión. Si falla el acceso o la tabla no existe, detente, conserva los originales y no cambies la autenticación. La verificación del índice de pg_dump no sustituye un ensayo de restauración en PostgreSQL separado.

### Ensayar la restauración de MotorLab sin conectar con el original

Ejecuta esta comprobación en el equipo de pruebas con Docker y la imagen postgres:16-alpine disponible localmente. El proyecto nuevo utiliza esa misma imagen. Acepta únicamente volcados de confianza creados por ti. Usa como DEST la carpeta que contiene items.json, original.dump y SHA256SUMS. No necesita el contenedor original ni credenciales.

```sh
sh scripts/verify-original.sh "$DEST"
```

La orden comprueba ambas sumas y crea un contenedor temporal sin red, sin puertos y sin montar carpetas del NAS. Restaura el volcado en memoria y vuelve a exportar public.items en orden estable y UTC. Si aparece «Restauración MotorLab verificada», la nueva exportación coincide byte a byte con items.json según SHA-256. El contenedor temporal se retira al terminar. Las copias originales quedan intactas. La verificación de contenido se limita a items, no incluye archivos multimedia ni ajustes externos.

Si falla, detén la migración. Comprueba que no hubo ediciones entre las dos lecturas del original. El ensayo usa PostgreSQL 16, un máximo de 1 GiB de RAM y 640 MiB de espacio temporal en memoria. Una versión posterior de pg_dump, extensiones no disponibles o una base demasiado grande pueden requerir otro entorno aislado. No restaures en la base activa para resolver el fallo.

## 3. Obtener el inventario privado de medios

Usa el contenedor de la API original con los dos montajes del apartado 1. Comprueba que la orden anterior terminó bien y ejecuta en la misma terminal. El inventario puede tardar porque lee cada archivo. Hazlo fuera del horario de uso.

```sh
(
  set -euC
  umask 077
  docker exec -i "$API" python -IB - < scripts/original-media.py > "$DEST/medios.json"
)
```

Si el ejecutable se llama python3, sustituye python por python3. Para otros montajes, añade las dos rutas internas entre comillas después del guion, primero imágenes y después vídeos. El fichero privado contiene rutas relativas, tamaños y SHA-256. Solo se muestran los recuentos en pantalla. Si falla, no uses el fichero incompleto. El inventario no contiene los medios. Conserva además una copia independiente de ambas carpetas mediante el administrador de archivos, sin mover ni sobrescribir originales. Repite con otro DEST para cada origen independiente.

## 4. Diagnosticar en el proyecto nuevo aislado

Solo después de preparar el entorno de pruebas de INSTALACION.md y comprobar que su base es independiente. Desde la carpeta nueva sustituye las rutas. Estos diagnósticos sin --apply no insertan registros.

```sh
docker compose exec -T app python -B migrate.py --motorlab < "$DEST/items.json"
docker compose exec -T app python -B migrate.py --rc45 < /ruta/privada/migration-snapshot.json
```

Para dos exportaciones de la tabla items utiliza la función de INSTALACION.md. Basta con ejecutar `comparar_ludomundo --motorlab`. No mezcles el JSON de RC45 con los de items en ese comando.

El modo --motorlab conserva la fecha de edición y, cuando difiere, guarda la del servidor en motorlabUpdatedAt. El modo --rc45 cuenta coincidencias exactas (same), fichas ausentes en el catálogo integrado (additional), variantes (changed), identificadores exclusivos del integrado (base_only), sesiones y unidades. Las posiciones de revisión empiezan en uno. No se borra lo que falta en Alpha. Las variantes bloquean la aplicación mientras no se revisen. La opción --reviewed-variants solo debe utilizarse tras revisar todas las diferencias en privado. Nunca desbloquea conflictos con registros ya guardados en PostgreSQL.

Para el ensayo de escritura únicamente en la base desechable, repite el diagnóstico correspondiente añadiendo --apply antes del signo de redirección. Repite después sin --apply y comprueba que new sea cero. Ante cualquier conflicto detente y conserva las dos copias. Verifica los archivos asociados con --media según INSTALACION.md. No se ha autorizado un cambio en producción.

**Para comunicar el resultado basta con los recuentos** de los diagnósticos y el total de imágenes, vídeos y vacíos. Conserva los archivos localmente. Si hay errores, comparte solo el texto después de retirar nombres, identificadores, direcciones y rutas.

## Comparar sin instalar ni abrir una terminal

Abre Comparar-RC45.html del paquete descomprimido en el navegador de tu ordenador. Puedes desconectar la red antes de abrirlo. Selecciona games.json del puente original y migration-snapshot.json de Alpha, o solo el archivo que hayas encontrado. Pulsa «Comparar en este dispositivo». El comparador contiene huellas SHA-256 de los identificadores y fichas de la integración antes de las personalizaciones. No necesita acceso al NAS. Los datos se leen en memoria y al cerrar la pestaña se descarta la comparación.

El mismo identificador con alguna diferencia cuenta como variante. El orden de los campos no afecta a la comparación. Los recuentos se refieren a los archivos el día de la copia. No reflejan modificaciones posteriores en PostgreSQL o en el navegador. Los desplegables indican posiciones para revisar en privado. «Descargar solo los recuentos» produce ludomundo-recuentos.json, sin identificadores, nombres, enlaces ni rutas. Es el único archivo que hace falta enviar para interpretar las diferencias de catálogo.

### Cómo interpretar fichas exclusivas
En Comparar-RC45.html despliega las posiciones de cada comparación. Entre las fichas que solo aparecen en el origen se distinguen coincidencias de título exacto, de fuente y página y marcas de revisión originales. Los grupos pueden solaparse. Antes de recuperar una ficha comprueba las reglas y las variantes. No sumes los tres grupos ni elimines fichas por compartir página. El recuento 2876 del test del puente se refiere al archivo games.json sin parches.

## Comprobar todos los archivos de una copia independiente

Antes de combinar Alpha y Beta, comprueba cada copia por separado contra su propio medios.json. En el entorno de pruebas monta solo la copia en los directorios multimedia de la aplicación como se explica en INSTALACION.md. Con el contenedor app en ejecución y DEST apuntando a la carpeta privada del inventario original, ejecuta desde la carpeta ludomundo del paquete nuevo

```sh
docker compose exec -T app python -IB -c "$(cat scripts/original-media.py)" --verify /srv/media/images /srv/media/videos < "$DEST/medios.json"
```

La comprobación lee cada archivo, incluso si ninguna ficha lo menciona. Compara ruta relativa, tamaño y SHA-256 sin mostrar nombres. En cada grupo expected es la cantidad prevista. missing cuenta ausencias, extra cuenta archivos adicionales, changed cuenta diferencias de contenido y empty cuenta archivos de cero bytes. Ante cualquier diferencia, error o inventario totalmente vacío detén la migración y comprueba los montajes. No borres archivos adicionales. Conserva el inventario original por separado. Esta comparación no valida los códecs ni sustituye la comprobación de enlaces con --media.

El inventario por sí solo acredita coincidencia de contenido. No acredita que se hayan leído dos ubicaciones distintas. Para las fichas enlazadas, --media también rechaza los archivos que comparten dispositivo e inodo entre ambas carpetas y los cambios detectados durante la lectura. Usa una copia independiente y conserva otra fuera del volumen original. Dos archivos distintos en el mismo disco siguen expuestos a un fallo de ese disco.

## Recuperar el catálogo privado del puente sin sustituir el integrado

En el entorno de ensayo independiente con copia de seguridad, guarda el games.json original en la carpeta privada DEST, fuera de la web. El archivo debe incluir todo el catálogo base. Desde la carpeta del proyecto de pruebas ejecuta primero el diagnóstico

```sh
docker compose exec -T app python -B migrate.py --games < "$DEST/games.json"
```

same cuenta coincidencias exactas y display_match las fichas cuyos campos exportados coinciden tras aplicar los valores vacíos de la interfaz y la limpieza de las transcripciones. Se conservan las clasificaciones y los campos de auditoría del integrado. additional cuenta los ID nuevos. Solo se permite aplicar un catálogo completo sin variantes reales, con altas manuales y sin conflictos. Si changed o base_only son distintos de cero, detente. Conserva el JSON íntegro. Este modo no importa sesiones ni unidades. Para una instantánea completa usa --rc45, que también distingue display_match. No combines ambos indicadores en la misma orden.

Solo para la base aislada, tras revisar las cifras y comprobar la copia de medios, ejecuta

```sh
docker compose exec -T app python -B migrate.py --games --apply < "$DEST/games.json"
docker compose exec -T app python -B migrate.py --games < "$DEST/games.json"
```

La última salida debe indicar new igual a cero. La comprobación de medios con --media sigue siendo independiente de la presencia de direcciones en la ficha. Las altas se consultan tras autenticar y sincronizar el dispositivo.

## Comprobación inicial desde Finder sin terminal

Abre Revisar-medios.html del paquete en Chrome en el Mac. Selecciona games.json y, desde el NAS conectado en Finder, la carpeta que contiene directamente los vídeos. Puedes añadir también la carpeta de imágenes. El navegador recibe acceso local a las carpetas seleccionadas. La página lee nombres y tamaños, sin transferir archivos. Comparte únicamente ludomundo-medios-recuentos.json. Si Finder no tiene conexión al NAS, usa una copia local. Una carpeta no seleccionada no se considera verificada.

La herramienta cuenta rutas distintas y distingue el nombre indicado en videoFilename de la ruta del enlace. Ante discrepancias no renombres automáticamente los originales. Para cotejar los bytes de las dos copias, --media acepta varias bases explícitas en el primer argumento entre comillas, separadas por espacios, igual que LUDO_LEGACY_MEDIA. Por ejemplo, --media "https://alpha.invalid/motorlab/media https://alpha.invalid:8443/" /origen /copia. Revisa siempre other, que puede incluir enlaces externos o direcciones sin configurar. No des por verificado ningún enlace omitido.

## Tildes y nombres de archivos
El servidor y --media buscan primero el nombre exacto. Si falta, aceptan un único nombre equivalente según Unicode NFC en esa misma carpeta. Esto permite leer una vocal acentuada que el Mac haya separado en letra y acento. No se renombran archivos ni se alteran las URL. Se rechazan coincidencias ambiguas, enlaces simbólicos y archivos vacíos. Conserva los archivos originales y comprueba la reproducción en la copia de prueba. El inventario completo --verify sigue exigiendo rutas idénticas para certificar la copia.

## Conservar la planificación de Alpha

Si migration-snapshot.json incluye sesiones o unidades, usa --rc45 para importar la instantánea completa. --games solo incorpora juegos. Comprueba en el diagnóstico los contadores sessions y units. Si ya importaste los juegos con --games, el importador compara su contenido y solo añade lo que falte. Una edición incompatible bloquea el lote. Conserva los perfiles de navegador y revisa PostgreSQL antes de concluir que una colección vacía en la instantánea significa que no hay más datos.

## Diagnóstico conjunto de las tres fuentes

El modo `--joint` acepta una lista JSON de exactamente tres objetos en este orden: la instantánea completa de Alpha, la exportación items de MotorLab y la de Beta. El instalador conserva esa lista en fuentes.json dentro del respaldo privado. Se requiere que Alpha cubra el catálogo integrado. No se selecciona una versión histórica por su fecha más reciente: las coincidencias entre los dos servidores deben ser iguales tras normalizar su envoltura. No se incluyen bajas ni se reemplazan fichas de Alpha. Se validan referencias sobre la unión de los registros seleccionados y el catálogo, antes de insertar y dentro de la transacción. No combina archivos multimedia ni revisa datos exclusivos de los navegadores. Una vez en el proyecto aislado, el diagnóstico puede repetirse con `docker compose exec -T app python -B migrate.py --joint < /ruta/privada/fuentes.json`. No lo uses sobre producción. Si pendientesRevision no es cero, quedan datos de origen que revisar; new igual a cero solo acredita que no faltan los registros seleccionados.

## Referencias multimedia de la migración conjunta

El primer arranque genera medios-referencias.json en el respaldo privado. Contiene las bases configuradas, las comprobaciones de referencias de Alpha y de las altas históricas y las bases candidatas sin autorización. Los contadores checked, missing_source, missing_copy, changed, unsupported y other tienen el significado descrito para --media. Los totales son por grupo y los archivos repetidos se cuentan una sola vez dentro de cada grupo; las incidencias other y unsupported se cuentan por referencia. El informe contiene direcciones de servidores: no lo subas a Git ni lo compartas completo.

No se redirige una base nueva por el mero hecho de encontrar un archivo con el mismo nombre. Antes de instalar, si se ha comprobado que los archivos de una base histórica corresponden al árbol multimedia combinado (inventarios originales, rutas, SHA-256 y sin colisiones ni selección por parámetros), puedes crear media-bases-aprobadas.txt en la carpeta privada de originales, con una base exacta por línea, incluida la barra final. Ejemplo ficticio: https://beta.invalid/media/. El instalador solo admite bases presentes en los registros seleccionados. Si faltan archivos, no coinciden los bytes o la extensión no es compatible, una base aprobada bloquea el arranque antes de importar. Si no se conoce el origen, omite ese fichero: las referencias originales se conservan y no se redirigen automáticamente. El cotejo local no acredita por sí solo el origen histórico ni los códecs, y no verifica enlaces externos. El acceso desde dispositivos y la reproducción real se comprueban aparte.
