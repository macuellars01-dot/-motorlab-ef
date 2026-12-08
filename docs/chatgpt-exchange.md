# Intercambio ChatGPT — LUDOMUNDO
Exportar el catálogo actualizado desde las herramientas de datos y adjuntarlo a ChatGPT. No incluir credenciales ni datos de alumnos.
## Juegos
Formato ludomundo-games-import-v1, array games. Campos title, description, age, material, space, intensity, source, groupings, objectives, needsReview. No inventar IDs; el importador los asigna. Distinguir creación IA de fuente web real. Revisar antes de confirmar.
## Sesiones y unidades
Formato ludomundo-chat-import-v1, arrays units y sessions. Usar IDs existentes de juegos y unidades. Sesiones con name y games (id, minutes, phase, grouping, note). Usar el importador existente.
## Diagramas
Formato ludomundo-diagram-v1. gameId existente e items de hasta 100 elementos. kind blue/red/cone, x 15..585, y 15..345, tx y ty opcionales conjuntamente y dentro de los mismos límites. Ejemplo estructural (sustituir ID por uno real):
```json
{"format":"ludomundo-diagram-v1","gameId":"ID_REAL","items":[{"kind":"blue","x":60,"y":100,"tx":500,"ty":100},{"kind":"cone","x":530,"y":100}]}
```
Importar en el editor gráfico, revisar y guardar. Actualmente persistencia local.
## Límites
Intercambio manual por archivos; no equivale a conexión directa MCP. No hay acceso automático al catálogo vivo desde ChatGPT. Pruebas y despliegue pendientes.
