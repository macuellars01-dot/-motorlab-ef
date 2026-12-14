# Evidencias y límites

Las ejecuciones de integración usan un proyecto Compose independiente y datos de prueba. GitHub Actions construye desde el archivo ZIP extraído, inicia PostgreSQL 16 y la API y prueba el navegador. Los pasos se conservan en [Studio browser checks](https://github.com/macuellars01-dot/-motorlab-ef/actions/workflows/studio-browser.yml?query=branch%3Aludomundo-2-final).

| Prueba | Resultado observado |
|---|---|
| python -B -m unittest discover -s backend | 95 casos correctos. Búsqueda, adaptadores, validación, diagramas, restricciones de sesión, cuotas y migración |
| node tests/participation.cjs | Cinco casos correctos de cantidades por persona, parejas impares, equipos fijos, material combinado y texto ambiguo |
| tests/studio-smoke.cjs | Chromium y WebKit. Sesión de 45 minutos, unidad de 12 sesiones con calma repetible y sin materiales obligatorios, editor, animación, SVG y recarga local |
| Restricciones estrictas | El escenario con aros y pelotas obligatorios, doce sesiones y sin repetición carece de candidatos para la segunda calma. El test acepta una explicación sin guardar datos parciales. No demuestra que exista un plan estricto |
| tests/nas.cjs | Chromium en 390, 820 y 1440 píxeles. Seis vistas, token erróneo, dato inválido, reintento, conflicto, operación atómica, baja lógica, intercambio entre clientes, favorito y modo sin red |
| Guardado y revisión | Alta desde formulario, revisión de ficha con respuesta IA simulada, unidad de tres sesiones, edición de minutos, bloqueo y sustitución. Datos confirmados por PostgreSQL y recuperados en un segundo cliente |
| Regresión de edición local | Se abre la representación desde otra ficha sincronizada y se comprueba que una edición concurrente de sesión no se sobrescribe al cancelar el guardado como copia |
| tests/budget_pg.py | PostgreSQL real. El cambio mensual se simula insertando un asiento antiguo. Solo una de ocho reservas GPT simultáneas y dos de cinco intentos Gemini con cuota dos. Uso ficticio de tokens |
| tests/migrate.sh | Instantánea sintética con ID y vídeo. Diagnóstico, alta, reintento sin duplicado y rechazo de variante conflictiva |
| Restauración | pg_dump y pg_restore en base nueva. En la primera comprobación local coincidieron la cuenta de cinco registros y la huella agregada. Se comprueba también la integridad SHA-256 del archivo |

## Ejecuciones completas verificadas

- 5eada21 · [Python y JS](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/48949819256), [trayectorias](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/48949819254) y [navegadores y paquete](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/48949819260).
- 840a4d2 · [primera ejecución desde ZIP](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/48949456626).

## Pendiente antes de instalación

No se hicieron solicitudes de pago, conexiones al NAS, restauraciones con datos de producción, pruebas físicas en iOS ni verificaciones de cuentas de IA. La simulación del chat se limita a la respuesta generativa. No acredita la calidad pedagógica del proveedor. Los vídeos externos no se verificaron. El catálogo empaquetado no incluye archivos multimedia privados. Falta comparar la exportación original y los datos de cada navegador, comprobar capacidad bajo carga real y validar una recuperación completa con los medios.

La búsqueda en Commons se probó con respuestas simuladas, incluidos tipos de archivo y dominios rechazados, consulta inválida y error del proveedor. Chromium seleccionó un resultado simulado y comprobó el enlace de atribución en otro cliente a través de PostgreSQL real. No se verificaron la disponibilidad de Commons ni la reproducción de un vídeo real.

## Recuperación de datos del navegador
El flujo tests/recovery.cjs utiliza datos sintéticos en perfiles de prueba. Verifica el contenido descifrado de un archivo de Alpha, la exclusión de ajustes de acceso y el rechazo de contraseña errónea y archivo alterado. Prueba cancelación, incorporación en PostgreSQL, reintento sin duplicado y rechazo de una variante. También recupera un diagrama v1 desde el almacenamiento de MotorLab y lo abre en Studio. No se ha leído ningún navegador de producción.

## Reproducción y PWA
tests/playback.cjs genera en Chromium un vídeo WebM VP8 sin audio y usa FFmpeg con libx264 para crear un MP4 H.264 sintético. Se comprueba también la carga de un fotograma al faltar el póster. FFmpeg solo se necesita en el entorno de pruebas. Un servidor HTTP local entrega el vídeo y un JPEG en otro puerto. El primer cliente crea la ficha y el segundo la sincroniza desde PostgreSQL. Se comprueba que las rutas, el puerto y las consultas se conservan, que el tiempo de reproducción avanza, que el JPEG se decodifica y que el servidor multimedia no recibe la cabecera de autenticación de la API. Quedan pendientes la reproducción con audio, Tailscale y Safari físico.

tests/nas.cjs comprueba sin red los tamaños reales de los iconos de la PWA y de Apple. Los PNG se compilan desde el JPEG original de 96 píxeles mediante scripts/build-icons.py con Pillow. El escalado no añade detalle al original.

## Restauración desde el paquete
tests/restore.sh ejecuta los scripts del ZIP en GitHub Actions. Usa una carpeta distinta para restaurar y compara registros, historial y las dos tablas de consumo con la instantánea exportada. Prueba también una huella histórica distinta con la misma cantidad de filas y las sumas externas recalculadas. Se espera un rechazo. Las pruebas negativas se ejecutan únicamente en bases aisladas.

## Interrupción después del guardado
tests/sync-retry.cjs corta la entrega al primer navegador después de recibir una respuesta real del servidor. El segundo navegador lee la ficha y el primero reintenta. Ambos conservan la revisión 1. Se alteran después tres respuestas de lectura en Playwright para simular una ausencia, un duplicado y un contenido distinto con la misma versión. La copia local se conserva. tests/nas.cjs comprueba que las escrituras con revisiones conocidas ausentes o anteriores en el destino reciben 412 sin inserciones.

## Revisión de planificación de IA
tests/ai-plan.cjs simula una propuesta de dos sesiones. Chromium comprueba el ancho del diálogo, rechaza una suma incorrecta sin crear registros y guarda una adaptación docente. Otro cliente recupera las sesiones en orden y comprueba su asociación con la unidad y el reemplazo de identificadores temporales. PostgreSQL es real y el proveedor es simulado.

## Restricciones después de editar
En tests/nas.cjs se usa una respuesta simulada del generador. El diálogo rechaza 9, 31 y 5 minutos cuando se han pedido 10, 30 y 5. También rechaza una ficha que pasa a exigir 50 pelotas sin existencias. Tras recuperar las condiciones válidas se confirma desde otro cliente la persistencia del número de participantes, el inventario y los tiempos por fase.

## Relevos y pases
tests/relay.cjs usa Chromium y comprueba la selección insuficiente y el rechazo de un relevo sin recorrido. Mide las posiciones horizontales de dos participantes y un balón en cinco instantes, al deshacer y rehacer el pase y después de abrir la representación sincronizada en otro cliente. El pase ocupa del 25 al 75 % de la escena.

En otra prueba del mismo flujo se cambia el recorrido del receptor desde el segundo cliente. El balón llega a la nueva posición al 75 % de la escena. Se añade un punto intermedio, se desvincula el pase y se comprueba que una segunda edición del receptor mantiene el destino anterior del balón. La API rechaza vínculos al propio balón, al mismo participante y a un ID inexistente.

## Recuentos gráficos
backend/test_diagram_limits.py prueba combinaciones imposibles sin llamar al proveedor, un resultado correcto, una ruta inmóvil, un balón excluido y una portería ausente. tests/diagram-limits.cjs comprueba en Chromium el rechazo previo de equipos incoherentes, el bloqueo de la pizarra incompleta y la aplicación de una propuesta corregida. Los proveedores están simulados.

## Carga de sincronización
tests/sync_load.py crea un esquema temporal independiente y ejecuta la API en la interfaz local del contenedor de pruebas. Usa 2724 fichas sintéticas de 65 palabras con vocabulario repetido, cuatro clientes concurrentes y 16 lecturas por variante. Compara los registros de todas las respuestas con el conjunto sembrado. También comprueba la negociación de gzip y el rechazo explícito mediante q=0.

| Respuesta | Bytes por cuerpo | Mediana local | Máximo local |
|---|---:|---:|---:|
| Sin comprimir | 1979204 | 158,5 ms | 230 ms |
| gzip nivel 1 | 318247 | 195 ms | 345 ms |

La reducción del 83,9 % corresponde a esta muestra. El tiempo incluye la transferencia local y la comprobación en el cliente. Se ejecutó primero la variante sin comprimir. No se midió una conexión Tailscale ni un NAS físico. No se extrapola la tasa de compresión a fotografías o vídeos. Las mediciones de cada ejecución de integración se imprimen en el trabajo nas de GitHub Actions.

## Exportación y reimportación
tests/catalog-roundtrip.cjs descarga el JSON desde Chromium y lo vuelve a validar contra el mismo catálogo. Comprueba dos identificadores con texto coincidente, repeticiones exactas y seis variantes conflictivas. Otra prueba importa una ficha sintética, la sincroniza con PostgreSQL y comprueba desde un segundo cliente las referencias a dos imágenes, el vídeo, su nombre y atribución, el favorito, el curso y la intensidad. Prueba las referencias, sin descargar contenido externo.

## Cierre de reservas
tests/budget_pg.py parte de la tabla anterior en un esquema de prueba, aplica la actualización dos veces y comprueba la conservación del asiento original. Simula fechas a ambos lados del cambio de mes, una respuesta válida y un tiempo de espera agotado. El segundo intento queda bloqueado antes de abrir otra conexión. backend/test_usage_guard.py comprueba seis respuestas incoherentes con reserva simulada. Ninguna prueba usa credenciales de pago.

## Selección de juegos con IA
El navegador comprueba el rechazo de una selección contradictoria, la ausencia del excluido en el catálogo enviado a la IA simulada, la persistencia del ID obligatorio desde otro cliente y la detección de recientes. En Python se prueban referencias desconocidas, repetidas, sin espacio suficiente para el material obligatorio y la omisión de un juego obligatorio en la respuesta.

## Comprobaciones antes de instalar
tests/preflight.sh prepara una carpeta temporal con claves aleatorias. Verifica la conservación de .env, el rechazo de permisos abiertos, activación de GPT, variables externas y un puerto ocupado con un socket local. La existencia de un volumen anterior se simula en la salida de Docker. El resto de las consultas usa Docker local. La comprobación de salud usa el token del contenedor y consulta el estado de consumo en PostgreSQL sin contactar proveedores. Se comprueba también el fallo con un token inválido.

### Fechas externas de MotorLab
tests/migrate.sh importa dos veces una ficha sintética sin fecha interna y comprueba la revisión y el contenido por API. tests/legacy-sync.cjs prueba en Chromium tres clientes con un juego manual, una sesión y una unidad. La segunda sincronización debe conservar la revisión 1 y los datos originales de PostgreSQL. Dos fechas contradictorias deben producir HTTP 400.

### Perfiles antiguos
tests/recovery.cjs comprueba que una clave incorrecta detiene la copia sin alterar el original. Con la clave correcta verifica en otro cliente la igualdad de la ficha recuperada, incluida la fecha, las rutas de imágenes y la consulta del vídeo. Se utilizan enlaces sintéticos. Los archivos físicos se comprueban por separado en la migración.

### Enlaces multimedia relativos
tests/migrate.sh verifica el bloqueo de la escritura con una segunda imagen relativa ausente en destino, incluso si el vídeo y la primera imagen coinciden. Al completar la copia comprueba la importación, la repetición sin duplicados y los enlaces intactos por API. Las pruebas unitarias cubren rutas equivalentes, referencias externas, privacidad y límite de incidencias.

### Copia conjunta
tests/restore.sh guarda PostgreSQL y dos directorios sintéticos, comprueba los inventarios y compara recursivamente la recuperación con el origen. Verifica el rechazo de un destino ocupado, un vídeo alterado, una carpeta ausente y un enlace simbólico. Mantiene los controles de copias anteriores sin medios.

El simulacro de medios fuerza LUDO_MEDIA_ENGINE=docker para comprobar la vía sin Python del anfitrión. Reutiliza la imagen local de app, sin acceso a red, con origen de solo lectura y destino nuevo. La copia local con Python sigue disponible.

### Medios privados
test_private_media.py cubre firma, caducidad, intervalos y lectura restringida. El flujo de navegador monta una carpeta sintética y tests/playback.cjs comprueba en un segundo cliente la imagen, metadatos de WebM, HTTP 206 y 416, cookie inaccesible a JavaScript y HTTP 401 sin sesión.

### Direcciones de instalaciones anteriores
tests/playback.cjs usa bases ficticias distintas para imagen y vídeo, comprueba los enlaces generados para la interfaz y reproduce desde la copia privada. Contrasta los datos exportados con las direcciones originales y excluye coincidencias de puerto, carpeta o tipo incorrectos.

### Combinación de medios
tests/combine-media.sh compara copias sintéticas, detecta una colisión de igual tamaño con bytes diferentes, comprueba los originales y verifica el resultado combinado archivo a archivo. También prueba destinos ocupados o dentro del origen, archivos vacíos y enlaces simbólicos. La ejecución de integración usa Docker sobre el ZIP extraído.

### Relaciones entre registros migrados
tests/migrate.sh ejecuta una transacción con unidad y sesión cuyo juego falta y comprueba que no persiste ninguna de las dos. Después combina una referencia al catálogo y otra al destino, con la unidad delante de la sesión. Al repetir conserva la revisión 1. test_migrate.py comprueba bajas, diagramas, Studio y límites del diagnóstico.

### Recuperación transaccional desde el navegador
tests/recover-api.cjs comprueba autenticación, repetición, intento de reemplazo con la revisión vigente y rechazo de referencias ausentes. Comprueba por API que no persisten inserciones parciales y que se conserva la edición concurrente. tests/recovery.cjs genera una copia cifrada incompleta y consulta el resultado desde un segundo navegador antes de recuperar la copia correcta.

### Revisión durante una sincronización
tests/nas.cjs retiene una respuesta real de sincronización durante la revisión de una propuesta simulada. Comprueba el aviso inmediato de material, el bloqueo temporal del botón y la segunda validación al cambiar el material durante la espera. Verifica que solo se crea una sesión después de corregir la ficha.

### Unidades estructuradas
test_session_constraints.py simula el proveedor para validar disponibilidad, número de sesiones, tiempos, juegos obligatorios y repeticiones. tests/nas.cjs simula una propuesta de dos clases en Chromium, modifica los tiempos de la segunda y comprueba el rechazo, la corrección y la lectura ordenada desde otro cliente con PostgreSQL.

### Sustitución en una unidad
tests/nas.cjs comprueba en la revisión de una unidad el bloqueo obligatorio y manual, las exclusiones, la ausencia de duplicados en la sesión, la recuperación de notas al alternar y la lectura del cambio, fase y duración desde otro cliente.

### Reapertura en otro dispositivo
tests/nas.cjs comprueba en un segundo cliente la protección contra quitar un juego bloqueado, las validaciones de exclusión, duración y participantes y la propagación del desbloqueo al cliente inicial.

### Planificador local y sincronización
La prueba de navegador bloquea un juego, intercambia dos veces las sesiones y comprueba el bloqueo antes de guardar. El segundo cliente verifica las existencias y las restricciones y ensaya la repetición de un calentamiento con la excepción de vuelta a la calma activada.

### Vigencia de tarifas y saldo
tests/budget_pg.py simula una tarifa caducada mientras se obtiene el bloqueo. Comprueba los importes contabilizados, pendientes y disponibles y el bloqueo por saldo insuficiente. test_usage_guard.py cubre caducidad después de reservar y ocultación de credenciales. tests/nas.cjs comprueba la presentación del saldo con el proveedor de pago desactivado.

### Identificación de proveedores
Con respuestas simuladas se comprueban HTTP 429 con y sin cambio automático, límite local con GPT bloqueado y una respuesta que atribuye falsamente su origen a GPT. El servidor sustituye los campos de identificación por los de la llamada que realizó. La prueba de navegador comprueba el mensaje de cambio automático con una respuesta simulada.

### Recuperación de cambios locales
tests/offline-reopen.cjs guarda una sesión sin red y recrea un contexto de Chromium con el almacenamiento persistente del origen, sin cookies ni almacenamiento de sesión. Comprueba el token vacío, el recuento pendiente, la confirmación y la lectura única desde un segundo cliente. No simula la pérdida física del almacenamiento ni el cierre del sistema operativo.

### Papelera del NAS
tests/trash.cjs crea una sesión y una unidad sintéticas, confirma la baja de ambas y comprueba autenticación, tipos admitidos, rechazo de revisiones incorrectas, conservación de identificadores, recuperación sin duplicados y protección de una edición posterior. El navegador comprueba cancelación, confirmación y lectura desde otro cliente.

### Papelera de Studio
tests/migrate.sh recupera dos veces la misma representación y comprueba que una ficha ausente deja la baja sin cambios. tests/studio-trash.cjs elimina una animación de relevo con pase y la recupera en otro cliente. Compara los registros de ambos con el original salvo la fecha de modificación. La prueba de relevo abre y edita el resultado.

### MCP por stdio
tests/mcp_stdio.py abre un proceso del servidor mediante el SDK MCP y verifica descubrimiento, búsqueda por términos y material, consulta por ID, omisión de campos no admitidos y validación sin escritura. Comprueba el rechazo de identificadores ausentes o duplicados. Usa un archivo temporal sintético y no requiere credenciales. GitHub Actions ejecuta la prueba desde el ZIP extraído en un entorno Python separado.

## Revisión de diciembre de 2026

- tests/chatgpt-text.cjs ejercita un navegador a 390 px con datos ficticios. Rechaza un campo de identificador añadido y un código desconocido, comprueba los datos omitidos en la petición, guarda una ficha revisada y una unidad de dos sesiones, y comprueba que no hay solicitudes a /api/ai/chat. Se usa texto de prueba y no una cuenta ChatGPT.
- tests/card-animation.cjs parte del identificador generado al guardar la ficha. Rechaza un dibujo estático cuando se pide movimiento, aplica un recorrido de dos puntos, añade un tercero y comprueba reproducción, pausa y reinicio. El proveedor es simulado.
- [Chromium y WebKit](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49226008985/job/151438480793) superaron ambos casos. [Instalación aislada](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49226008985/job/151438480710) superada con fuentes sintéticas.
- Las pruebas locales del servidor cubren respuestas incompletas, rechazos, formato no válido y contadores de uso incorrectos. Se comprueba que una respuesta vacía de Gemini no se reenvía a GPT.
- [Integración con PostgreSQL 16](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49226008985/job/151438480431) superada. El segundo cliente recibió la misma ficha y los mismos objetos y trayectorias, abrió la animación desde la ficha y comprobó el desplazamiento. El transporte MCP local de solo lectura y las pruebas de copia, rechazo de alteraciones y restauración se ejecutaron en un servidor aislado.

## Auditoría de cierre · 14/12/2026
El commit 7635edb9 pasó los tres flujos: [checks](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986617), [path](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986645) y [browser/instalación/NAS](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986620). Los registros muestran 111 pruebas Python y 7 Node. Chromium y WebKit completaron el intercambio manual con Plus, la aprobación de fichas y la animación. El escenario estricto de 12 sesiones con ambos materiales obligatorios y sin repetición se detuvo en sesión 3, sin guardar una unidad parcial. La prueba de instalación verificó tres altas históricas y una baja pendiente sintética. Consulta ACEPTACION.md para el alcance de los 18 puntos. La nueva entrega tendrá un artefacto ZIP y suma solo tras pruebas verdes de su commit.
