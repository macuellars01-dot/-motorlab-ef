# PROGRESS.md — Registro de avance

Rama activa: `ludomundo-antigravity-desarrollo` (creada desde `origin/fix/studio-animation-channels` @ `fa25da5`).

## Estado actual (2026-12-22)

### Completado en FASE 1
- Inspección de historial y ancestros confirmada: `fa25da5` contiene íntegramente `feature/ludo-studio-3d` (`8588cf3`), `ludomundo-2-final` (`561ab78`), `main` (`1f9cd3b`), `ludo-ia-v1` (`9518fee`) y `ludomundo-2-studio` (`d813ff4`).
- Herramientas detectadas en macOS: Python 3.13.0, Chrome, Safari, Firefox, GitHub Desktop. Ausentes: `node`, `npm`, `brew`, `docker`, `ffmpeg`, `espeak-ng`.
- Causa exacta del fallo de CI en `fa25da5` (run `50770660871`, paso 11): `studio-editor.js:981` cambió el texto de error a `'Intervalo incorrecto, acciones incompatibles en un canal o más de 60 acciones por alumno.'` y `tests/studio-smoke.cjs:167` seguía comprobando `/solapado/`. Corregido a `/incompatibles en un canal/`.
- Fallo local de entorno en `backend/test_private_media.py:74-84`: APFS en macOS fusiona `A\u030a.mp4` y `Å.mp4` en el mismo archivo; ajustado para comprobar ambigüedad de dos archivos solo cuando el sistema de archivos los distingue (Linux sigue ejecutándola íntegra).

### Pruebas ejecutadas en FASE 1
- `python3 -B -m compileall -q backend`: OK.
- `python3 -B tests/test_studio_choreography.py`: 19/19 OK.
- `python3 -B -m unittest tests/test_studio_channels.py`: 2/2 OK.
- `python3 -B -m unittest discover -s backend`: 133/134 antes del ajuste APFS (pendiente re-ejecutar tras añadir import `os` si procede).
- `python3 -B tests/test_studio_voice.py`: 3/4 OK, 1 error esperado (`espeak-ng`/`ffmpeg` ausentes en local; OK en CI Linux).
- `node --check` / Playwright: pendientes de Node.js en local o ejecución en GitHub Actions.

### Completado en FASE 2 (LUDO Vídeo IA)
- Diagnóstico de visibilidad: `video-ai.js` colgaba al final de una cadena anidada de 4 `onload` en `index.html`; desacoplado para cargar tras `app.js` con aviso de error y caché `ludomundo-final-v29-video-ia`. En servidor, los endpoints de archivado/descarga siguen exigiendo `compose.video-ai.yaml` (`LUDO_VIDEO_ARCHIVE=yes`, `LUDO_SOCIAL_AUTO=yes`).
- `backend/video_ai.py`: ampliado `social_link` (Facebook `/videos/<slug>/<id>`, `/share/p/`, `/share/`, `mobile.facebook.com`, `fb.me`, `watch/live`, `permalink.php`, `story.php`; Instagram `/<user>/reel/`; TikTok `/v/<id>`), helper `facebook_video_id`, `youtube_id` con barra final en `/watch/`, material `scarf`/`panuelo`, `clean_game(..., allow_missing=True)` en análisis (normaliza listas a texto y avisa sin inventar datos; `commit` sigue estricto), diagnóstico explícito si `LUDO_SOCIAL_AUTO != yes` y miniatura extraída al 15 % (máx 1 s) con fallback al fotograma 0.
- `backend/media_engine.py`: añadido `fb.me`, `--ffmpeg-location`, `--merge-output-format mp4`, selector de formato con DASH video+audio, conversión segura de contenedores no-`ftyp` a MP4 verificado ≤ 8 MiB y `classify_download_error()` con mensajes categorizados en español sin filtrar stderr ni credenciales.
- `video-ai.js`: añadidos `mobile.facebook.com`, `fb.me`, aviso `https://`, normalización de barra final en `cfg.url`, botón «Subir MP4 manualmente» al fallar enlaces sociales, material y símbolo `panuelo`.
- `backend/test_video_ai.py`: 4 nuevos tests unitarios (enlaces ampliados, `clean_game`, `panuelo` + `LUDO_SOCIAL_AUTO=no`, clasificación de errores).
- Verificación: `compileall backend` OK, `backend` **138/138 OK**, `test_studio_choreography.py` **19/19 OK**, `test_studio_channels.py` **2/2 OK**. Pendiente `node --check video-ai.js` y pruebas reales con FFmpeg/yt-dlp/Gemini en CI o NAS autorizado.

