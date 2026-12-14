# LUDOMUNDO 2.0 en UGREEN · Primer arranque

Usa este procedimiento una sola vez cuando autorices la instalación. La aplicación queda en el NAS y funciona con el Mac apagado. No actualices ni detengas los contenedores originales. La operación crea un proyecto nuevo y requiere espacio para otra copia de los medios, los volcados y las bases de datos. No publiques los archivos privados.

## Preparación

1. Desde Archivos de UGREEN crea dos carpetas hermanas de acceso privado, una para el ZIP descomprimido y otra llamada originales. Evita carpetas publicadas por nginx. Conserva los archivos Compose y las configuraciones originales en una ubicación privada.
2. Copia migration-snapshot.json de Alpha a originales. No lo introduzcas en la carpeta del código. Conserva games.json aparte. La instantánea completa incluye las sesiones.
3. En Propiedades de cada carpeta consulta su ruta absoluta del NAS. Para los medios usa la carpeta que contiene directamente images y videos. Los ejemplos de abajo suponen /volume1. Usa la ruta real de tu NAS, no la dirección SMB de Finder.
4. Deja de editar en los dispositivos mientras se generan las copias. Comprueba que tienes acceso a la terminal del NAS con permisos de Docker, no a la consola de un contenedor. No abras puertos al exterior. Si usas SSH, conéctate por la red privada.

## Una sola ejecución

Desde la terminal del NAS entra en la carpeta que contiene compose.yaml. Sustituye las tres rutas de ejemplo antes de ejecutar.

```sh
cd /volume1/privado/ludomundo
sh scripts/instalar.sh /volume1/privado/originales /volume1/docker/motorlab-videos
```

El asistente utiliza los contenedores motorlab-postgres y ludomundo-ia-beta-db-beta-1 con la tabla public.items. Crea respaldos de ambos y ensaya su restauración sin red. Copia images y videos y comprueba su contenido con SHA-256. Los medios originales se montan solo para lectura. Las ausencias previas se conservan como incidencias, sin borrar fichas. El programa importa Alpha y los registros activos inequívocos exclusivos de MotorLab y Beta en una sola transacción, sin superponer ediciones. Conserva los tres respaldos y deja pendientes las bajas, variantes y diferencias de metadatos. Los enlaces multimedia históricos se conservan. Se auditan las referencias de Alpha y de los registros históricos seleccionados contra el árbol local y su copia independiente. Se configuran las bases conocidas de Alpha y, opcionalmente, las otras bases aprobadas de forma explícita tras verificar los inventarios originales. Consulta el apartado de medios en ORIGINALES.md. La IA de pago queda desactivada.

El mensaje «Alpha y altas históricas inequívocas importadas en el proyecto independiente» confirma únicamente el lote seleccionado. El informe posterior debe indicar new igual a cero. Si pendientesRevision es mayor que cero, la migración es parcial y no se deben retirar los orígenes. La carpeta respaldo contiene archivos privados, incluida una copia de la configuración. Guarda otra copia en un dispositivo protegido distinto. No envíes el contenido de .env ni del respaldo.

## Acceso privado

El servidor solo escucha en 127.0.0.1:18766 del NAS. Desde el Mac esa dirección apunta al propio Mac. Para comprobar primero el servicio desde la terminal del NAS usa docker compose ps. Los dos servicios deben figurar como healthy.

Para el acceso permanente utiliza una dirección HTTPS exclusiva de Tailscale Serve. Comprueba antes el modo de red y las rutas actuales con estas consultas de solo lectura.

```sh
docker inspect --format '{{.HostConfig.NetworkMode}}' tailscale
docker exec tailscale tailscale serve status
```

Solo si el modo es host, el puerto HTTPS 8443 está libre en el NAS y en Serve, y la política de Tailscale limita el acceso a tus dispositivos, puedes publicar en la red privada con la siguiente orden tras autorizar el acceso. No uses Funnel. Si no se cumplen las condiciones, conserva la configuración y revisa la ruta con el administrador.

```sh
docker exec tailscale tailscale serve --bg --https=8443 http://127.0.0.1:18766
```

Abre la dirección HTTPS indicada por Tailscale. En Sincronización introduce solo el valor de MOTORLAB_TOKEN del archivo .env, leído en privado. Comprueba la confirmación del NAS, el catálogo y las sesiones desde otro dispositivo. Nunca copies DB_PASSWORD en la aplicación. La primera sincronización recupera los juegos manuales. Los filtros pueden ocultar fichas de revisión.

## Si se interrumpe

Detente en el primer error. Conserva .env, los volúmenes y los respaldos. No ejecutes una segunda instalación. Si los servicios nuevos ya arrancaron, docker compose stop desde la carpeta nueva los detiene sin borrar los datos. Sigue usando la aplicación original. Si activaste la ruta exclusiva de Serve anterior, retira solo esa ruta con docker exec tailscale tailscale serve --https=8443 off. Consulta INSTALACION.md para la restauración y USO.md para el trabajo diario.

## Resultado de la comparación automática

En la carpeta respaldo, comparacion.json contiene únicamente recuentos. Se genera sin red antes de importar. Alpha, MotorLab y Beta indican registros por origen. La comparación agrupa por tipo e identificador, compara el contenido completo del campo data y trata las bajas por separado. Una diferencia de metadatos dentro del contenido también cuenta como variante.

- soloAlpha y coincidencias indican registros de Alpha sin conflicto con las otras copias.
- soloMotorLab, soloBeta y adicionalCompartido cuentan registros activos que Alpha no incluye.
- variantes cuenta registros con el mismo identificador y contenido distinto.
- bajasEnConflicto indica registros activos en una copia y eliminados en otra. bajasSinActivo cuenta bajas sin versión activa.
- pendientes suma los registros adicionales, las variantes y todas las bajas, incluidas las bajas sin versión activa, una sola vez por identificador y tipo. Las bajas históricas también requieren cotejo antes de declarar la migración completa. El informe posterior.txt separa historicosSeleccionados de pendientesRevision, que cuenta lo que no se incorpora automáticamente. fechasOMetadatosDistintos identifica coincidencias históricas cuyo contenido coincide pero cuya envoltura normalizada difiere. Si pendientesRevision supera cero, conserva las instalaciones previas y revisa las diferencias antes de un cambio definitivo. No se aplica ninguna baja ni se sobrescribe Alpha. Un fallo de referencias o validación bloquea el lote completo.
