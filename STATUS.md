# Estado de integración pendiente
main 1f9cd3b es ancestro de ludo-ia-v1 9518fee. Studio d813ff4 aporta 48 commits exclusivos frente a 53 de IA. Fusión local 3059f53. Conflictos en index.html y ludo-ai.js resueltos con la interfaz Studio. La rama de IA acredita materiales y rutas RC40 en 82d7b6c. Sin evidencia identificada de RC41 a RC45. Recuperar archivo fuente RC45, backend/server.py y requirements.txt del servidor original, esquema y migraciones anonimizadas y manifiesto de medios antes de certificar paridad. El server.py histórico de mcp-server es un adaptador distinto.
El guardado general estaba desactivado en Alpha. API nueva en backend/server.py para base aislada. El esquema nuevo no se debe apuntar a producción. Pruebas de integración en tests/nas.cjs con registros sintéticos y tres contextos Chromium. La copia de referencia local por registro ocupa espacio adicional. La resolución de conflictos se añadió posteriormente.

## Comprobaciones iniciales
19 pruebas Python correctas, proveedores simulados. PostgreSQL 16 en Docker y Chromium reales con datos sintéticos, incluyendo respuestas 401/400/409, reintento, escrituras concurrentes, atomicidad, baja lógica, intercambio entre contextos y anchos 390/820/1440. Construcción local con ruedas descargadas por el host por el certificado del proxy. Restauración en base nueva, cinco filas con igual huella antes y después. Los scripts solo cubren el esquema nuevo, sin vídeos externos.
Chromium y WebKit generaron 45 minutos con cuatro juegos y 12 sesiones con 36 juegos activos diferentes cuando se permitió repetir la calma y se retiró la obligatoriedad de aros y pelotas. El caso estricto sin repeticiones queda sin candidatos en la segunda calma. Studio probado con duplicado, deshacer, rehacer y recarga local. Actions de 0d0f22a superó 48947566945 y 48947566934. El trabajo 48947566958 falló al instalar dependencias (403). Se cambia a imagen oficial.

## Integración IA, catálogo y PWA
Actions de 7b1a6e1 superó 48947840604, 48947840605 y 48947840620 (incluye construcción Docker, NAS y navegadores). 24 pruebas Python pasan localmente tras integrar proveedores. tests/budget_pg.py verificó sobre PostgreSQL real el cambio mensual UTC, una sola reserva en ocho intentos simultáneos, el bloqueo y la liquidación con GPT simulado. No se usaron claves reales. No activar GPT sin verificar cotas y autorización. Gemini requiere proyecto sin facturación.
Chromium abrió el catálogo sin red y conservó un favorito. El contenedor local se actualizó copiando los archivos tras agotarse el espacio del motor Docker VFS. Validar de nuevo la construcción limpia en Actions. Se retiró la dirección del NAS del código activo. Definir la carpeta de medios en la configuración local. No hay migración automática desde producción.

## Pruebas posteriores
Actions de f28df49 superó 48948462080, 48948462089 y 48948462103. Total local actualizado a 27 pruebas Python. Migración sintética desde items aplicada y repetida sin duplicados. Se rechazó el mismo ID con datos distintos y se confirmó intacto el original. Chromium con PostgreSQL superó el alta desde formulario, búsqueda sin tilde, recuperación del campo de seguridad y de una escena Studio, resolución de conflicto aceptando el NAS, bloqueo y sustitución, rechazo de tiempos erróneos y guardado de tres sesiones con una unidad recuperada en un segundo cliente. Chromium y WebKit superaron giro, escala, trayectoria, animación, reinicio y descarga SVG. La comprobación de descarga verifica el nombre del archivo.

## Comprobaciones de planificación e IA
Actions de 9794430 superó 48948990821, 48948990822 y 48948990823. En la prueba local adicional de chat se simuló la respuesta en navegador y se guardó una ficha revisada mediante la API y PostgreSQL reales. En una segunda ejecución con datos previos se agotaron los candidatos de calma por el filtro de recientes. El escenario repetible de tres sesiones desmarca explícitamente ese filtro. El caso estricto sigue separado en studio-smoke.cjs.

## Paquete de integración
scripts/package.sh empaqueta solo los archivos versionados necesarios. El ZIP de 888b501 pasó unzip -t, extracción, comprobación de JSON referenciados, scripts/prepare.sh y docker compose config en directorio limpio. La CI pasa a construir desde el ZIP. No distribuir como versión final hasta las verificaciones pendientes.

## Comprobación de empaquetado y diseño
En 840a4d2 pasaron 48949456660, 48949456711 y 48949456626. El último ejecutó la API y PostgreSQL desde el ZIP recién descomprimido en Actions. Tras corregir el desbordamiento de Biblioteca y Studio, Chromium midió Inicio, Biblioteca, Studio, IA, Constructor y Unidades a 390, 820 y 1440 píxeles en tests/nas.cjs. Se añadió cuota diaria de Gemini con reserva previa. PostgreSQL admitió dos de cinco solicitudes concurrentes con límite sintético de dos y contabilizó los tokens simulados.

## Punto de reanudación
La rama ludomundo-2-final está publicada en el PR 16, en borrador. Consultar docs/PRUEBAS.md y los registros de Actions del último commit antes de promover. El último artefacto Alpha encontrado (16436160675) procede de 9bef019, ancestro ya incluido. Sin releases o PR identificados como RC45. La prueba local de apertura desde la ficha y prevención de sobrescritura de sesión abierta pasó contra la base aislada.

El siguiente control de paridad necesita las fuentes de RC45 o la última Alpha y Beta, el servidor original, dependencias, esquema o migraciones sin datos, y el inventario de medios sin credenciales. Comparar tipos, rutas, campos y bajas. No conectar el nuevo Compose al volumen antiguo. Inventariar por separado los cambios que solo existan en cada navegador. Comprobar la migración en una copia autorizada y evaluar almacenamiento con la carga real. El cliente conserva una copia de referencia en localStorage y puede alcanzar el límite en catálogos personalizados grandes.

Pendiente de validación pedagógica del reparto de alumnado, materiales y trayectorias generadas. No se garantiza viabilidad automática para reglas ambiguas. La búsqueda externa de vídeos abre YouTube y requiere selección humana. Sin referencias normativas no verificadas ni conexión remota ficticia a Plus. No se habilitan proveedores con facturación. No hay copia de producción ni autorización de despliegue. El ZIP de integración es para pruebas.

## Búsqueda integrada y material
La comparación en Chromium de main 1f9cd3b y edbf5e2 confirmó las mismas 2724 filas e ID únicos, incluidos registros de revisión. Pasaron los flujos 48950154119, 48950153915 y 48950153958. La ficha ahora incluye búsqueda voluntaria en Commons, selección, vista previa y enlace a la fuente. Las pruebas del proveedor se simulan. Se mantienen los vídeos locales y la búsqueda externa en YouTube. Se añadieron cinco pruebas de reparto, con cantidades por participante, pareja y equipo. El motor local interpreta proporciones explícitas de balones y aros. La semántica libre sigue requiriendo comprobación.

## Recuperación en navegador
En ced8a0b pasaron 48950656390, 48950656440 y 48950656378. En el entorno local, 30 pruebas Python y cinco de reparto siguen pasando. Chromium y PostgreSQL probaron la recuperación cifrada con datos sintéticos, la exclusión de ajustes, el rechazo de contraseña errónea y archivo alterado, la cancelación, la idempotencia y el conflicto. Un diagrama Beta de dos puntos se recuperó y editó hasta tres en Studio, manteniendo dos en el original. La lectura de datos antiguos requiere el mismo origen y navegador. Siguen pendientes las fuentes reales y las pruebas con una copia autorizada del NAS. No se ha desplegado.

