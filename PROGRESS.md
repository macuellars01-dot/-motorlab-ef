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

### Validación local suplementaria (2026-12-22, sin instalar dependencias)
- **Revisión de credenciales/datos privados**: 252 archivos versionados revisados; sin claves API, tokens, contraseñas reales ni claves privadas. `.env.example` y `.env.beta.example` solo contienen placeholders; `data/x` y `sources/x` están vacíos. Los `.DS_Store` locales no versionados se conservaron sin incluirlos en commits.
- **Rama/destino y push**: `ludomundo-antigravity-desarrollo` contiene `e6ff78a`, los 6 commits de Antigravity y los commits de validación (`252b4be`, `cabcc6e`, `9eddec9`, `72c49d6`). Repositorio destino `macuellars01-dot/-motorlab-ef` verificado como público. Tras iniciar sesión en GitHub Desktop con autorización del usuario, `git push -u origin ludomundo-antigravity-desarrollo` publicó la rama sin force; `origin` confirmado en `72c49d62efb387c3ff1e89f872f470b9c359ff1f`.
- **JavaScript** (runtime Node v24.24.0 y Playwright 1.57.0 ya presentes en el equipo): `node --check` **OK** en los 11 JS raíz y los 28 `tests/*.cjs`; `node --test tests/participation.cjs` **7/7 OK**.
- **Playwright/Chromium** (Google Chrome 159 del sistema; WebKit no disponible localmente): `studio-channels.cjs`, `studio-auto.cjs`, `studio-3d-preview.cjs`, `studio-class-preview.cjs` y `studio-smoke.cjs` (variante local solo Chromium) **OK**. Añadida comprobación de 390/820/1440 px en 7 vistas sin desbordamiento horizontal (`9eddec9`). `studio-3d-preview` usó un WAV temporal y wrapper local de `ffprobe` con `imageio_ffmpeg` porque el `ffprobe` de CapCut falla con SIGILL en este Mac; no sustituye la validación CI.
- **Error real corregido**: en Chrome 159 macOS `MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42001f,mp4a.40.2')` devuelve `true`, pero el codificador falla con `EncodingError: Encoder initialization failed`. `studio-editor.js` reintenta ahora con el siguiente formato soportado (WebM VP8/Opus), conservando audio y descarga (`cabcc6e`).
- **Voz y Docker (local)**: `tests/test_studio_voice.py` 3/4 en este Mac (falta `espeak-ng`/`ffmpeg`); voz real, WebKit, empaquetado y Docker quedaron cubiertos y superados en GitHub Actions (abajo).
- **CI preparada y ejecutada**: workflows `ludo-studio-3d.yml`, `studio-checks.yml` y `studio-install-package.yml` ampliados para esta rama (`252b4be`); ejecutados en `72c49d6` junto con `studio-path-tests.yml`.

### Validación en GitHub Actions (2026-12-22, commit `72c49d6`)
- Las 4 ejecuciones disparadas por el push terminaron en **Success**:
  - **Studio checks** (run `51185580159`, 16 s): `node --check` de los JS, `node --test tests/participation.cjs`, `compileall backend` y `unittest discover -s backend` con Python 3.12.
  - **Studio path regression** (run `51185579918`, 11 s): `backend/test_studio_paths`.
  - **LUDO Studio 3D installation package** (run `51185579928`, 58 s, artefacto `ludomundo-3d-installation-test`): `tests/test_studio_update.py`, `scripts/package.sh`, verificación SHA-256/ZIP, instalación limpia con Docker Compose, `healthcheck.py`, narración autenticada (`/api/studio/narration`), y Three.js empaquetado.
  - **LUDO Studio 3D browser** (run `51185580079`, 12m14s, artefacto `ludo-studio-3d-preview`): Node 22, coreografía/canales/backend, instalación de `espeak-ng`/`ffmpeg` y `tests/test_studio_voice.py` (incluida voz real), Playwright 1.51.1 Chromium+WebKit y `studio-channels.cjs`, `studio-auto.cjs`, `studio-3d-preview.cjs`, `studio-class-preview.cjs` y `studio-smoke.cjs` (incluida comprobación de 390/820/1440 px).
- Aviso no bloqueante en los 4 workflows: Node.js 20 deprecado en `actions/checkout@v4`, `actions/setup-node@v4` y `actions/upload-artifact@v4` (forzadas a Node 24); no afecta al resultado.
- Diferencia simulación/real: localmente se validaron Chromium y pruebas con proveedores simulados; CI cubrió WebKit, `espeak-ng` real, empaquetado y Docker. No se ejecutaron llamadas reales a proveedores externos (Gemini, descargas sociales) ni acceso al NAS.