### Completado en FASE 3 (Conciliación de ludoteca)
- Documentado en `docs/CONCILIACION_CATALOGO.md` (solo lectura, cero borrados): `data/games.json` base **2477**, `full_catalog(data)` **2724** IDs únicos (75 JSON, 1157 `needsReview`), `14e6168` 40 ausentes (todos `needsReview`), `39282d5` 245 ausentes (todos `needsReview`). Duplicados de título normalizado detectados e intactos: 130 títulos / 306 entradas.
- Confirmada la diferencia histórica de 2876 en Alpha (2724 equivalentes + 152 altas privadas fuera de Git, preservadas por `migrate.py`).

### Completado en FASE 4 (LUDO IA)
- `backend/ludo_ai.py`: añadida caché LRU acotada opt-in (`cache: true`, máx 32 entradas, TTL 15 min, `cacheHit: true`) para evitar gasto duplicado de cuota gratuita de Gemini, sin afectar pruebas existentes.
- Añadida orientación estructural LOMLOE de Educación Primaria al prompt de planificación estructurada (sin citar decretos/artículos no verificados ni añadir evaluación/calificaciones).
- `backend/test_ludo_ai.py`: nuevo test `test_opt_in_response_cache_saves_quota`.

### Completado en FASE 5 (LUDO Studio 3D)
- `backend/ludo_ai.py`, `backend/server.py`, `backend/video_ai.py`, `studio-editor.js`, `sw.js` (`v30-studio-engine`):
  - Nuevo material **`peto`** (2D + 3D + validación IA/servidor + `carryKinds`).
  - Geometría 3D mejorada de **`panuelo`** (dos pliegues + nudo ligero y agrupable por batching).
  - **`passSequence`** (1–20 pases sucesivos ordenados y no solapados por balón; retención en receptor entre vuelos; retrocompatible con `passLink`).
  - **`coPlayer`** en `carryCues`/`transports` (transporte compartido entre dos alumnos en el punto medio de ambas manos con mezcla suave; validación estricta en backend y cliente).
  - Mezcla aditiva de inclinación de tronco/cabeza en `arms`/`reach_*` cuando coinciden con marcha/carrera y corrección multicanal en `posePassParticipants`.
- Evaluación rig/IK: se mantiene el rig procedimental Three.js r160 (cero descargas externas, batching eficiente, seeking determinista) ampliado con `coPlayer`, `passSequence` y canales aditivos en lugar de importar GLB/IK pesados que degradarían iPad Safari.
- `tests/test_studio_channels.py`: añadido `test_pass_sequence_shared_carry_and_peto` (incluye validación real de `server.validate_scene`).

### Completado en FASE 6 (Empaquetado y verificación final local)
- `python3 -B -m compileall -q backend`: **OK**.
- `python3 -B -m unittest discover -s backend`: **139/139 OK**.
- `python3 -B tests/test_studio_choreography.py`: **19/19 OK**.
- `python3 -B -m unittest tests/test_studio_channels.py`: **3/3 OK** (incluye `server.validate_scene` real con `passSequence`, `coPlayer` y `peto`).
- `sh scripts/package.sh /tmp/ludo-pkg-verify` sobre commit `5a27d6c`: **OK** — `ludomundo-integracion-5a27d6c.zip` (1,9 MB), `catalog-review.py` OK, `unzip -tq` sin errores, SHA-256 `496a5d92d9382bbf100d0187691fee10d15ea0f89f704685b8f511551d48fe0d`.

### Pendiente real (requiere autorización o entorno externo)
1. **Sintaxis JS (`node --check`) y Playwright (Chromium/WebKit, 390/820/1440 px)** + `test_studio_voice.py` (`espeak-ng`/`ffmpeg`): este Mac no tiene `node`, `npm`, `brew`, `docker`, `ffmpeg` ni `espeak-ng`. Opción más rápida y sin instalar nada en el Mac: autorizar push de `ludomundo-antigravity-desarrollo` (y añadirla al trigger de `.github/workflows/ludo-studio-3d.yml` / `workflow_dispatch`) para validar en GitHub Actions; alternativa local: autorizar instalación agrupada (`node` + `playwright` + `ffmpeg` + `espeak-ng`).
2. **Pruebas reales en NAS UGREEN / Safari / iPhone / iPad**: comprobar recuperación de enlaces reales de Facebook/Instagram/TikTok/YouTube con `compose.video-ai.yaml`, carga sostenida, calidad pedagógica con Gemini gratuito real y conciliación privada con `Comparar-RC45.html` antes de autorizar despliegue definitivo.
3. **Siguiente iteración opcional de Studio 3D**: controles de interfaz en el inspector para editar visualmente `passSequence` y `coPlayer` (hoy validados, persistidos y animados en motor + API/IA).