## Planificación y restricciones
Se conserva el orden de sesiones y los datos pedagógicos de la unidad. Chromium con PostgreSQL aislado verificó el orden entre clientes, el filtrado y el rechazo de una edición desactualizada. La prueba web de IA inspeccionó la petición y el bloqueo previo con proveedor simulado. El servidor comprueba cantidades declaradas, materiales obligatorios y orden de fases. Pasaron 35 pruebas Python, cinco de reparto y la comprobación de sintaxis JS. La interpretación de reglas ambiguas sigue pendiente de revisión docente. Faltan el servidor original, su esquema y las fuentes de RC45 para contrastar la migración. Sin acceso a producción ni consumo de API.

## Comprobación de copias
Se verificaron los tres flujos de GitHub de 83b3d66. El importador de instantáneas rechaza claves JSON repetidas incluso en objetos anidados y distingue booleanos de números durante la comparación. El orden de campos no causa duplicados. Pasaron 38 pruebas Python con datos de prueba. Sigue pendiente contrastar el formato original con las fuentes del proyecto LUDOMUNDO.

## Migración con medios
En la rama de integración se añadió --media para comparar por SHA-256 las referencias locales de imágenes y vídeos de fichas activas. La migración vuelve a comparar todos los registros bajo bloqueo y comprueba el resultado tras confirmar la transacción. Pasaron 41 pruebas Python y tests/migrate.sh en PostgreSQL aislado. Se bloqueó una copia alterada, se recuperaron los enlaces por API, se repitió la importación sin duplicar y un conflicto revirtió una inserción anterior del lote. Se usaron bytes sintéticos sin reproducción. Falta validar las copias originales y la disponibilidad real de los medios desde los dispositivos.

## Reproducción en otro cliente y PWA
En bb678c8 pasaron los tres flujos de GitHub. Corregida la reescritura de direcciones que compartían nombre de servidor. Chromium con dos clientes y PostgreSQL aislado reprodujo WebM y mostró JPEG desde otro puerto sin enviar el token de sincronización al servicio de medios. Se verificaron los tres iconos sin red con sus tamaños declarados y pasaron las 41 pruebas Python. Pendientes MP4 real del NAS, Safari físico y validación con datos originales. La API de integración aún no genera miniaturas en el servidor.

## Miniaturas y MP4 automatizado
Los tres flujos de b0eedb1 pasaron. En Chromium aislado con PostgreSQL pasaron los dos formatos de vídeo en tests/playback.cjs y la carga del vídeo de previsualización sin póster disponible. Se eliminó la petición automática a la ruta de miniaturas ausente. El navegador utiliza el póster de la carpeta de imágenes o carga un fotograma cerca de la pantalla. No escribe miniaturas en el NAS. Se mantienen pendientes los dispositivos físicos y la comprobación con el contenido original.

## Integridad de restauración
Los tres flujos de a239eec pasaron. En PostgreSQL 16 aislado se restauraron 174 registros, 64 revisiones históricas y dos tablas de IA vacías. El inventario y pg_dump comparten instantánea. tests/restore.sh comprobó traslado, falta de inventario, cambio de huella histórica con recuento intacto, corrupción del archivo y lectura de la copia anterior con aviso. El simulacro no incluyó datos de producción, medios ni configuración.

## Sincronización después de un corte
Los tres flujos de 92ba16a pasaron. También se recuperaron en local ambas tablas de IA con un asiento sintético cada una. En Chromium y PostgreSQL aislados se probó la pérdida de respuesta posterior al guardado, el reintento sin incremento de versión y el rechazo de respuestas de lectura incompletas, duplicadas o contradictorias. Pasaron 41 pruebas Python y la regresión de navegador. El control previo de escritura compara las revisiones conocidas que envía el cliente actualizado. No identifica una restauración en un dispositivo nuevo sin referencias locales ni comprueba el contenido de cada fila en el servidor antes de escribir.

## Revisión de sesiones y unidades de IA
Los tres flujos de af51212 pasaron. La revisión de planes de IA permite guardar sin copiar JSON. Se conserva el importador manual. Pasaron 43 pruebas Python y la regresión local de Chromium con PostgreSQL. Se corrigió una colisión de nombres entre dos casos de prueba. Se verificaron los minutos, notas, orden y referencias desde otro cliente. No se validó la calidad pedagógica con un proveedor externo.

## Revisión de restricciones en el navegador
Los tres flujos de ff1d0f3 pasaron. Chromium y PostgreSQL aislados verificaron la revisión de la sesión estructurada tras cambiar minutos y material. El control usa la configuración inicial de la petición, independiente de la respuesta simulada. Pasaron 43 pruebas Python. Este control de disponibilidad se limita a los materiales y cantidades reconocidos en el catálogo local al guardar.

## Relevos y pases editables
Los tres flujos de ae6d3b3 pasaron. Studio reparte turnos entre los participantes seleccionados y crea un balón entre las posiciones previstas de dos participantes. Se guardan con los campos existentes. Chromium verificó la animación en dos clientes con PostgreSQL, incluidos deshacer y rehacer. Pasaron 43 pruebas Python. Los puntos del pase no se recalculan si se modifican posteriormente los participantes.

## Pases vinculados
Pasaron los tres flujos de bba3c9e. Los nuevos pases guardan referencias a participantes de la escena para recalcular los extremos al editar. Se conserva el formato de los pases anteriores sin vínculo. Chromium con dos clientes y PostgreSQL aislado verificó el cambio del destino y la desvinculación. Se rechazaron tres destinos inválidos con HTTP 400. Pasaron 43 pruebas Python. La aplicación no reconoce automáticamente qué participantes corresponden a pases anteriores.

## Cantidades de Studio y revisión de pendientes
Los tres flujos de bee00b9 pasaron. El generador de Studio admite equipos azul y rojo, número de participantes con desplazamiento y cantidades por material, incluidas porterías. El servidor y el navegador validan las restricciones explícitas. Pasaron 48 pruebas Python y la regresión local con Chromium y PostgreSQL. Queda la revisión humana de coherencia de las trayectorias y reglas.

### Alcance pendiente por apartado de SPEC.md
- 1–3 y 13. Contrastar Alpha, Beta y RC45 con los archivos originales, comparar esquema, copias, personalizaciones, medios y restauración en un destino privado independiente. Los datos sintéticos no prueban paridad.
- 4–5 y 12. Probar Safari físico, instalación PWA, acceso por Tailscale, catálogo privado, enlaces multimedia y fuentes externas autorizadas. Sólo se ha verificado reproducción con archivos de prueba.
- 6–8 y 14. Configuración de cuentas y disponibilidad de modelos no verificadas. No se ha habilitado gasto ni escritura remota desde ChatGPT Plus. El asistente integrado y MCP de lectura tienen alcances distintos.
- 9–11. Revisar viabilidad pedagógica y seguridad en reglas libres, equivalencia entre parámetros del generador local y el de IA, y referencias curriculares oficiales antes de incorporarlas.
- 15–18. Medir carga sostenida en hardware comparable al NAS, revisar el despliegue privado y ensayar la vuelta atrás con las copias autorizadas. La entrega final requiere resolver las discrepancias y autorización para producción.

## Carga de sincronización
Pasaron los tres flujos de 001bcb5. La API ofrece gzip para respuestas correctas de sincronización desde 4096 bytes cuando el cliente lo admite y hay ahorro. La comparación local de tests/sync_load.py validó el contenido completo en 32 lecturas concurrentes con cuatro clientes. La mediana local aumentó de 158,5 a 195 ms y los bytes por respuesta bajaron de 1979204 a 318247. Pasaron 48 pruebas Python y la regresión local de Chromium. Queda medir el tráfico remoto y la carga sostenida en hardware comparable.