### Completado en FASE 7 (LUDO Vídeo IA: acceso y flujo Facebook, 2026-12-23)
- **Acceso desde la interfaz principal**: comprobado en Chromium que la tarjeta «LUDO Vídeo IA» aparece en el panel de Inicio (`.studio-dashboard`) y la pestaña en `.tabs`; ambas abren `#videoAiView` y ocultan Inicio. No requirió cambios de producto.
- **Flujo funcional de enlace de Facebook**: `tests/video-ai-local.cjs` + `tests/video_ai_local_server.py` levantan un servidor local de prueba que ejecuta el flujo real de `backend/video_ai.py` (análisis, ticket, commit, archivado y detección de duplicados) con validación de `backend/server.py`, proveedor Gemini simulado, obtención simulada de Facebook, almacén de sincronización en memoria y archivo temporal. El navegador pega `https://www.facebook.com/share/r/1dVigQa3VJ/`, comprueba detección social y metadatos, revisa los 16 campos de la ficha y la vista previa SVG, guarda, confirma la ficha `video-<sha>` con `videoSource` canónico de Facebook, MP4/miniatura en `/media/.../ludo-importados`, representación de 42 objetos, filtro de fuente Facebook en la ludoteca, persistencia tras recarga y reutilización del mismo enlace sin nuevas llamadas a proveedor ni descarga. Resultado local: **OK**.
- **Ajustes relacionados**: `tests/video-ai.cjs` seleccionaba cualquier `input[type=checkbox]` del diálogo de revisión; el selector quedaba ambiguo por la casilla de animación 3D automática. Corregido para marcar la aprobación docente por nombre accesible y añadida la comprobación de la tarjeta de Inicio. `backend/test_video_ai.py` amplía el caso Facebook automático con URL canónica de `videoSource`, origen «Facebook · Vídeo autorizado», vínculo con la representación y reutilización del duplicado sin volver a llamar al proveedor.
- **Verificación local**: `python3 -B -m unittest discover -s backend` **139/139 OK**; `node --check` OK en JS raíz y pruebas afectadas; `tests/video-ai-local.cjs` **OK**; `tests/video-ai.cjs` existente **OK** contra el servidor local con proveedor simulado.
- **Diferencia simulación/real**: la prueba local simula Gemini, la obtención de Facebook, la base de datos (almacén en memoria) y no usa Docker, PostgreSQL real, cuota de pago, yt-dlp real ni el NAS. La prueba con enlaces y proveedores reales queda para el paquete aislado en el NAS.
- **Paquete para prueba aislada**: generado desde el commit `f84771f` en `/tmp/ludo-pkg-video-ai/ludomundo-integracion-f84771f.zip` (1,9 MB). `scripts/package.sh`, `catalog-review.py`, `unzip -tq` y SHA-256 **OK**. Incluye `compose.video-ai.yaml`, `video-ai.js`, `index.html`, `backend/video_ai.py` y `PROGRESS.md`; no contiene `.env` ni `.DS_Store`. SHA-256: `9353573032a31803ee171a4a4862c09c5f36218cd0d94c7a20036e839ce1303a`. No se ha copiado ni ejecutado en el NAS.

### Pendiente real (requiere autorización o entorno externo)
1. **Pruebas reales en NAS UGREEN / Safari / iPhone / iPad**: comprobar recuperación de enlaces reales de Facebook/Instagram/TikTok/YouTube con `compose.video-ai.yaml`, carga sostenida, calidad pedagógica con Gemini gratuito real y conciliación privada con `Comparar-RC45.html` antes de autorizar despliegue definitivo.
2. **Siguiente iteración opcional de Studio 3D**: controles de interfaz en el inspector para editar visualmente `passSequence` y `coPlayer` (hoy validados, persistidos y animados en motor + API/IA).

