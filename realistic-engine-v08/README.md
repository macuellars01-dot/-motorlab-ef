# LUDOMUNDO · Motor de acciones experimental V0.8
**No es una actualización del NAS.** Es una base independiente para validar personajes realistas,
interacciones y generación declarativa. No sustituir los contenedores actuales por este paquete.

## Qué es ejecutable
- Modelo 3D del prototipo Las 4 Esquinas (mismo personaje adolescente, dos camisetas). El archivo GLB se incluye para poder reproducir el resultado sin descargarlo de nuevo.
- Muestreo de ciclo original de marcha/carrera, mezcla por cuaterniones, orientación, cinemática inversa de dos articulaciones y objetivos de contacto.
- Escena Rondo: parámetros de círculo, número de participantes, enlaces de manos y pases en scene.json.
- Formación defensiva que gira suavemente siguiendo el balón, con pasos alternados y desfase individual; objetivos comunes de muñeca, aproximación de contacto (no dedos articulados).
- Balón rodante, orientación de la rotación por desplazamiento, pases con objetivo aproximado de golpeo.
- 38 preajustes de materiales con tamaños y puntos de contacto, generados con 11 familias de geometría básica. Los objetos son esquemáticos y los parámetros de física son intención de simulación, no física ya implementada.
- Planificador de canales en timeline.py: admite eventos en paralelo y rechaza conflictos en el mismo recurso. Es independiente del renderer; todavía no está conectado al editor o a Gemini.

## Cambios V0.8: reparto y expresiones suaves
- `characters.py`: ocho identidades de prueba, cuatro siluetas de peinado recogido (coleta alta, moño, trenza y coleta lateral) con mallas nuevas ligadas al hueso Head, coronilla adaptada y dos deformaciones faciales locales animables: Serenidad y Concentración.
- Los perfiles y colores de V0.7 se conservan; las variantes son transformaciones del mismo modelo base, no ocho modelos anatómicos independientes. El cabello añadido sigue la cabeza, pero no tiene simulación física; ojos y labios siguen formando parte de la textura original. No hay un rig facial completo ni mirada ocular independiente.
- El gimnasio, la planificación de pases y la solución de contacto de manos y pies se conservan. Se activan los nuevos personajes con `LUDO_CAST=1 LUDO_AVATARS=1`.
- Muestra: `LUDO_CAST=1 LUDO_AVATARS=1 LUDO_CINEMATIC=1 LUDO_CINEMATIC_DETAIL=1 LUDO_SPP=64 LUDO_SAMPLES=one LUDO_OUTPUT_DIR=./muestra blender -b -t 8 -P render.py`.
- Animación editable: sustituir `LUDO_SAMPLES=one` por `LUDO_SAMPLES=bake` (sin modo detalle para el encuadre general). Se guardan los huesos, balón, expresiones y texturas empaquetadas.
- No se ha instalado en el NAS ni probado con Gemini. Se mantiene experimental. Las pruebas no certifican realismo ni ausencia de colisiones visuales.

## Cambios V0.7: ocho perfiles de alumnado + animación editable
- `avatars.py` añade ocho perfiles reproducibles con escalas 0.955–1.045, variación localizada de tronco, anchura de cara, mandíbula y volumen/dirección de la coronilla. Altura nominal basada en un modelo de 1.65 m (1.576–1.724 m antes de la morfología craneal). No se emplean modelos faciales independientes ni expresiones articuladas.
- `LUDO_AVATARS=1` activa las variantes. Con `LUDO_CINEMATIC=1` también activa máscaras de piel y cabello que modifican el tono sin sustituir el color de equipo. En Workbench los cambios de geometría son visibles, pero no todos los shaders.
- Las manos y los pies no se remodelan. Se escala el objetivo de muñeca y tobillo según estatura; los defensores flexionan levemente más las rodillas. No se incluye detección exhaustiva de contactos entre superficies ni física de dedos.
- `LUDO_AVATARS=1 LUDO_CINEMATIC=1 LUDO_SPP=32 LUDO_SAMPLES=one LUDO_OUTPUT_DIR=./muestra blender -b -t 8 -P render.py` genera una muestra; añadir `LUDO_CINEMATIC_DETAIL=1` para acercamiento.
- `LUDO_AVATARS=1 LUDO_CINEMATIC=1 LUDO_SAMPLES=bake LUDO_OUTPUT_DIR=./animado blender -b -t 8 -P render.py` crea un archivo Blender con todos los fotogramas de la escena, texturas empaquetadas, cámara, y claves de huesos/personajes y balón. Abrir en Blender 4.3 y pulsar espacio para previsualizar. Es editable, no un MP4.
- 17 pruebas automáticas (4 perfiles, 8 movimiento, 5 locomoción). El registro de horneado documenta los objetivos de IK de los defensores a los 145 fotogramas; no valida posibles colisiones visuales.
- Sin cambios en LUDOMUNDO Final ni en el NAS. No se ha completado un render de vídeo de V0.7.

