# MASTER_PLAN.md — LUDOMUNDO 2.0

Rama de desarrollo: `ludomundo-antigravity-desarrollo` (base `fa25da5`, sin modificar ramas originales ni producción/NAS).

Contrato de referencia: `SPEC.md`, `AGENTS.md`, `PLAN.md`, `STATUS.md`, `docs/ACEPTACION.md`.

## Fases y criterios de aceptación

### FASE 1. Estabilización
- [x] Verificar integridad de ramas (`fix/studio-animation-channels` incluye `feature/ludo-studio-3d`, `ludomundo-2-final`, `main`, `ludo-ia-v1`, `ludomundo-2-studio`).
- [x] Identificar herramientas instaladas en el Mac (Python 3.13, Chrome, Safari, Firefox, GitHub Desktop; sin `node`, `npm`, `brew`, `docker`, `ffmpeg`, `espeak-ng`).
- [x] Localizar y corregir causa exacta del fallo de Playwright en `fa25da5` (`tests/studio-smoke.cjs:167` esperaba `/solapado/` tras el cambio de mensaje de canal en `studio-editor.js:981`).
- [x] Distinguir error de entorno macOS APFS en `backend/test_private_media.py` sin debilitar la comprobación en Linux.
- [ ] Re-ejecutar Playwright/JS en GitHub Actions (pendiente de push autorizado o instalación de `node` en el Mac).

### FASE 2. Recuperación y mejora de LUDO VÍDEO IA (Prioridad #1)
- [x] Explicar y corregir por qué LUDO Vídeo IA podía no aparecer (`index.html` cadena anidada de 4 `onload` desacoplada a carga directa tras `app.js`, caché `sw.js` `v29-video-ia` y requisito `compose.video-ai.yaml` documentado).
- [x] Ampliar reconocimiento seguro de enlaces: YouTube/Shorts (`/watch/`), Facebook (`/videos/<slug>/<id>`, `/share/p/`, `/share/`, `mobile.facebook.com`, `fb.me`, `watch/live`, `permalink.php`, `story.php`), Instagram/Reels (`/<user>/reel/`), TikTok (`/v/<id>`).
- [x] Mejorar `backend/media_engine.py`: selector de formato con DASH+audio (`--ffmpeg-location`, `--merge-output-format mp4`), soporte seguro de contenedores convertidos a MP4 verificado, errores categorizados en español sin filtrar stderr/credenciales.
- [x] Mejorar `backend/video_ai.py`: tolerancia controlada de `clean_game` (listas → texto, campos opcionales vacíos marcados para revisión sin inventar hechos), soporte de `scarf`/`panuelo`, miniatura en fotograma representativo (15 %, máx 1 s, con fallback a 0 s), diagnóstico explícito si `LUDO_SOCIAL_AUTO` está desactivado.
- [x] Mejorar `video-ai.js`: botón directo para subir MP4 manualmente cuando falla un enlace social conservando URL/alumnado, `panuelo` en materiales y vista previa SVG, pista de `https://`, normalización de barra final en `cfg.url`.
- [x] Pruebas unitarias ampliadas en `backend/test_video_ai.py` (sin llamadas reales ni gasto).

### FASE 3. Conservación de la ludoteca
- [x] Conciliar los recuentos históricos del catálogo (`data/games.json` base: 2477; `full_catalog(data)`: **2724** únicos; `14e6168`: 40 ausentes todos `needsReview=True`; `39282d5`: 245 ausentes todos `needsReview=True`; ver `docs/CONCILIACION_CATALOGO.md`).
- [x] Verificar duplicados informativos sin borrar datos (`full_catalog`: 130 títulos normalizados repetidos / 306 registros conservados con sus IDs).
- [x] Confirmar reversibilidad de migraciones con inventarios SHA-256 y modo solo-adición (`backend/migrate.py`, `scripts/backup.sh`, `scripts/verify-restore.sh`).

### FASE 4. LUDO IA (Primaria + LOMLOE Extremadura)
- [x] Priorizar Gemini gratuito (`auto` → `gemini` en diagramas; GPT bloqueado salvo autorización explícita y cota verificada).
- [x] Optimizar peticiones con caché LRU acotada en memoria opt-in (`cache: true`, TTL 15 min, máx 32 entradas, SHA-256) para evitar consumo duplicado de cuota gratuita.
- [x] Alinear el prompt estructurado de sesiones/unidades con estructura LOMLOE de Primaria (objetivos motores, saberes básicos, metodología inclusiva, situaciones de aprendizaje, sin evaluación ni normativa inventada).
- [x] Conservar edición, sustitución y bloqueo de juegos (sin regresiones).

### FASE 5. Motor de animaciones LUDO Studio 3D
- [ ] Motor reutilizable y generalizable (canales independientes, mezcla suave de inclinación de tronco al combinar carrera/marcha con `arms`/`reach`/`throw`).
- [ ] Corregir y cubrir casos de *El espejo*, *El pañuelo*, *La Mudanza* (transporte coordinado de dos alumnos con picas/balón) y **pases sucesivos** (múltiples vuelos secuenciales de un balón entre participantes).
- [ ] Evaluar rig/IK/mezcla de animaciones compatible con Three.js r160 embebido (sin dependencias externas).
- [ ] Conservar diseño de gimnasio y suelo aprobados, y materiales completos (chinos, pañuelos, balones, aros, conos, cuerdas, picas, bancos, colchonetas, porterías, petos).
- [ ] Edición completa de personajes, objetos, trayectorias y acciones sin perder cambios.

### FASE 6. Validación integral y paquete Docker reversible
- [ ] Suite Python, sintaxis JS, tests de navegador (Chromium/WebKit/390/820/1440), persistencia y sincronización.
- [ ] Verificar paquete Docker instalable y reversible (`scripts/package.sh`, `compose*.yaml`).
- [ ] Documentar instalación, restauración y limitaciones reales (sin declarar probado lo no ejecutado).

## Restricciones permanentes
- No fusionar ramas originales ni modificar producción/NAS sin autorización final.
- No generar gasto ni habilitar facturación.
- No exponer credenciales, claves API ni datos privados.
- Commits pequeños, coherentes y recuperables.