## Reimportación de fichas
Pasaron los tres flujos de fbec423. La comprobación de duplicados prioriza el ID y revisa cambios en favoritos, atributos de la ficha y referencias multimedia. Chromium descargó y revalidó 2724 filas sin altas, preservó dos ID con el mismo texto y detectó seis variantes en conflicto. Una ficha sintética importada con nombres de campo alternativos se recuperó desde otro cliente a través de PostgreSQL. Pasaron 48 pruebas Python. Continúa pendiente el contraste con las copias privadas originales.

## Cierre mensual de GPT
Los tres flujos de fd95f11 pasaron. Se añadió la fecha de cierre de reserva y se exige correspondencia entre modelo, límites y total de tokens. Pasaron 49 pruebas Python, tests/budget_pg.py con esquema previo simulado y tests/restore.sh en PostgreSQL aislado. Las fechas y las API se simularon. No hubo consumo de pago. La configuración de un límite externo verificable permanece pendiente y GPT continúa desactivado por defecto.

## Juegos obligatorios y excluidos
Pasaron los tres flujos de 51e5d0e. El generador de sesiones con IA admite nombres exactos o ID y exclusión de recientes según las tres últimas sesiones modificadas. El catálogo enviado excluye los juegos descartados. Se validan los obligatorios antes y después de generar y al guardar. Pasaron 52 pruebas Python y la regresión local con Chromium, PostgreSQL y respuestas simuladas.

## Preparación y disponibilidad
Los tres flujos de f10d7d2 pasaron. Se incorpora scripts/preflight.sh al paquete para detectar colisiones antes de la primera instalación en Linux. Docker Compose comprueba la API autenticada después del arranque. En el entorno aislado pasaron el diagnóstico, la comprobación de salud positiva y negativa y 52 pruebas Python. El volumen anterior fue simulado. Falta validar en el entorno UGREEN autorizado.

## Fechas de MotorLab
Los tres flujos de b050c87 pasaron. El cliente recupera la fecha externa si falta en los datos internos. Pasaron 52 pruebas Python, sintaxis JS, Chromium con tres clientes y tests/migrate.sh en Docker con PostgreSQL aislado. Los registros sintéticos conservaron su contenido y revisión tras sincronizar de nuevo. Sigue pendiente contrastar las copias reales de Alpha y Beta.

## Integridad de los perfiles antiguos
Los tres flujos de 7dbc5a0 pasaron. La copia cifrada comprueba la correspondencia de claves de fichas, bajas de sesiones y unidades y diagramas Beta. Pruebas locales superadas con 52 casos Python, sintaxis JS y Chromium en Docker con PostgreSQL. Otro cliente recuperó exactamente la ficha sintética, su fecha y los enlaces a dos imágenes y un vídeo. Falta contrastar los perfiles reales.

## Auditoría de enlaces relativos
Los tres flujos de c01a610 pasaron. El control --media incluye rutas relativas de imágenes y vídeos y muestra posiciones sin imprimir rutas. Pasaron 54 pruebas Python y la migración en Docker aislado. Una segunda imagen ausente bloqueó el lote sintético. Tras completar la copia se importó una sola vez. Quedan por revisar los archivos reales y las referencias externas.

## Copia conjunta de base y medios
Los tres flujos de 8522cd3 pasaron. Se incorpora la opción de copia de images y videos con inventario SHA-256 y recuperación en destino nuevo. Pasaron 54 pruebas Python y el simulacro local tests/restore.sh con Docker aislado y medios sintéticos. Se requiere Python 3.8 o posterior en el anfitrión para esta opción y evitar ediciones durante la copia. Falta validar en UGREEN y hacer la copia real autorizada.

## Copia multimedia sin Python en el NAS
Los tres flujos de 326a87f pasaron. El paquete elige Python local compatible o la imagen Docker de app. La comparación local de archivos con Python, 54 casos Python y la sintaxis JS pasaron. El segundo contenedor Docker local no llegó a arrancar por falta de espacio en el almacenamiento VFS. Se fuerza esa variante en tests/restore.sh para ejecutarla desde el paquete en GitHub Actions. No se han tocado los volúmenes del NAS.

## Lectura privada de archivos restaurados
Los tres flujos de 5b237bd pasaron, incluido el simulacro Docker sin Python del anfitrión. Nuevo montaje opcional de solo lectura y acceso mediante cookie segura tras sincronizar. Pasaron 57 pruebas Python y la sintaxis JS. La comprobación de navegador con montaje se ejecuta en GitHub Actions. Faltan el entorno UGREEN, la ruta real de los medios y las pruebas con los dispositivos físicos.

## Direcciones antiguas y copia local
Pasaron los tres flujos de 26031fa. Se añade LUDO_LEGACY_MEDIA al montaje opcional para resolver direcciones de Alpha y Beta en la presentación después de sincronizar. Se mantienen los enlaces originales en las fichas. Pasaron 58 casos Python y la sintaxis JS. Las rutas que coincidan entre ambos orígenes deben contener archivos iguales. No se han comparado las copias privadas reales.

## Combinación de archivos de Alpha y Beta
Pasaron los tres flujos de 3d25dca. Se incluye scripts/combine-media.sh para diagnosticar conflictos y generar una copia conjunta en un destino nuevo, con verificación de ambos orígenes. Pasaron localmente tests/combine-media.sh con Python, 58 pruebas Python y la sintaxis JS. Los datos son sintéticos. Falta comparar las carpetas reales.

## Integridad de relaciones al migrar
Los tres flujos de c75295d pasaron. El importador comprueba las referencias del lote antes de escribir y dentro de la transacción, con 2724 identificadores del catálogo y los registros activos de destino. Pasaron 60 pruebas Python, sintaxis JS y tests/migrate.sh en PostgreSQL aislado. Se confirmó la reversión de un lote incompleto y la repetición sin duplicar registros. El control se aplica a migrate.py y no modifica las reglas de sincronización ordinaria.

## Recuperación de copias cifradas sin sobrescrituras
Pasaron los tres flujos de fd5d414. La ruta autenticada /api/recover comprueba registros nuevos y coincidentes dentro de una transacción de inserción exclusiva. Se bloquearon localmente un reemplazo concurrente y un lote con un juego ausente, sin inserciones parciales, en PostgreSQL aislado. Pasaron 60 pruebas Python y sintaxis JS. La prueba cifrada en navegador se ejecuta en GitHub Actions. Faltan copias reales.

## Coincidencia de sincronización y revisión
En 9041fa4 la recuperación pasó y la espera del aviso de material agotó su plazo. El flujo pasó al repetirlo sin cambios. No quedó registrado el mensaje visible. Se identificó que una sincronización activa ocultaba la validación del formulario. Ahora se valida antes de esperar y después de confirmar, con protección frente a doble envío y cierre del diálogo. Se incorpora una prueba con respuesta retenida. Pasaron 60 pruebas Python y la sintaxis JS.

## Generación estructurada de unidades
Pasaron los tres flujos de 8ea4c0f. Se amplía la solicitud estructurada de LUDO IA a unidades de 2 a 8 sesiones y hasta 48 juegos en total. Los juegos obligatorios se aplican a la primera sesión y los tiempos, existencias y exclusiones a todas. Pasaron 62 pruebas Python con proveedores simulados y la sintaxis JS. Falta validar la calidad pedagógica con proveedores reales autorizados.

