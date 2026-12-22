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

### Siguiente paso
- Ejecutar tests Python tras el ajuste de `test_private_media.py` y realizar commit de FASE 1.
- Iniciar implementación de **FASE 2 (LUDO Vídeo IA)**: `index.html`, `backend/video_ai.py`, `backend/media_engine.py`, `video-ai.js`, `backend/test_video_ai.py`.
