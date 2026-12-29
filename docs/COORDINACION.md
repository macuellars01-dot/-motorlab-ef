# Coordinación pedagógica explícita

## Alcance y compatibilidad

`ludomundo.pedagogical.v1` admite una propiedad opcional `coordinacion`, de esquema `ludomundo.coordination.v1`. `limpiar_modelo` conserva esta propiedad sin reinterpretarla. Las fichas anteriores no cambian: el compilador devuelve `legacy: true`, `ready: false` y solicita la información que falta; **no deduce una secuencia ejecutable a partir del texto libre**. La extensión no cambia el formato de los registros Studio ni de los importadores.

`backend/pedagogical_sequence.compilar(modelo)` valida y expande la extensión a `ludomundo.sequence.v1`. En JS, tras cargar `contract.js`, `state.js`, `navigation.js`, `materials.js` y `sequence.js`, se invoca `LudoEngine.sequence.execute(plan, escena, {signals})`. El resultado es una propuesta de escena y una traza; no guarda datos ni llama a proveedores.

## Integración experimental en Studio

En «Mis representaciones», el panel «Compilar ficha pedagógica · sin IA» acepta JSON explícito y llama al endpoint autenticado `POST /api/studio/compile-pedagogical` con `{model: ...}`. Requiere preparar previamente una pizarra para un juego, asociar todos los alumnos mediante `participants[].sceneId` y, si un material no se identifica inequívocamente por su tipo, mediante `materials[].sceneId`. Las rutas y posiciones se preparan en Studio: no se generan desde la ficha. La propuesta se aplica a la pizarra actual solo si no cambió durante la petición y pasan las comprobaciones; es editable y se guarda **manualmente** con los controles habituales. Se conservan las rutas existentes y se rechazan transportes ya definidos para no sobrescribirlos.

La interfaz acepta acciones motrices compatibles y posesiones simples `pick`/`carry`: el material aparece sujeto al terminar `pick`, **sin gesto de recogida**. La comprobación de proximidad es aproximada, no acredita contacto físico. Las reglas P1 de estado y las demás interacciones materiales se bloquean en este flujo hasta tener traducción visual fiable; esto incluye entrega, conducción, transporte cooperativo, lanzamiento, recepción, golpeo, impacto y depósito. Las capacidades más amplias del ejecutor descritas abajo son semánticas, no soporte visual de Studio. La representación guardada conserva la escena y sus acciones, **no el modelo ni el plan**, por lo que su reapertura no reprograma el juego. No se admiten ciclos condicionados por acontecimientos ni replanificación dinámica.

**Bloqueo de contacto visual:** corregir los ejes de los clips del rig no conecta automáticamente la mano con el balón. `passAnchor`/`passPose` en `studio-editor.js` calculan puntos ilustrativos a partir de las posiciones del alumnado; no usan la pose de la mano en el instante de salida o llegada. En una prueba sintética la distancia entre la mano derecha renderizada y el origen del balón al comenzar el pase fue aproximadamente 0,65 m. El transporte también mezcla una posición de reposo y una de mano durante un tiempo fijo, sin resolver el alcance ni el punto de contacto del material. Además, `materials.applyToScene` recorta posesiones simultáneas de dos materiales de un mismo alumno: impide representar fielmente la pica y la pelota simultáneamente. Deben resolverse y validarse estos componentes sobre el rig y los materiales reales antes de habilitar los eventos correspondientes en el compilador; no basta con la traza semántica. Las capturas `evidencias/p42-pase-antes.png` y `evidencias/p42-pase-inicio.png` documentan el fallo, no una interacción terminada.

## Datos explícitos