## Sustituciones en propuestas estructuradas
Los tres flujos de e220b11 pasaron. La revisión de sesiones y unidades permite cambiar juegos entre los candidatos compatibles de la petición, bloquear elecciones temporalmente y mantener notas separadas. Pasaron 62 pruebas Python y la sintaxis JS. La comprobación de interfaz y persistencia se ejecuta en GitHub Actions con propuestas simuladas.

## Restricciones después de reabrir
Los tres flujos de 194ca25 pasaron. Las nuevas planificaciones estructuradas guardan exclusiones y bloqueos y vuelven a validar las restricciones al editar. Se conserva la edición libre de sesiones antiguas. Pasaron 62 pruebas Python y la sintaxis JS. La prueba de dos clientes se ejecuta en GitHub Actions.

## Restricciones del generador local
Los tres flujos de 788fd00 pasaron. Las nuevas planificaciones locales conservan sus restricciones y bloqueos al cambiar el orden y al reabrir la sesión. La excepción de repetición se comprueba en ambas fases. Pasaron 62 pruebas Python y la sintaxis JS. La prueba de navegador usa una unidad sintética de tres sesiones.

En d4aca3f falló la sustitución del calentamiento porque se excluía también una vuelta a la calma fija compartida. Se separan las exclusiones absolutas de las repeticiones válidas por fase y se comprueba que las otras actividades permanezcan intactas.

## Comprobación de tarifas durante la reserva
Los tres flujos de b2b316c pasaron. Ahora se comprueba la tarifa tras obtener el bloqueo y después de confirmar la reserva. Se separan coste estimado, importe retenido y saldo en la interfaz. Pasaron 64 pruebas Python, sintaxis JS y tests/budget_pg.py con PostgreSQL aislado y proveedor simulado. No se verificaron precios ni límites externos reales. GPT sigue desactivado por defecto.

## Información de proveedores
Pasaron los tres flujos de 8d7b19d. Los errores previstos de proveedores tienen mensajes específicos y el servidor identifica qué proveedor respondió y el motivo de un cambio automático. Se ajustó la prueba de HTTP 429 para distinguir el límite de solicitudes de una cuota diaria agotada. Pasaron 66 pruebas Python y la sintaxis JS. No hubo llamadas a proveedores reales.

## Estado de cambios sin conexión
Pasaron los tres flujos de 9d40a4b. El diálogo de sincronización muestra altas y cambios agrupados por tipo, bajas y hora de la última confirmación completa, sin exponer nombres ni identificadores. Pasaron 66 casos Python y la sintaxis JS. La recuperación de una sesión sin red se comprueba en Chromium mediante almacenamiento persistente recreado.

## Papelera de sesiones y unidades
Pasaron los tres flujos de 9d40a4b. Se usa el historial PostgreSQL para recuperar la última versión anterior a una baja sincronizada, con el identificador original y una revisión nueva. No se reasignan sesiones al recuperar una unidad. Pasaron 66 casos Python, sintaxis JS y la prueba local de la API con datos sintéticos, incluido el rechazo de una recuperación obsoleta. La interfaz se comprueba en GitHub Actions.

## Recuperación de Studio
Pasaron los tres flujos de a1e0304. La papelera admite representaciones y animaciones sincronizadas con referencias válidas. Pasaron localmente 66 pruebas Python, sintaxis JS y tests/migrate.sh con PostgreSQL aislado. Se confirmó la repetición sin duplicar y el rechazo de la recuperación sin ficha. El navegador usa una animación sintética.

## Comprobación del paquete MCP
Los tres flujos de 076f4c7 pasaron. El paquete omitía el servidor MCP y sus requisitos. Se incorporan como módulo local opcional y se limita la respuesta a campos de ficha. La prueba local con SDK MCP 1.29.0 pasó tras adaptar la lectura del JSON devuelto por stdio. El primer intento aislado agotó el tiempo de espera. No se ha conectado ChatGPT Plus ni habilitado escritura remota. Pendientes las fuentes de RC45 y la validación privada de Alpha, Beta y el NAS.

## Lectura del catálogo sincronizado

Integración MCP opcional con credencial independiente y transacción PostgreSQL de solo lectura. 67 pruebas Python superadas en local, incluido el orden de correcciones y 2724 identificadores. Prueba de extremo a extremo en el flujo de navegador. Sin conexión a ChatGPT Plus ni al NAS personal.

## Formato de medios durante la migración

El control --media mantiene el cotejo de bytes y bloquea extensiones no admitidas por el servidor o incompatibles con el campo, incluso con SHA-256 idéntico. 69 pruebas Python locales superadas y sintaxis JS comprobada. Caso de integración con ficheros sintéticos para verificar que un rechazo deja el registro sin insertar. No se ha comprobado la decodificación de vídeos del NAS.

## Reproducción privada entre dispositivos

Se añade al flujo de navegador un MP4 H.264 sintético de cinco segundos, generado por FFmpeg en el directorio aislado de pruebas. Cubre rechazo sin sesión, sincronización entre dos clientes, apertura de ficha, avance, retroceso, reanudación y conservación de la URL Alpha. 69 pruebas Python locales superadas. La ejecución en Chromium se registra en GitHub Actions. No sustituye una prueba en iOS ni con vídeos privados.

## Registros locales antiguos sin fecha

Se estabiliza la comparación de juegos, sesiones y unidades locales sin updatedAt. Antes se les asignaba la hora en cada lectura y podían quedar pendientes tras confirmarse la escritura. La marca técnica 1970-01-01 UTC indica fecha desconocida. Las fechas presentes se conservan. Se renueva la caché PWA. 69 pruebas Python y sintaxis JS correctas en local. El flujo de navegador comprueba dos sincronizaciones y la recepción del favorito en otro cliente con revisión 1.

## Recuperación de fechas ausentes en Alpha y Beta

El lector de perfiles antiguos y el migrador de instantáneas usan la misma marca de fecha desconocida que la sincronización para juegos, sesiones y unidades activos. Se prioriza la fecha interna cuando falta la externa. Sin cambios en los identificadores, las bajas ni los originales. 70 pruebas Python locales superadas. Se amplían las pruebas de copia cifrada, revisión única en otro cliente y reimportación en Compose.

## Migración conjunta Alpha y Beta

Se añade --pair para comparar dos instantáneas antes de insertar, bloquear variantes, detectar coincidencias y validar referencias sobre la unión. 72 pruebas Python locales superadas. Se incorpora al flujo de Docker una prueba de rechazo sin inserción parcial, importación de dos registros únicos y repetición. No se han leído originales privados.

## Lectura tras restauración

Nuevo scripts/check-restored.sh para validar en solo lectura el contrato de sincronización y las referencias sobre la base independiente. El ensayo de CI incluye una alteración intencionada de un identificador en la base desechable sin cambiar el recuento. No se modifica la base de origen.

## Recuperación de originales RC45 y MotorLab

Recibidos el código RC45 sin site/data, el servidor original, su esquema items y el parche multimedia. Queda sustituido el diagnóstico inicial de archivos ausentes. Se ejecutaron 19 pruebas del puente original sobre games.json de GitHub. Pasaron 18 y falló el recuento esperado de 2876 frente a 2477. El catálogo parcheado contiene 2724 identificadores. No se infiere qué fichas difieren. Pasaron las tres pruebas originales del parche. Se mantiene psycopg 3.2.13 frente al 3.2.10 original. Se añaden alias multimedia autenticados, miniaturas sin escritura, health, lectura /sync y migración explícita de las dos fechas. 73 pruebas Python locales correctas. Los clientes sin revisión no pueden sobrescribir registros mediante POST /sync.

## Integración Studio de RC45