## Cambios V0.6: acabado cinematográfico opcional
- cinematic.py conserva el gimnasio V0.5 y el rig, e incorpora luces cálidas/frías, una cámara de perspectiva más baja y materiales con reflejos controlados y variaciones tonales moderadas. Se conserva el mismo modelo base; no son personajes completamente nuevos.
- En modo cinematográfico, la malla mantiene más detalle (101778 vértices frente a 48816 de la versión rápida). Sin cambios en reglas, duración, pases y locomoción.
- Muestra general: `LUDO_CINEMATIC=1 LUDO_SPP=48 LUDO_SAMPLES=one LUDO_OUTPUT_DIR=./muestra blender -b -t 8 -P render.py`.
- Muestra de detalle: añadir `LUDO_CINEMATIC_DETAIL=1`. Usa un enfoque fotográfico suave, no es la cámara didáctica predeterminada.
- Workbench y el modo realista V0.5 siguen disponibles. El modo cinematográfico es opcional; no se ha probado su rendimiento en el NAS ni el vídeo completo.
- No instalar como actualización del NAS: paquete de investigación independiente. Pruebas automáticas de movimiento y locomoción: 13 superadas.

## Cambios V0.5: acabado visual realista opcional
- realistic.py añade materiales PBR: veta longitudinal del parquet, barniz, relieve sutil, metal, cristales luminosos y luces de área que proyectan sombras suaves. Se conserva la geometría modular y el motor de movimiento.
- Cámara perspectiva y exposición ajustadas. La apariencia sigue siendo 3D estilizada, no fotografía.
- El modo anterior (Workbench) sigue siendo el predeterminado para vídeo rápido. El modo Cycles usa CPU y no necesita servicios externos. La compilación de Blender de prueba no dispone de OpenImageDenoise.
- Validar un fotograma sin renderizar el vídeo entero: desde el directorio descomprimido, ejecutar `LUDO_REALISTIC=1 LUDO_SPP=64 LUDO_SAMPLES=one LUDO_OUTPUT_DIR=./muestra blender -b -t 8 -P render.py`.
- Render de vídeo con acabado realista: `LUDO_REALISTIC=1 LUDO_SPP=16 ./render_preview.sh`, solo después de comprobar el coste. No se ha medido el rendimiento en el NAS; Cycles puede ser demasiado lento. No hay instalación automática ni cambios de datos.
- 13 pruebas de movimiento y locomoción superadas. Se conserva la escena y la lógica de contacto de V0.4; el render de vídeo de V0.5 no se ha validado.

## Cambios V0.4: gimnasio modular
- gym.py construye parquet con tablas escalonadas, líneas de pista, paredes de protección, espalderas, banco, ventanas y canasta. El encuadre se centra en el rondo; parte del equipamiento queda fuera de campo.
- El gimnasio es un escenario modular propio inspirado en el encuadre de Las 4 Esquinas, no una copia exacta del antiguo suelo liso.
- Animación, participantes, contactos, tiempos y materiales del juego V0.3 intactos. Se modifica únicamente el escenario y la cámara general.
- Render de demostración con Workbench; materiales y luz son representaciones simplificadas. No se simulan reflejos fotorealistas.

## Cambios V0.3: locomoción con apoyo y equilibrio
- Módulo independiente de locomoción (locomotion.py): trayectoria de cadena con aceleración y velocidad angular limitadas, separación nominal y variantes individuales.
- Planificador de pasos por actor: cada pie conserva su apoyo en coordenadas del suelo y se desplaza únicamente cuando la distancia o el giro lo requieren. Alternancia sin doble fase aérea.
- Orientación del pie conservada desde el esqueleto base durante el apoyo para evitar torsiones inducidas por la rodilla.
- Inclinación moderada de tronco en función del desplazamiento, ligera flexión variable de rodillas, cabeza que se orienta hacia el balón y brazo libre compensando el paso.
- Las otras interacciones, materiales y catálogo no se modifican. No incluye dedos articulados, simulación física integral ni intercepción táctica real.
- test_locomotion.py verifica 5 propiedades de la secuencia de apoyo y separación; no garantiza realismo visual ni cobertura universal.

## Cambios V0.2: agarre relajado de la cadena
- Menor separación entre defensores, variación individual de orientación y objetivos compartidos de contacto a la altura de la cadera.
- Codos flexionados hacia abajo y atrás mediante cinemática inversa de dos segmentos; se mantiene la longitud de los huesos.
- El eje distal de cada mano y su plano se estiman a partir de los vértices del modelo original, para reducir giros artificiales de las muñecas.
- Las manos siguen objetivos cercanos y variables durante el desplazamiento. No se simula el cierre individual de los dedos: las manos del modelo tienen una sola articulación.
- El video corto de revisión muestra los primeros tres pases de la escena. El script local conserva la duración completa por defecto.