### Completado en FASE 8 (resiliencia Gemini, caché temporal y prueba real controlada, 2026-12-23)
- **Proveedor (`backend/providers.py`)**: `GEMINI_FALLBACK_MODELS` (por defecto `gemini-3.1-flash-lite,gemini-2.5-flash-lite,gemini-3.5-flash-lite,gemini-3.8-flash`), máximo 4 intentos totales con espera 2/4/6 s y cambio de modelo tras 2 intentos del actual, sin fallback ante HTTP 429/400 ni uso de GPT. La cuota local se reserva en cada llamada real. Métricas añadidas con migración no destructiva `ALTER TABLE ... ADD COLUMN IF NOT EXISTS completed/provider_errors`; `/api/usage` y el panel «Consultar consumo» separan solicitudes realizadas, análisis completados y errores del proveedor.
- **Caché temporal (`backend/video_ai.py`)**: caché persistente privada por enlace normalizado y por SHA-256, TTL 2 h, máximo 3 MP4/24 MiB, verificación de integridad, recuperación de `PENDING` tras reinicio y borrado al guardar. `compose.video-ai.yaml` monta `${LUDO_VIDEO_CACHE_DIR}` en `/srv/video-cache` fuera de `/srv/media`, con `create_host_path: false`.
- **Pruebas locales**: `python3 -B -m unittest discover -s backend` **145/145 OK**; `tests.test_studio_channels` y `tests.test_studio_choreography` **22/22 OK**; `node --check` **OK** en todos los JS raíz y `tests/*.cjs` (Node v24.24.0). Las pruebas de voz local (`tests/test_studio_voice.py`) siguen fallando en este Mac por ausencia de `espeak-ng`/`ffmpeg`, ya cubierto en CI Linux.
- **Despliegue exclusivo en experimental**: commit `8b061e8` publicado en `ludomundo-antigravity-desarrollo`. Instancia `ludomundo-video-prueba` actualizada en `/volume1/docker/ludomundo-video-prueba/ludomundo`, con respaldo previo en `/volume1/docker/ludomundo-video-prueba/respaldos/codigo-20261223-143126`. Caché privada `/volume1/docker/ludomundo-video-prueba/cache/video` propiedad `65534:65534` modo `700`; `.env` con `GEMINI_DAILY_REQUESTS=10`, fallbacks y `LUDO_VIDEO_CACHE_DIR`, conservando `GEMINI_MODEL=gemini-3.6-flash`, `GEMINI_UNBILLED_PROJECT=yes`, `LUDO_SOCIAL_AUTO=yes`, OpenAI/GPT desactivados. Contenedor experimental `healthy`, HTTPS 8448 responde 200.
- **Prueba funcional real controlada** con `https://www.facebook.com/share/r/1ARhU4agPZ/` (estudiantes 24, inicio 0, fin 60): yt-dlp real descargó el vídeo (1 885 618 bytes, SHA-256 `fd8ea511...`) y lo dejó en caché; Gemini devolvió dos HTTP 503 `UNAVAILABLE` en `gemini-3.6-flash` y completó en `gemini-3.1-flash-lite` con 1 análisis (`title=Conejos en la Cueva`, 28 objetos de escena, plan `relay`/4 aros/4 carriles, `providerUsed=gemini`, `localVideo=true`).
- **Persistencia verificada tras el commit**: ficha `video-fd8ea5113b5f080a4d237d59b814d27dac8936db125b5a3f79ff9efca47b71e5` con `videoUrl` y póster locales, `videoSource` canónico de Facebook y `needsReview=true`; representación `studio:video-fd8ea...-studio` con `gameId` y 28 objetos; archivos MP4 (2 028 305 bytes, cabecera `ftypisom`) y JPEG (11 130 bytes, `ffd8fffe`) legibles en `videos/ludo-importados` e `images/ludo-importados`; caché vacía tras guardar. Biblioteca: **363 juegos visibles** (362 previos + 1 nuevo), 9 sesiones, 1 unidad, 7 representaciones Studio.
- **Cuota y métricas reales**: fila `2026-12-23|4|2662|732|1|2`; `/api/usage` devuelve `geminiAttempts=4`, `geminiLimit=10`, `geminiCompleted=1`, `geminiProviderErrors=2`, `geminiTokens=3394`, sin coste (`accountedMicroEUR=0`). No se limpió ni reinició ninguna cuota.
- **Producción intacta**: `ludomundo-final-app-1` ID `41ba4bf3...` running restarts=3 y `ludomundo-final-db-1` ID `f6fc4837...` healthy restarts=0, sin cambios en esta fase. Limitación: la prueba real cubrió un único enlace de Facebook con proveedor gratuito; no se han probado aún reproducción en Safari/iPad físicos ni los demás modelos de fallback.

### FASE 9 (2026-12-24) Miniatura de la biblioteca para vídeos importados
- **Causa raíz**: `renderGames()` llama a `hydrateVideoThumbnail()` antes de insertar la tarjeta en el documento. Con `loading="lazy"` el `<img>` aún no ha empezado a cargar y tiene `complete === true` y `naturalWidth === 0`; el código anterior lo interpretaba como error, sustituía el póster por el marcador «Pulsa para reproducir» y para rutas anidadas `/media/videos/ludo-importados/<sha>.mp4` el respaldo `localThumbnail()` no aplicaba. Además, si el póster fallaba por 401 antes de que `/api/sync` concediera la cookie `__Host-LudoMedia`, no se reintentaba.
- **Corrección**: `video-poster.js` ya no trata como fallo una imagen diferida mientras la tarjeta es un fragmento desconectado; reintenta el póster privado (mismos orígenes `/media/images/...`) con esperas acotadas y de forma inmediata al recibir el evento `ludomundo:media-ready`, que `app.js` emite tras validar la respuesta de `/api/sync`. Se conserva el respaldo ligero para miniaturas de vídeos sin póster y no se solicitan MP4 para dibujar tarjetas.
- **Pruebas**: `python3 -B -m unittest discover -s backend` **145/145 OK**; `node --check` OK en `video-poster.js`, `app.js`, `tests/video-poster-retry.cjs` y `tests/video-ai-local.cjs`; `tests/video-poster-retry.cjs` **OK** (401 inicial → evento autenticado → póster visible); `tests/video-ai-local.cjs` **OK** incluyendo comprobación visual de la miniatura cargada (`naturalWidth > 0`) en la tarjeta de biblioteca tras importar y recargar.
- **Pendiente**: desplegar en la instancia experimental del 8448 y comprobar visualmente la miniatura real de «Conejos en la Cueva»; el acceso SSH a la instancia no está disponible en este momento (puerto 22 rechazado) y no se modifica producción.