Los tres flujos de bcc3aaf pasaron con lectura de /sync, copia del esquema original en una base sintética, MP4, miniaturas y consultas parciales. Se recuperan del fuente RC45 la distribución con material y grupos desde el planificador, las pistas de reglas, plantillas colectivas, pases, relevos, aproximación por parejas y retorno. Se adapta la recuperación de animaciones de Alpha y la persistencia de velocidad y bucle. Las pruebas nuevas de navegador cubren escenas sintéticas.

## Instantánea RC45 y controles locales

Los tres flujos de 922662d pasaron, incluidos Chromium, WebKit y recuperación de escena Alpha en PostgreSQL. El archivo consumido por RC45 es site/data/migration-snapshot.json. Se añade --rc45 para comparar sus tres colecciones sin sobrescribir variantes y --motorlab para el servidor con items. Se añaden herramientas de extracción e inventario de solo lectura y docs/ORIGINALES.md. Se refuerza el validador de planes MCP estructurados y la búsqueda por ID, objetivo y agrupación. 75 pruebas Python locales correctas. Pendientes los recuentos y ensayos privados sobre los orígenes reales.

## Compatibilidad con bibliotecas JSON y MCP de RC45

Los tres flujos de b5873cb pasaron, incluida la extracción de items y el inventario de medios con datos sintéticos. Se añade lectura de ludomundo-studio-backup-v1 con conversión de tiempos y exclusión de escenas eliminadas, selección de alumnado y edición numérica de giro y escala. Transporte opcional MCP HTTP limitado a 127.0.0.1 con la guarda original. Prueba local con cliente real y catálogo sintético satisfactoria, sin conectar con ChatGPT Plus. 77 pruebas Python superadas.

## Comparación privada de catálogos

Los tres flujos de cb70677 superados, incluido MCP HTTP en interfaz local y recuperación de biblioteca RC45. El empaquetado incorpora Comparar-RC45.html para comparar games.json y migration-snapshot.json en el navegador, antes de instalar. No se incluyen los archivos privados en el paquete. El ensayo automatizado usa el catálogo empaquetado y variantes sintéticas. La comparación de los dos originales reales sigue pendiente.

## Ensayo de restauración del servidor MotorLab

Los tres flujos de ba42be9 pasaron. Se añade scripts/verify-original.sh para probar el volcado MotorLab fuera de los contenedores originales y comparar la tabla items restaurada con la exportación privada. La prueba de integración verifica también la detección de una ficha modificada con igual recuento y manifiesto recalculado. Sin acceso a bases reales.

## Espacio de las revisiones en el dispositivo
En HTTPS y localhost, el índice de sincronización persiste versión y SHA-256 en vez de duplicar fichas. Se siguen leyendo índices anteriores y se conserva la comparación completa en memoria. En HTTP sin Web Crypto se mantiene el formato anterior. La cuota del navegador sigue limitando los datos locales. Ejecutadas 77 pruebas Python y comprobación sintáctica JS. El caso tests/sync-catalog.cjs comprueba en CI 2876 altas sintéticas, recarga, edición sin conexión y cambio sin revisión con API simulada. No acredita el tamaño del catálogo privado.

## Conteo histórico del puente RC45
El test_count original abre games.json directamente, sin parches. En el historial Git revisado se encontraron cinco contenidos distintos de games.json, ninguno de 2876 entradas. Todos los ID de la base vigente (2477) están entre los 2724 integrados. De la revisión 14e6168 (2517), 40 ID no figuran en la integración. Los 40 tenían needsReview, comparten fuente y página con fichas actuales y no coinciden en título exacto. No se presupone que sean duplicados ni se reinsertan automáticamente. El comparador privado ahora señala estas coincidencias por posición. Ejecutadas 77 pruebas Python. Chromium del sistema bloqueó abrir file:// en local. Ver la ejecución CI del comparador.

## Inventario multimedia completo
scripts/original-media.py --verify coteja la copia con medios.json antes de combinar instalaciones. Incluye medios sin asociación, rechaza inventarios duplicados y devuelve solo recuentos. Se ejecutaron 80 pruebas Python, incluidas alteración del mismo tamaño, archivos movidos, vacíos, enlaces y manifiestos inválidos. tests/migrate.sh ejercita el comando en Compose. Pendiente el cotejo privado.

## Comprobación de independencia
El ensayo previo de inventario Docker leía dos veces el mismo montaje. tests/migrate.sh ahora copia los medios sintéticos en un directorio temporal independiente, verifica la identidad distinta de los archivos, altera solo la copia y vuelve a comprobar el montaje de origen. --media bloquea archivos enlazados al original y sustituciones durante la lectura. Ejecutadas 82 pruebas Python. No se ha accedido al NAS real.

## Importación privada del catálogo del puente
--games compara la lista con el catálogo completo, conserva los metadatos de la integración y evita crear revisiones por valores vacíos o por la limpieza de las transcripciones j6a12. Los cambios reales y listas incompletas bloquean la aplicación. --rc45 reconoce también la equivalencia de presentación. Ejecutadas 83 pruebas Python. tests/migrate.sh comprueba alta, repetición y rechazo de lista incompleta con datos de prueba. Los originales personales permanecen fuera del repositorio.
El primer ensayo --games en CI se detuvo por crear tarde el directorio temporal de prueba. Corregido el orden y ampliado el caso a 152 altas sintéticas.

## Cotejo de medios de varias bases
--media admite varias bases explícitas, dando prioridad al prefijo más específico. Revisar-medios.html permite revisar las rutas en el Mac sin terminal, con informe agregado. No comprueba contenido ni reproducción. 84 pruebas Python superadas en local. tests/media-review.cjs comprueba en CI carpetas sintéticas, privacidad del informe y ausencia de HTTP.

## Nombres Unicode en medios privados
Servidor y auditoría de migración admiten equivalencia canónica única si no existe el nombre exacto. Sin corrección automática por similitud ni sustitución de ficheros vacíos. 87 pruebas Python superadas en local. tests/playback.cjs ensaya con un vídeo sintético nombre descompuesto, URL compuesta, acceso autenticado y lectura parcial. Sigue pendiente comprobar los archivos reales.

## Migración conjunta de planificación
Ampliado tests/migrate.sh para comprobar la planificación de Alpha con referencias de texto y objeto, rechazo de lote incompleto, incorporación de sesiones tras --games y repetición sin duplicados. Datos sintéticos. Ninguna escritura en los originales.

## Importación de planificación en el navegador
Para registros con identificador estable se omiten repeticiones idénticas sin tocar las fechas. Se rechazan unidades ausentes, órdenes con sesiones inexistentes y asignaciones contradictorias. Pruebas locales de sintaxis y 87 pruebas Python superadas. Casos de navegador en tests/studio-smoke.cjs.

## Primer arranque de UGREEN
scripts/instalar.sh prepara un proyecto independiente con copias verificadas de ambos PostgreSQL, copia multimedia, carga de la instantánea completa y ensayo de restauración. No recuperar los vídeos históricos pendientes ni bloquear la carga por esas ausencias. Conservar enlaces y datos. CI instala desde el ZIP en un servidor efímero con dos orígenes sintéticos. Pendiente el resultado en el NAS físico y autorización de despliegue.

## Comparación automática previa
El instalador coteja las tres fuentes sin red y guarda únicamente recuentos en comparacion.json junto a los respaldos privados. La instantánea de Alpha sigue siendo la base de carga. No retirar los originales si hay conflictos o registros adicionales. 89 pruebas Python superadas en local. El ensayo del ZIP incluye un registro histórico común ausente de Alpha.