- `participants`: instancias `{id, role, sceneId?}`. Los IDs del contrato son textos únicos; `sceneId` vincula inequívocamente la instancia con el ID entero de un alumno de la escena. Cada alumno debe tener una única asignación, incluso si comparte rol con otro.
- `materials`: instancias P3 `{id, kind, role, initial?, relations?}`. `kind` procede de `catalog-studio.json`, `role` del contrato P3. La cantidad se expresa mediante instancias individuales; no se supone que una unidad represente a todas. El estado inicial puede ser `available`, `placed` o `supported` con `restsOn` explícito; no se deduce un portador inicial.
- `steps`: pasos con `id`, `kind`, `actor`, `from`, `to` y `certainty`. Los tiempos son enteros **explícitos** entre 0 y 100, no segundos inferidos. `certainty` es `confirmado`, `observado`, `inferido` o `no_determinable`: este último se conserva y no se ejecuta. Los intervalos pueden solaparse para participantes distintos; las acciones de un alumno se comprueban por canales del catálogo.
- Tipos: `motion` usa `action` del catálogo; `material` usa `type` de P3 y sus referencias `material`, `tool`, `target`, `targetMaterial`, `coActor`, `toActor`, `style`, `stateEvent` cuando correspondan; `state` usa un `event` P1 y opcionalmente un `target` participante. Para entrega, cooperación, conducción, lanzamiento e impacto se exigen destinatarios, colaboradores, estilo o herramienta explícitos según corresponda. Ningún «siguiente» se selecciona automáticamente.
- `after: [id, ...]` es una barrera: todas las instancias expandidas de cada paso citado deben terminar antes del inicio y haber sido aplicadas. Se rechazan referencias ausentes, ciclos y dependencias con tiempos incompatibles.
- `repeat: {count, interval}` expande entre 1 y 20 iteraciones con separación explícita en el horizonte; `turns: [{actor, offset, next?, material?}, ...]` instancia una plantilla con `actor: "$turn"`, pudiendo usar `$next` y `$material`. Los tiempos de cada turno y sus destinatarios se facilitan explícitamente. El compilador no inventa una cantidad de rondas ni el orden. Se admiten hasta 256 pasos expandidos. Un bucle de duración desconocida queda pendiente, no se supone finito.
- `conditions` es una conjunción. Tipos soportados: `step_applied` (`step`, identificador **expandido**), `active` (`participant`), `role` (`participant`, `role`), `possession` (`participant`, `material`), `signal` (`signal`, procedente de `{id, at}` en `options.signals`), `not_ended` y `unknown` (`description`). Se comprueban al inicio; una condición falsa o desconocida omite el paso y bloquea sus dependientes. No se interpreta texto como código.
- `state` es un programa P1 explícito, con `rules`, `victory` y `end`. Así se expresan eliminación, reintegro, cambio de rol, objetivos, victoria y finalización según las capacidades P1. `state` es obligatorio si se declaran pasos o condiciones de estado. En esta versión `actionEvents` automáticos no están coordinados: se rechazan y se usan acontecimientos explícitos para evitar duplicaciones.
- `space` puede contener un programa P2 explícito. Alternativamente `compile_space: true` usa el compilador P2 solo si la topología tiene certeza; su geometría canónica es ilustrativa. El ejecutor enruta **trayectorias ya aportadas por la escena**, comprueba el resultado y rechaza rutas no válidas; no genera por sí mismo la trayectoria de cada rol.
- `unknown` conserva reglas no determinables que afectan al plan. Si no está vacío, el plan no está listo para ejecución. Una condición desconocida localizada bloquea ese paso. No declarar un programa P1 no demuestra que la actividad carezca de victoria o finalización.

Ejemplo mínimo de pasos sucesivos y posesión (los participantes y el material deben declararse aparte):

```json
[
  {"id":"tomar", "kind":"material", "type":"pick", "actor":"a", "material":"objeto", "from":0, "to":10, "certainty":"confirmado"},
  {"id":"entregar", "kind":"material", "type":"deliver", "actor":"a", "toActor":"b", "material":"objeto", "from":10, "to":20, "after":["tomar"], "certainty":"confirmado", "conditions":[{"type":"possession", "material":"objeto", "participant":"a"}]}
]
```

## Ejecución y límites

La traza indica si el paso se aceptó semánticamente; las condiciones se evalúan contra P1 y P3 y el resultado final se vuelve a contrastar con esos motores. Los participantes inactivos y las acciones posteriores al fin se bloquean; P1 recorta acciones en curso. Se rechaza una interacción material que atraviese una transición simultánea de estado o un final por tiempo, y se rechazan transiciones de estado simultáneas: su orden y cancelación precisan una semántica adicional. P3 también limita materiales o participantes compartidos en interacciones solapadas. La concurrencia entre acciones independientes sí se admite. Una reinstalación de estado puede expresarse en P1, pero la recuperación posterior de una trayectoria ya recortada por P3 **no está implementada**.

El contrato expresa dependencia de una señal, pero no espera dinámicamente a que llegue: la señal debe existir con tiempo explícito antes del inicio. Un paso no se reprograma si falla una condición. Se admiten repeticiones finitas desplegadas, no ciclos abiertos con número de vueltas desconocido. Las condiciones P1 se evalúan en el inicio; eventos que deban cambiar la decisión durante una interacción quedan bloqueados por la restricción anterior. No hay solución automática de conflictos, planificación física, inferencia de duraciones, ni conversión de texto narrativo a reglas.

## Traducción 3D: lo existente y lo pendiente

| Capacidad | Salida actual | Límite |
| --- | --- | --- |
| Acciones del catálogo sin dependencias especiales | `motionCues` por alumno y recorte P1 | No se generan trayectorias; se comprueban canales. Acciones que exigen material o compañero se omiten hasta verificar toda su ventana. |
| Posesión, entrega, transporte cooperativo | P3 simula y puede emitir `carryCues` existentes | `notices` y `unmatched` indican omisiones o recortes; simulación no acredita agarre, proximidad ni fidelidad 3D. |
| Conducción, golpeo, lanzamiento, recepción, impacto | P3 valida y simula eventos/estados | Este compilador **no** genera automáticamente `passSequence`, `shotSequence`, trayectorias del balón ni contacto visual; requieren ampliación. |
| Estado, eliminación, victoria | P1 devuelve estados, ganador y recorta acciones/rutas | No se añade presentación visual de eliminación o marcador; no se implementa una victoria por equipo fuera de las condiciones P1 existentes. |
| Rutas | P2 valida y enruta caminos aportados | No crea desplazamientos por acción ni asegura encuentro físico entre participantes/materiales. |

Las referencias pedagógicas permanecen en `tests/` como evaluación independiente. Los casos de prueba instancian muestras explícitas, no demuestran una representación completa ni la corrección de los datos todavía no determinables. Ninguna de estas comprobaciones sustituye una futura prueba visual integral de Studio 3D ni certifica persistencia en NAS.
