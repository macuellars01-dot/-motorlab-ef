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
- [x] Mezcla aditiva de tronco/inclinación al combinar `walk`/`run` con `arms`/`reach_left`/`reach_right` (sin sobrescribir la inclinación de carrera) y corrección multicanal en `posePassParticipants`.
- [x] Soporte reutilizable de **`passSequence`** (1–20 pases sucesivos ordenados y no solapados en `balon`, con retención en receptor entre vuelos) validado en `ludo_ai.py`, `server.py` y `studio-editor.js`, manteniendo compatibilidad con `passLink`.
- [x] Soporte reutilizable de **`coPlayer`** (transporte compartido entre dos alumnos, p. ej. *La Mudanza*) en `carryCues`/`transports`, posicionado en el punto medio de ambas manos con mezcla suave de recogida/suelta.
- [x] Geometría 3D mejorada de `panuelo` (doble capa plegada + nudo) y nuevo material **`peto`** (chaleco deportivo) en Studio, `ludo_ai.py`, `server.py`, `video_ai.py` y caché `sw.js` `v30-studio-engine`.
- [x] Evaluación rig/IK/mezcla documentada: se mantiene el rig procedimental Three.js r160 embebido (batching ≥ 500 piezas, búsqueda determinista, cero GLB externos, contacto analítico de pies) ampliado con acoplamiento de manos `coPlayer`, `passSequence` y mezcla de canales.
- [x] Diseño aprobado de gimnasio y suelo intactos.
- [ ] Validación visual/WebGL en Chromium, WebKit, iPhone e iPad (pendiente de Node/Playwright o CI).

### FASE 6. Validación integral y paquete Docker reversible
- [x] Suite Python completa local: `backend` 139/139, `test_studio_choreography.py` 19/19, `test_studio_channels.py` 3/3 (incluye `server.validate_scene` real).
- [x] Verificación de `scripts/package.sh` (ZIP limpio + `catalog-review.py` + `unzip -tq` + SHA-256) fuera del repositorio.
- [ ] Sintaxis JS (`node --check`), `tests/participation.cjs`, Playwright Chromium/WebKit (390/820/1440 px) y `test_studio_voice.py` con `espeak-ng`/`ffmpeg` (pendientes de instalar Node/FFmpeg o ejecutar GitHub Actions).
- [ ] Pruebas reales en NAS/iPhone/iPad (solo tras autorización final).

## Restricciones permanentes
- No fusionar ramas originales ni modificar producción/NAS sin autorización final.
- No generar gasto ni habilitar facturación.
- No exponer credenciales, claves API ni datos privados.
- Commits pequeños, coherentes y recuperables.