### Revisión de fichas de LUDO IA
La revisión vuelve a calcular similitudes al editar nombre o descripción. Permite desplegar la descripción existente. Al aceptar, bloquea la edición del borrador y retira la importación anterior. Al cambiar de contexto se retira la propuesta previa. Prueba específica en Chromium local con respuesta simulada y guardado local pendiente de NAS superada. 89 pruebas Python superadas. Se incorpora el caso a la suite de navegador. Sin validación de proveedor real ni NAS físico.
En Actions 49146732343 Chromium pasó y WebKit agotó la espera del botón de revisión. La prueba ahora simula fetch en su página exclusiva para independizar la respuesta del enrutamiento del navegador.

### Fichas, planificación con texto y animación
Se añade intercambio manual de texto para ChatGPT Plus con códigos temporales y selección explícita. Sin enlace directo a la cuenta. Las fichas revisadas se pueden habilitar para el planificador y abrir en Studio por el identificador real. Se descartan campos de procedencia no autorizados y se rechazan animaciones sin desplazamiento si se solicita movimiento. Pruebas locales con datos ficticios en Chromium a 390 px, copia local, edición de trayectoria y reproducción. 92 pruebas Python superadas. Se añadió el caso de recuperación de animación en un segundo cliente a tests/nas.cjs para Actions. Pendientes los servicios reales, dispositivos físicos y la autorización final para el NAS.

### Respuestas incompletas y presupuesto
GitHub Actions 49226008985 confirmó Chromium, WebKit y el instalador con datos sintéticos. Se reforzó la lectura de respuestas de Gemini y GPT para identificar bloqueos, truncamiento y datos de consumo incorrectos. La primera prueba de contadores usaba por error la función simulada de la clase de presupuestos. Tras aislarla, 95 pruebas Python superadas en local. Ninguna petición a proveedores reales.
Integración 151438480431 superada. El segundo cliente recuperó la animación vinculada al juego nuevo desde PostgreSQL y verificó la reproducción. Sin despliegue físico.

### Filtros de la biblioteca
La revisión del apartado 5 detectó filtros ausentes. Se han añadido curso explícito, tipo y descripción combinables. Se leen los controles una vez por búsqueda. El diálogo móvil descarta cambios sin aplicar al cerrar. Chromium local superó la prueba de 390 y 1440 px, la selección por rango y texto, la cancelación, la limpieza, el intercambio con ChatGPT por texto y la reproducción de la animación sintética. La edad en años no se emplea para deducir un curso.

## Continuación de cierre · 14 de diciembre de 2026
Se conserva el contrato SPEC.md y el PR 16 en borrador. Los tres flujos del commit 3845d83e fueron consultados en GitHub Actions y constaban como correctos (49226743300, 49226743311, 49226743413). Se corrige el alcance de búsqueda MCP (curso, descripción, objetivos y agrupamiento) y el recuento de bajas históricas pendientes de revisión. Se añaden casos de regresión; la ejecución de los nuevos casos en CI está pendiente de comprobar. El instalador sigue cargando Alpha en un proyecto independiente y no fusiona MotorLab/Beta; ningún informe con pendientes acredita migración integral. No se ha accedido al NAS ni a proveedores de pago.

## Migración conjunta sin sobrescrituras
Se añade el modo --joint y se integra en el primer arranque aislado. Alpha conserva prioridad para su versión de prueba; se seleccionan registros activos no incluidos en Alpha, únicos o idénticos entre MotorLab y Beta tras normalizar sus envolturas. No se aplican bajas ni variantes históricas. Las referencias de juegos, sesiones, unidades y escenas se verifican sobre la unión antes de escribir y dentro de la transacción. El diagnóstico distingue altas seleccionadas y revisión pendiente. Se amplían las pruebas unitarias y de instalación con vínculos entre las fuentes y una baja histórica. Pendiente comprobar la nueva CI; no se ha conectado al NAS ni a proveedores. Las bases multimedia de los registros históricos requieren comprobación privada aparte.

## Auditoría multimedia de la unión
Los tres flujos del commit 580c7941 constaban como correctos en GitHub Actions (49234515673, 49234515773, 49234515707). Se añade auditoría de referencias de Alpha y altas históricas contra la carpeta multimedia y su copia verificada. Las bases nuevas se diagnostican sin red; solo se configuran si se aprobaron explícitamente después de cotejar los inventarios originales y sus archivos pasan el control local. Se conserva la compatibilidad con los alias conocidos de Alpha. Se amplían pruebas unitarias y de instalación con un vídeo de Beta; pendiente CI del nuevo commit. Ningún acceso al NAS, ni verificación de fuentes reales, ni gasto de IA.

## Validación de planificación IA
Los tres flujos del commit f1c751cd constaban como correctos (49235506026, 49235506171, 49235506318). Se añade comprobación previa de material obligatorio en unidades sin repeticiones, teniendo en cuenta las plazas y juegos de la primera sesión. Se refuerza el contrato del chat general para fases, minutos, duración e identificadores temporales repetidos sin alterar el importador histórico. La selección guiada amplía el máximo de candidatos de 36 a 48 y el contexto fijado excluye las fichas ocultas. Nuevas regresiones pendientes de CI. Sin llamadas a proveedores reales ni acceso al NAS. El material guiado sigue limitado a aros y pelotas; se requiere revisión pedagógica y de viabilidad.

## Inventario y proporciones ampliados
Se añaden 13 familias de material al planificador guiado y al control de cantidades por participante, pareja y equipo. El local normaliza las familias comunes y conserva el reconocimiento de existencias antiguas en plural, sin modificar los registros guardados. Se corrige el doble cómputo de nombres equivalentes separados por barra (balón/pelota y cuerda/comba), conservando las cantidades explícitas separadas. Se limita la búsqueda previa de cobertura en unidades con múltiples materiales. Se añaden pruebas unitarias y de Chromium/WebKit, pendiente CI. Los tres flujos del commit 19b222d9 constaban como correctos (49236628179, 49236628192, 49236628182). El generador local conserva etiquetas adicionales; el guiado solo admite las familias explícitas, no variantes especializadas ambiguas. Sin acceso al NAS ni gasto de IA.

## Preferencias pedagógicas guiadas
Los tres flujos del commit 11af97d8 constaban como correctos (49237240843, 49237240927, 49237240816). Se añaden edad orientativa, contenidos, agrupamiento, adaptaciones e intensidad principal opcional al generador IA. Se valida la intensidad por fase cuando está fijada; las preferencias sobreviven a revisión, sustitución y guardado. Se incluye un filtro heurístico de indicios de eliminación/castigo, activo por defecto en la interfaz guiada, compartido con el local. No garantiza seguridad ni inclusión real. Se añaden regresiones, pendiente nueva CI. No se conectó al NAS ni a proveedores reales.

## Catálogo autorizado para IA y revisión de fichas
Los tres flujos del commit 34d0642c constaban como correctos (49238250202, 49238250270, 49238250216). Se contrasta la selección de hasta 48 referencias con catálogo incluido y PostgreSQL antes de llamar al proveedor. Se usan textos almacenados y se rechazan referencias desconocidas/ocultas/repetidas y fichas pendientes para la planificación estructurada. Se detectan campos de planificación desactualizados y se recalculan indicadores de intensidad y eliminación. Los cálculos de existencias del navegador siguen siendo estimaciones, no una prueba de seguridad. Las fichas revisadas muestran procedencia y requieren nueva aprobación después de editar; se comprueban campos mínimos antes de habilitarlas. Se añaden pruebas unitarias, de navegador y del endpoint privado; nueva CI pendiente. Sin gasto ni acceso al NAS real.

