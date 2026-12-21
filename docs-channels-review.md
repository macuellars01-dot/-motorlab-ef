# Candidato experimental · canales de animación Studio
Base: feature/ludo-studio-3d, 8588cf377e726a53eb0c36bee93416968068479a.

## Diagnóstico confirmado por lectura del código
- ludo_ai.py rechazaba cualquier solapamiento por personaje y más de 20 acciones individuales.
- server.py y studio-editor.js reproducían esa restricción al guardar, sincronizar y editar.
- posePupil elegía una sola acción activa por personaje.
- El material pañuelo no existía como tipo propio en el formato de representación.

Se modifica la validación en los tres puntos, sin migrar ni borrar datos: hasta 60 acciones por alumno y 1800 por propuesta, con canales (desplazamiento, orientación, brazos, piernas, tronco, interacción), y se mantienen los controles sobre referencias, límites y exclusividad de transporte. La superposición de marcha/carrera con brazos y orientación se admite. El reparador elimina duplicados y corta intervalos de marcha/carrera alrededor de gestos de cuerpo entero; no cambia el momento de recogida ni hace nuevas solicitudes a Gemini. La elección auto de proveedor para diagramas se convierte en Gemini; GPT solo con selección explícita. Los registros de otros juegos quedan protegidos de cambios de identificador al guardar. Se incorpora scarf/panuelo en la propuesta, editor y persistencia y se incrementa la versión de caché.

## Evidencia local
- 19 pruebas existentes de coreografía pasan.
- 2 pruebas añadidas pasan (incluyen cinco subcasos de catálogo, con fichas originales recuperadas de GitHub y respuestas de proveedor simuladas, límites y rechazo detallado).
- 7 pruebas Node de participación pasan; sintaxis JS y Python comprobada.
- Suite backend parcial: 134 ejecutadas, 2 errores por ausencia de catálogo completo en copia local, 2 omitidas, restantes 130 pasan; no es una suite completa aprobada.
- Se actualiza una expectativa obsoleta de test_ludo_ai: la versión base ya elimina responseJsonSchema para Gemini y aplica validación local, como verifica test_studio_choreography.
- No se pudo arrancar Chromium local: /usr/lib/chromium/chromium no existe. Se incorporó una regresión Playwright a CI, no certificada localmente.
- Ninguna petición a proveedores reales ni acceso, copia o cambio en NAS.

## Límites / puertas de despliegue
No se ha recuperado la respuesta concreta fallida desde el NAS. No se garantiza que la reparación pueda recuperar todas las propuestas inválidas. Casos irreparables se rechazan. El movimiento de la trayectoria durante el gesto de recogida aún puede requerir fases de desplazamiento con pausas y revisión de contacto pies/suelo. El modelo de pañuelo es geométrico, no tela simulada. La fluidez y el seguimiento de objetos requieren revisar la grabación. El formato actual admite un vuelo por balón; el caso de 10 pases demuestra el primero, no la secuencia completa. La Mudanza de balones usa dos picas entre dos alumnos; el caso simulado demuestra movimiento concurrente, pero aún no representa una unión física de dos personas a un solo balón. No certificar la generación real, la sincronización PostgreSQL, el editor ni reproducción 3D hasta que se ejecuten las pruebas correspondientes y se verifique en NAS con copia previa y autorización de despliegue.