## Reproducción local
Blender 4.3.2 (validado también en 4.5.6 LTS), Python 3, FFmpeg. Prueba:
```bash
python3 test_motion.py
python3 test_locomotion.py
./run-blender.sh -P test_props.py
./render_preview.sh
```
`run-blender.sh` añade `--factory-startup` y detecta Blender (`LUDO_BLENDER` o `/Applications/Blender.app`), de modo que los nodos no dependen del idioma del perfil local. Además `realistic.py`, `cinematic.py` y `characters.py` localizan los nodos por tipo (`BSDF_PRINCIPLED`, `BACKGROUND`) y `rig.py` resuelve acciones por nombre base (`walk`/`run`). El render se escribe como secuencia de imágenes y MP4, fuera del NAS. El script no modifica contenedores ni bases de datos.
El módulo render.py es un intérprete experimental especializado en esta clase de rondos; no interpreta todavía cualquier juego.

### Integración en este repositorio
Este paquete se conserva como módulo independiente y experimental en `realistic-engine-v08/`; **no sustituye** el Studio 3D (Three.js) ni el motor de medios actuales. El GLB (`assets/teen-rigged.glb`, licencia CC0 del proveedor Grab3D) se incluye para reproducir la muestra sin descargas. El `.blend` histórico (85 MB) no se versiona: se regenera con `LUDO_SAMPLES=bake` (ver arriba). Prueba reproducible sin render: `bash tests/engine-v08-smoke.sh` (audita con Blender si está disponible; en CI solo ejecuta las pruebas Python). Simulación local sin gasto de APIs ni acceso al NAS.

## Puente opcional con LUDO Studio (`ludumundo.motion.v1`)
`studio-engine-adapter.js` (en la raíz del repositorio) exporta una escena del editor Three.js a un contrato declarativo `ludumundo.motion.v1` con alumnos, materiales, transporte, dimensiones/física, acciones y línea de tiempo por canales. `studio_bridge.py` valida ese contrato contra `catalog-studio.json`, comprueba tipos, intervalos, materiales transportados y conflictos de canales sin necesitar Blender, NAS ni servicios externos. La reproducción interactiva en Studio sigue siendo exclusivamente de navegador; el render realista con Blender de este paquete es una vía opcional y separada, y su `render.py` todavía interpreta el prototipo Rondo, no cualquier escena genérica exportada por Studio. Prueba del puente: `python3 test_studio_bridge.py` o `bash ../tests/engine-v08-smoke.sh`.

## Catálogo
El archivo catalog-audit.json contiene recuentos de coincidencias de términos en los 2.091 registros del archivo de proyecto.
1.858 tienen material «No especificado». No es una medición de cobertura ni una lectura del catálogo en vivo; incluye posibles OCR duplicados. El rondo del video es una variante indicada por el docente, no las reglas literales de la ficha 1213-0049.

## Próximas capacidades
1. Biblioteca de clips reutilizables con marcha, carrera, frenada, giro en apoyo, desplazamiento lateral, salto, sentadilla, gateo, equilibrio, caídas controladas, rodar y distintas acciones deportivas; retargeting a modelos infantiles variados.
2. Agarrar, soltar, transportar, botar, lanzar, recibir, golpear, arrastrar, empujar, patear, conducción, pases, intercepción. Sincronizar el contacto del material y la pose del cuerpo, no mover los objetos de forma independiente.
3. Persecuciones, relevos, toques, oposición, colaboración, parejas, cadenas, grupos sincronizados, cambios de rol. Reservas de contactos y validación de distancia/colisión.
4. Materiales rígidos, flexibles y dinámicos, con dimensiones configurables. Física especializada para cuerda/tela/red/paracaídas, rebotes, agua y material articulado pendiente.
5. Intérprete de acciones común conectado a Gemini/JSON, validador de reglas, revisión en vista previa y render local corto en segundo plano. No instalar hasta verificar regresiones y compatibilidad en entorno de pruebas.

## Límites
- Modelo adolescente único reutilizado; falta variedad infantil realista, sexo/edad/rasgos y ropa deportiva.
- Trayectorias y secuencia de pases declaradas, la defensa sigue al balón pero no hay una IA de intercepción táctica ni física de colisiones.
- IK aproxima contacto de manos y golpeo; no simula dedos, fuerza, deformación del balón o contacto dinámico.
- Sin garantía de rendimiento en el UGREEN NAS ni de compatibilidad con el API actual.
- Ninguna afirmación de cobertura de los 1.557 juegos activos.

## Procedencia del personaje
Grab3D, Teenager, modelo GLB rigged con ciclos walk/run. Fuente: https://grab3d.com/models/characters/teen-character/
Archivo: https://grab3d.com/dl/teen-character-rigged/teen-character-rigged.glb
La ficha del proveedor indica CC0. Se conserva el modelo original descargado y el código propio de render.