## Studio: exportación de animación y regresión de aprobación
En fc94de89 terminaron correctamente Studio checks (49244123202) y path regression (49244123172). Browser checks (49244123192) tuvo install y nas correctos, pero browser falló en tests/chatgpt-text.cjs: intentaba aprobar una ficha incompleta con el nuevo contrato de campos mínimos. Se actualiza la prueba para comprobar primero el bloqueo y después completar los campos, aprobar y guardar. Se mantiene la protección. Se añade exportación SVG animada autónoma, conservando geometría, recorrido, turnos, duración/velocidad y repetición; la exportación estática sigue disponible. Se limita la adición manual a 500 objetos como el servidor, se reinicia la vista al editar mediante botones y se limpia el vínculo/estado cerrado al borrar trayectorias. Se añaden comprobaciones del SVG de relevos en Chromium/WebKit; pendiente nueva CI y reproducción en dispositivos físicos. No se toca el NAS ni se llama a proveedores reales.

## Cierre: auditoría y entrega candidata
Confirmados los tres flujos del commit 7635edb9: 49244986645, 49244986617 y 49244986620. Logs: 111 Python, 7 Node; Chromium, WebKit, NAS sintético y primer arranque correctos. La prueba estricta de doce sesiones se detuvo en sesión 3 sin guardar parcialmente; el modo con calma repetible y sin material obligatorio completó doce. Se registra docs/ACEPTACION.md con los 18 puntos, evidencia y límites. Se incluyen contrato, plan y auditoría en el ZIP. El trabajo package de Actions depende de browser, nas e install y repite pruebas Python/JS antes de publicar ZIP y SHA-256 por 30 días. Se añaden límites de RAM/CPU/PID a Compose. Pendiente comprobar CI del nuevo commit y la existencia del artefacto; no se ha probado el hardware real, no se autoriza despliegue y no se han efectuado llamadas a proveedores. La migración privada, datos multimedia, acceso Plus directo y carga binaria de medios no se consideran resueltos por las pruebas sintéticas.

## NAS real: primera sincronización de históricos
El usuario ha confirmado mediante capturas que la nueva instalación aislada está healthy, accede por Serve HTTPS :8446 y ha importado 362 registros (358 juegos y 4 sesiones) tras completar el ID interno ausente de un registro histórico usando el ID original. La lectura posterior dio new=0 y se verificó la restauración de la base; copia multimedia por separado verificada tras corregir permisos únicamente sobre copias. Alpha: 2876 IDs, 2724 equivalentes de presentación y 152 adicionales. Comparación conjunta: 206 altas seleccionadas y 2043 diferencias pendientes. No se han retirado originales. En primera sincronización del navegador aparece un conflicto. Se corrigen dos defectos del protocolo: mergeRemote descartaba los juegos históricos nuevos si no eran manuales; el replay de un registro con fecha interna ausente puede diferir del cuerpo original solo porque el cliente materializa la fecha de la envolvente. Se acepta ese replay exacto sin escribir ni incrementar revisión, manteniendo el control de conflictos reales y la importación insert-only estricta. Se añaden regresiones de ambos casos; pendiente CI y comprobación en el navegador real. No se afirma que todas las diferencias históricas estén resueltas.

## Comprobaciones físicas y diagnóstico de IA
Capturas del NAS: sincronización confirmada tras corrección, 1753 fichas visibles (+358), cuatro sesiones; ficha con imagen y vídeo de 42 s cargado. Planificador local: cuatro juegos, 45 min; Studio: 24 alumnos en 12 parejas, el usuario confirma reproducción y guardado sincronizado. Pendiente heredar los datos del plan en el formulario de IA de Studio. Gemini configurado en proyecto gratuito según captura, GPT desactivado; primera consulta real confirmada (10676 tokens). El usuario obtiene error genérico 400 al generar planificación estructurada. No se ha determinado aún cuál validación falla. Se distingue AIValidationError con mensajes fijos del adaptador, conservando el error genérico para excepciones inesperadas y ocultando texto no confiable del proveedor. Pruebas nuevas para tiempos incorrectos, referencias desconocidas y error HTTP de configuración antes de llamar a IA. No se desactivan restricciones ni se repiten llamadas automáticamente. Pendiente CI e instalación de la corrección.

## Planificación Gemini: cardinalidad de sesiones y unidades
Confirmadas las tres comprobaciones del diagnóstico (49402071644, 49402071633, 49402071646). En el NAS, el mensaje específico «Número de sesiones incorrecto» identifica el control conjunto de cantidad de sesiones/unidades, tras una llamada real. La captura muestra una sesión solicitada y un participante (la prueba prevista era 24). Se explicitan las cantidades de sesiones, unidades, juegos y el caso de sesión independiente en el prompt. Si la IA devuelve exactamente una sesión dentro de una única unidad ya validada y vinculada, se elimina solamente esa envoltura redundante con aviso; se conservan todas las actividades y se mantienen las validaciones de fases, tiempos, material e IDs. No se recortan sesiones extra, no se realizan reintentos automáticos. Pruebas nuevas con proveedor simulado; pendiente CI y comprobación real.

## Revisión pedagógica de la primera sesión Gemini en el NAS
La captura confirma que el generador estructurado acepta una sesión de 45 minutos, cuatro juegos y 24 participantes, y abre su revisión editable. No se ha confirmado su guardado. La ficha ¿Quién Soy? contiene una actividad sentada, poco adecuada para activación motriz; Balón sentado-sientaball obliga a sentarse al ser alcanzado y el filtro no reconocía «tienes que sentarte». Piedra, papel o tijera con aros también presenta esperas y salida del recorrido tras perder. Aro corporal puede emplearse como cooperación suave. Se amplían indicios de exclusión temporal en cliente y servidor, con regresiones positivas y una negativa (relajación sentada colectiva), y se refuerza el prompt de fases, participación y distinción entre oposición y cooperación. La detección sigue siendo heurística y no certifica calidad pedagógica. No se cambia ninguna ficha original ni se instala aún la mejora en NAS. Pendiente CI.

## Creación de fichas con Gemini en el NAS
Usuario confirma cinco sesiones tras guardar la prueba individual. Capturas de la unidad: tres sesiones de 45 minutos, doce actividades distintas, revisión editable; guardado de unidad aún no confirmado. Dos intentos de creación original devuelven «Formato de propuesta desconocido»; no se dispone del JSON rechazado y no se atribuye un formato concreto. Se añade modo de generación de fichas para peticiones directas y botones de descubrimiento: instrucción específica y esquema JSON de respuesta de Gemini, con validación posterior intacta y mensaje específico si no llega una ficha. La selección de proveedor y límites no cambian. Pruebas simuladas, pendiente CI y comprobación real. Las tres comprobaciones de 0508851 terminaron con éxito; sus mejoras pedagógicas siguen pendientes de instalación en NAS.

## Studio: acceso automático a la propuesta IA
Capturas del usuario confirman respuesta real de Gemini con 24 alumnos y 24 objetos y aplicación manual visible en pista. El usuario solicita apertura directa. Tras validar la propuesta del botón Generar, se carga en una pizarra nueva y se desplaza a la pista, con margen para cabecera fija. La autorización previa advierte de cambios sin guardar; si cambia la pizarra durante la solicitud o se abandona Studio, conserva la propuesta para aplicación manual. No guarda ni modifica una representación persistida. Además, las distribuciones procedentes de una sesión transfieren participantes, agrupamiento y cantidades confirmadas de material al formulario IA, sin asignar ceros a materiales inciertos. Pruebas de navegador actualizadas. Pendiente CI e instalación agrupada en NAS junto con mejoras pedagógicas y generación de fichas.

Revisión antes de instalar: la firma de la pizarra debe leer duración, velocidad y repetición desde controls, no desde el selector limitado a la biblioteca. Corregido; se repiten las comprobaciones automáticas antes de preparar la actualización del NAS.

