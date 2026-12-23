# Proveedores y ChatGPT Plus

ChatGPT Plus y el uso de la API de OpenAI se facturan por separado. La aplicación no recibe las conversaciones ni la memoria de ChatGPT. En la [guía de conexiones MCP](https://help.openai.com/en/articles/12584461), OpenAI atribuye el soporte completo y las conexiones MCP personalizadas a Business y Enterprise/Edu en la web. No se ha verificado esa capacidad en la cuenta Plus del usuario. La [documentación técnica](https://developers.openai.com/api/docs/guides/developer-mode) describe servidores remotos y túneles compatibles, sujetos a permisos. Una dirección privada de Tailscale por sí sola no conecta ChatGPT al NAS.

backend/mcp_catalog.py ofrece búsqueda, ficha y validación por stdio a clientes compatibles. Puede leer un fichero de catálogo o consultar los juegos sincronizados sin permiso de escritura. No se ha publicado ni conectado a ChatGPT. Para el trabajo diario usa el asistente integrado. El importador anterior sigue disponible para intercambios puntuales. Nunca pegues el token del NAS en ChatGPT.

## Configuración privada

Por defecto el archivo generado deja todas las claves y autorizaciones de IA vacías. La planificación local funciona sin ellas. Para Gemini usa exclusivamente un proyecto sin facturación y un modelo activo comprobado en la cuenta. GEMINI_API_KEY y GEMINI_MODEL pertenecen al entorno del servidor. La aplicación no comprueba el estado de facturación de Google. Solo después de comprobar que la facturación está desactivada, GEMINI_UNBILLED_PROJECT admite yes y GEMINI_DAILY_REQUESTS permite fijar un máximo diario de solicitudes dentro de la cuota gratuita del modelo. El contador diario usa la hora del Pacífico. Por defecto es cero. Si hay dudas, deja ambas variables vacías. GEMINI_FALLBACK_MODELS permite indicar, separados por comas, modelos gratuitos compatibles con vídeo y salida JSON; por defecto se prueban gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-3.5-flash-lite y gemini-3.8-flash. Ante HTTP 503 se realizan como máximo cuatro intentos totales, espaciados y reservando cuota local en cada llamada; HTTP 429 no cambia de modelo. «Consultar consumo» separa solicitudes realizadas, análisis completados y errores del proveedor. La búsqueda de referencias puede consultar MediaWiki al solicitarla. Los enlaces a buscadores externos envían las palabras de búsqueda al abrirlos.

GPT permanece bloqueado por defecto. No hay un precio fijo incluido. La autorización del proyecto actual excluye cualquier gasto. No actives las opciones siguientes. El adaptador solo contempla texto, sin herramientas facturables. Su contabilidad interna no sustituye un límite contractual de facturación.

| Variable | Función |
|---|---|
| OPENAI_ENABLED, ALLOW_GPT_FALLBACK | Permisos diferentes para solicitud GPT y cambio automático desde Gemini |
| OPENAI_API_KEY, OPENAI_MODEL | Credencial del servidor y modelo compatible con Chat Completions y JSON |
| VERIFIED_PRICE_MODEL, VERIFIED_PRICE_UTC | Modelo exacto y fecha de revisión UTC de la tarifa. Caduca cada día |
| MODEL_CONTEXT_LIMIT | Cota superior comprobada del contexto del modelo en tokens |
| MAX_USD_CENTS_PER_M_INPUT, MAX_USD_CENTS_PER_M_OUTPUT | Céntimos de dólar por millón de tokens, usando el tramo más caro y redondeando al alza |
| EUR_PER_USD_TAX_MARGIN_PERCENT | Cota de euros por dólar con impuestos y margen, en porcentaje. Mínimo 150 |
| DEDICATED_HARD_CAP_CONFIRMED | Exige confirmación independiente del límite externo. Una alerta de presupuesto no lo garantiza |

El servidor reserva el contexto máximo y 4096 tokens de salida antes de abrir la conexión. El límite es 5 000 000 de microeuros por mes UTC. Solo se admite una reserva pendiente. Si falta el resultado, se mantiene incluso tras el cambio de mes. Revisar la factura real antes de cualquier conciliación. El coste mostrado usa cotas conservadoras. No se garantiza el total de una cuenta usada fuera de esta instalación. Si no pueden verificarse precios, impuestos, modelo o techo externo, mantener el proveedor de pago apagado.

No introduzcas nombres de menores, datos médicos identificables ni información privada. Al enviar consultas se transmiten al proveedor los términos, el contexto seleccionado, la propuesta anterior, hasta seis mensajes y una selección acotada de fichas. Para empezar otro tema quita el contexto o recarga la pestaña.

## Cierre mensual y consumos inciertos
Para poder cerrar una reserva, la respuesta debe identificar exactamente el modelo cuyo precio se verificó. Un alias que se resuelva a un nombre distinto mantendrá bloqueado el proveedor de pago. Los recuentos de entrada y salida deben ser enteros, estar dentro de los límites y coincidir con el total. Un error de red o una respuesta incoherente mantiene la reserva completa, incluso al cambiar de mes. No se repite automáticamente la llamada.

El servidor registra la hora de cierre en PostgreSQL. Cuando una petición termina en el mes UTC siguiente, su coste sigue contando en ese mes. Los registros históricos sin fecha de cierre mantienen la fecha de inicio. No desbloquees una reserva incierta sin contrastarla con el proveedor. Estas medidas de la aplicación no sustituyen un límite de gasto real y verificado del proveedor.

### Interpretar el saldo de GPT
En LUDO IA, pulsa «Consultar consumo». El coste estimado corresponde a las solicitudes con tokens confirmados y aplica las tarifas máximas con margen. El importe reservado cubre llamadas sin liquidar, incluso de meses anteriores. El saldo es el límite mensual de 5 € menos ambos importes. El cálculo local no representa una factura ni el saldo de la cuenta del proveedor.

La tarifa se vuelve a verificar al obtener el bloqueo en PostgreSQL y después de confirmar la reserva, antes de enviar la petición. Si deja de ser válida se cancela el envío. Una reserva ya confirmada permanece retenida por precaución. Si hay una reserva pendiente, no repitas solicitudes de pago ni borres registros de consumo. Contrasta los datos con el proveedor antes de reconciliar el gasto. Sin autorización, tarifas actualizadas y límite externo verificable, mantén GPT desactivado.

### Saber qué proveedor respondió
El chat, la planificación guiada y LUDO Studio indican el proveedor que devolvió la respuesta. Si aparece «GPT tras cambio automático», el servidor indica también el motivo por el que Gemini no atendió la solicitud. Elegir Gemini explícitamente evita el cambio a GPT. El modo automático solo puede recurrir a GPT con el cambio autorizado en el servidor y los controles de gasto satisfechos.

Un límite de solicitudes de Gemini puede ser temporal. Si GPT está bloqueado, consulta el consumo o utiliza el planificador local. Si GPT no responde, comprueba primero las reservas. El sistema no reintenta automáticamente una operación de pago incierta.

### Cliente local compatible con MCP por stdio
El ZIP incluye el módulo opcional de consulta. No hace falta instalarlo para usar LUDO IA. Se ejecuta en el equipo donde está el cliente compatible y consulta una exportación seleccionada. No necesita claves de IA ni el token de sincronización. No abre un puerto, no escribe en el NAS y no mantiene una copia actualizada automáticamente.

Desde la carpeta del paquete en un equipo con Python 3.11 o posterior, prepara un entorno separado.

```sh
python3 -m venv .mcp-local
.mcp-local/bin/python -m pip install -r backend/requirements-mcp.txt
```

En la configuración del cliente local, indica la ruta absoluta de .mcp-local/bin/python como ejecutable y pasa como argumentos -B y la ruta absoluta de backend/mcp_catalog.py. Define LUDOMUNDO_CATALOG_PATH con la ruta absoluta de una exportación privada de juegos. No uses un volcado PostgreSQL ni una copia .ludo. El archivo debe tener entre 1 y 5000 fichas con identificadores únicos.

El cliente debe ofrecer buscar_juegos, consultar_juego y validar_planificacion. La validación comprueba el formato y las referencias y devuelve saved=false. No presupone la viabilidad pedagógica. Revisa antes qué información compartes con el cliente. Se omiten ajustes, campos no reconocidos y enlaces multimedia, pero el texto de las fichas y la fuente pueden contener información privada. No publiques el servidor ni compartas el archivo con servicios externos sin revisar su contenido.

Se ha probado la comunicación entre cliente y servidor MCP locales con datos sintéticos. No se ha comprobado una conexión directa con la cuenta ChatGPT Plus.

### Consulta opcional de juegos sincronizados

El acceso está desactivado por defecto. Para habilitarlo, genera un secreto aleatorio independiente de 32 bytes en hexadecimal y guárdalo como LUDOMUNDO_READ_TOKEN en el .env privado del servicio y en el almacén seguro del cliente MCP local. Nunca reutilices MOTORLAB_TOKEN. El servicio debe recrearse para aplicar o revocar la clave.

Configura el cliente stdio anterior con LUDOMUNDO_READ_URL apuntando al origen HTTPS privado del servidor accesible por Tailscale, sin rutas ni parámetros. Esta opción tiene prioridad sobre el fichero. HTTP solo se admite en la máquina local. Cada consulta lee los juegos sincronizados en PostgreSQL y el catálogo incluido. El cliente puede ver texto privado, incluidas las fuentes. Usa únicamente clientes de confianza. La interfaz excluye archivos multimedia, sesiones y unidades guardadas. Validar una propuesta no la guarda.

### Compatibilidad MCP con RC45

El servidor mantiene stdio como transporte predeterminado. Para un cliente local que necesite HTTP configura LUDOMUNDO_MCP_TRANSPORT=streamable-http y LUDOMUNDO_MCP_TOKEN_FILE con la ruta absoluta de un fichero privado. Para crear una clave independiente, ejecuta una sola vez en el equipo del cliente, fuera del repositorio, con el entorno Python preparado según la sección anterior.

```sh
(umask 077; set -C; python3 -c 'import secrets; print(secrets.token_urlsafe(32))' > "$HOME/.ludomundo-mcp-token")
```

El cliente debe enviar la clave como Bearer a http://127.0.0.1:8000/mcp. Guarda el secreto en el almacén privado del cliente. Mantén separadas las claves de MCP, lectura y sincronización. No reenvíes el puerto ni publiques el endpoint. Este transporte solo se inicia al ejecutar el módulo opcional y no implementa OAuth. No acredita acceso a ChatGPT Plus. La aplicación del NAS no necesita el Mac para funcionar.

Se aceptan los nombres anteriores query e id, además de consulta e identificador. La búsqueda MCP admite también curso, descripcion, objetivos y agrupamiento como filtros de texto combinables, sin distinguir tildes; no deduce cursos a partir de la edad. Los planes estructurados deben incluir identificadores únicos, unidades referenciadas, fases ordenadas, minutos enteros y duración coincidente. En el formato simple de listas de juegos se indica explícitamente el alcance limitado de la validación.

## Intercambio con Plus

Se contrastó la sección de disponibilidad de la [guía oficial](https://help.openai.com/en/articles/12584461). Enumera Business y Enterprise/Edu en la web para conexiones personalizadas y soporte completo. No se verificó acceso MCP en la cuenta Plus. La opción de texto descrita en USO.md funciona sin MCP. LUDOMUNDO no envía la selección a ChatGPT, no lee el portapapeles y no utiliza la API para este intercambio. Las referencias temporales solo se resuelven en la página que preparó la petición. Los datos se comparten con ChatGPT únicamente si el usuario los pega allí. La generación de animaciones desde Studio por API sigue los controles del servidor.

### Validación de sesiones antes y después de consultar a la IA
En la planificación de varias sesiones sin repeticiones, el servidor reserva los juegos obligatorios de la primera sesión y comprueba que quedan suficientes juegos distintos para incluir cada material obligatorio en las demás. Si no existen, no llama al proveedor. La comprobación no garantiza la calidad pedagógica. El chat general rechaza propuestas sin las tres fases ordenadas, minutos enteros positivos o con duración total incoherente cuando se indica; admite hasta 180 minutos por sesión. La importación manual de formatos históricos conserva su compatibilidad. La selección guiada envía hasta 48 candidatos (hasta 16 por intensidad); las fichas ocultas de referencia o revisión no se incluyen por contexto fijado. Los resultados deben revisarse antes de guardar.

El inventario guiado admite además conos, picas, cuerdas, colchonetas, bancos, raquetas, pañuelos, globos, petos, tizas, porterías, vallas y redes. La validación del servidor rechaza cantidades fuera del intervalo 0–100 y familias desconocidas. La comprobación previa de unidades es necesaria pero no suficiente; se limita el número de estados explorados y se mantiene la validación completa de la respuesta generada. No se garantiza una combinación pedagógica por el mero hecho de disponer de material.

### Preferencias pedagógicas de la planificación guiada
Permite indicar edad orientativa, contenidos, agrupamiento, adaptaciones e intensidad de la parte principal. Si se fija una intensidad, calentamiento admite Baja/Media, la parte principal exige la seleccionada y la calma exige Baja; el servidor y la revisión validan la regla. El filtro por indicios de eliminación o castigo se activa inicialmente y puede desactivarse para estudiar adaptaciones. Solo es una aproximación textual, no una certificación de seguridad. La edad orientativa y el agrupamiento no sustituyen el filtro por ciclo ni el juicio docente. Las preferencias se conservan en la planificación. Las solicitudes antiguas sin preferencias mantienen el contrato anterior.

### Catálogo autorizado del servidor y revisión de fichas
Las consultas por API con fichas se limitan a 48 referencias. Antes de contactar a Gemini o GPT, el servidor consulta su catálogo incluido y las fichas sincronizadas en PostgreSQL. Rechaza referencias desconocidas, ocultas o repetidas; los borradores locales necesitan sincronizarse primero. Usa los campos almacenados y no los textos enviados por el navegador. En la planificación guiada comprueba los datos de edad, material, espacio e intensidad y recalcula los indicadores de intensidad y eliminación. Las cantidades de material siguen siendo estimaciones calculadas por el navegador, validadas contra existencias y revisadas de nuevo al guardar. No envía enlaces multimedia del catálogo al proveedor. Los textos del contexto y la fuente aportados explícitamente por el usuario siguen formando parte de la consulta. Las fichas de creación original no reciben ID del proveedor; el importador asigna ID local. La aprobación docente se desmarca si se modifica una ficha antes de guardarla. Las fichas incompletas pueden guardarse pendientes, sin habilitarlas para el planificador.