La ejecución 49413378440 supera navegador e instalación, pero falla la aserción antigua de tests/diagram-limits.cjs: esperaba habilitar y pulsar Aplicar después de una propuesta válida. Se actualiza la prueba de integración para exigir apertura automática y mantener la comprobación de restricciones y objetos. El usuario informa de que no puede abrir sesiones en iPhone: pendiente distinguir ausencia de sincronización de fallo de apertura; no se ha modificado el NAS.

El usuario confirma que las sesiones sí se abren en iPhone: el problema es que el editor queda fuera del área visible. Se añade desplazamiento directo al encabezado del constructor al abrir desde Inicio, sesiones guardadas y otros accesos que usan loadSession, respetando la altura de la cabecera fija. Regresión a 390 px en Chromium y WebKit. Las tres ejecuciones de edca60f superadas; nueva mejora pendiente de CI e instalación agrupada. No se diagnostica incompatibilidad JS ni fallo de sincronización.

El usuario confirma fichas operativas en iPhone, pero informa que «Ver sesiones» de unidades no muestra las sesiones. El código anterior centraba la lista completa, potencialmente ocultando el principio en móvil. Se sustituye por encabezado con nombre y número de sesiones, desplazamiento al inicio bajo la cabecera fija, lista filtrada en orden pedagógico y conservación del filtro durante redibujados por sincronización. Abrir una sesión enlazada revela el constructor. Regresiones a 390 px en Chromium y WebKit. b295357 supera las tres comprobaciones; esta mejora adicional pendiente CI y verificación real en iPhone tras instalación. No se modifican registros ni NAS.

## Verificación real posterior a actualización dfb51a7
Captura del NAS confirma actualización de los seis archivos, respaldo y ambos contenedores saludables. Usuario confirma reproducción de representación en iPhone. Gemini genera y abre la ficha editable «Red planetaria de pases y aros»; aparece seleccionada en Studio, con participantes por defecto 25 (la ficha indica 24). Al generar representación se recibió primero indisponibilidad de Gemini y después «Punto de trayectoria no válido». Ese mensaje procede de validación estricta de puntos numéricos dentro de la pista; no se dispone de la respuesta rechazada para precisar el punto. Se añade esquema específico de respuesta a la operación generate_diagram con coordenadas acotadas, tipo de elemento y gameId, rutas breves con hasta tres puntos y lista vacía para inmóviles. Se mantiene la validación del servidor, no se recortan recorridos ni se reintenta automáticamente ni se habilita GPT. Nueva prueba simulada de 42 objetos y rechazo de puntos inválidos. Pendiente CI e instalación real.

La corrección de esquema de animaciones ebf768c supera las tres comprobaciones. Se completa la transferencia ficha→Studio con detección conservadora de participantes explícitos y cantidades numéricas de material, sin inventar una clase de 25 ni cantidades ambiguas; se mantienen campos editables. La revisión de fichas usa campos largos a ancho completo, altura según texto y peso normal, con una columna en móvil. Pruebas de navegador con ficha sintética de 24 participantes, 6 pelotas y 12 aros y edición de descripción larga. Pendiente CI e instalación agrupada.

## Diagnóstico real de Gemini tras b53dfba
Captura de Terminal confirma instalación y salud de ambos contenedores. La prueba real con «Red planetaria de pases y aros» recibe HTTP 400 de Google: el esquema produce una restricción con demasiados estados, citando límites de arrays anidados y números acotados. Se simplifica exclusivamente el esquema enviado al proveedor, eliminando mínimos, máximos, límites de longitud y enumeraciones. Se mantienen los campos tipados y requeridos, instrucciones de coordenadas, y toda la validación local de ID, tipos, posiciones, rutas y cantidades. Pruebas simuladas verifican ausencia de esos límites en el esquema y rechazo de datos inválidos. Pendiente prueba real de la nueva versión antes de instalar; no se cambia el proveedor, la cuota ni el presupuesto.

## LUDO Vídeo IA
Nueva primera versión independiente: análisis audiovisual real mediante entrada de vídeo pública de YouTube a Gemini, MP4 propio autorizado o MP4 directo de Wikimedia Commons con atribución; no descarga de YouTube. Conserva cuota gratuita y desactiva fallback de pago en vídeo. Plantillas deterministas de Studio sin coordenadas de IA, revisión de ficha y distribución, vista previa, guardado de ficha pendiente de aprobación y representación en una transacción NAS. Archivos autorizados convertidos a MP4 y miniatura con montaje escribible restringido a carpetas nuevas. Límites 8 MiB / 3 minutos, un juego por vídeo; archivo por hash, ticket temporal firmado y control de duplicados. Pendientes CI y pruebas reales con modelo, reproducción de YouTube y archivo local en NAS. No instalado. Los vídeos originales permanecen de solo lectura.

Refuerzo de LUDO Vídeo IA: prueba de navegador con análisis simulado y guardado real transaccional, sincronización entre dos clientes, permisos y comprobación de 42 objetos; etiquetas y miniaturas de los nuevos archivos; controles de revisión y referrer explícito para incrustación. Pendiente resultado CI y proveedor real.

La prueba local de FFmpeg con vídeo sintético de 1 segundo conservó la duración, convirtió a MP4 y generó JPEG. Se incorpora una prueba automatizada con archivo real y reutilización por hash. Se incluyen módulo, overlay y JavaScript en el paquete de instalación. Sin llamadas reales al proveedor ni despliegue NAS desde esta conversación.

Ampliación de redes sociales: detección de enlaces, copia autorizada asociada a la publicación original, recuperación opcional por API Meta para cuentas autorizadas. No se garantiza el análisis por enlace de terceros ni se han configurado credenciales Meta. Pruebas simuladas pendientes de CI; sin despliegue NAS.

Procedencia automática al pegar enlaces, consulta oficial sin Gemini, atribución opcional en redes sociales con permiso expreso, metadatos Wikimedia Commons y conservación de atribución YouTube. Pendientes CI y pruebas con servicios reales; no instalado en NAS.

LUDO Media Engine: implementación experimental de obtención automatizada autorizada, restricción de red, compresión y copia temporal reutilizada al guardar. Prueba real previa en NAS: Facebook 12,74 MiB → 1,7 MiB, decodificación correcta. Nueva integración pendiente de CI y prueba real; no instalada.

Nueva plantilla de slalom/relevos por calles, primer turno con material asociado, clasificación derivada multivalor, filtro de origen y recientes. Sin reanalizar fichas anteriores. Pendiente CI e instalación real. Instagram/TikTok y mejora de representaciones anteriores requieren pruebas posteriores.

## LUDO Vídeo IA: resiliencia y prueba real aislada (2026-12-23)
La instancia aislada `ludomundo-video-prueba` ejecuta el commit `8b061e8` con fallback Gemini gratuito, máximo 4 intentos espaciados, métricas separadas (solicitudes/completadas/errores del proveedor) y caché temporal privada en disco. La prueba real controlada con `https://www.facebook.com/share/r/1ARhU4agPZ/` completó el análisis en `gemini-3.1-flash-lite` tras dos HTTP 503 de `gemini-3.6-flash` y guardó la ficha «Conejos en la Cueva», MP4/póster locales y representación Studio de 28 objetos; la caché quedó vacía tras guardar. Biblioteca experimental: 363 juegos visibles; cuota local `attempts=4`, `completed=1`, `providerErrors=2`, sin coste ni reinicio de cuota. Producción permanece intacta. Pasaron 145 pruebas backend y 22 de Studio/backend; la voz local sigue pendiente en macOS por falta de `espeak-ng`/`ffmpeg`, cubierta en CI. No se ha desplegado en producción ni probado en Safari/iPad físicos.
