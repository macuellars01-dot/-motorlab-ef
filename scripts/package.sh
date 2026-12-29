#!/bin/sh
set -eu
umask 077
git diff --quiet HEAD -- || { echo 'Guarda primero los cambios versionados.'; exit 1; }
folder=${1:?Indica un directorio de salida privado}
mkdir -p "$folder"
out="$folder/ludomundo-integracion-$(git rev-parse --short HEAD).zip"
test ! -e "$out"
git archive --format=zip --prefix=ludomundo/ -o "$out" HEAD -- \
 .dockerignore .env.example compose.yaml compose.media.yaml compose.video-ai.yaml backend/Dockerfile.final backend/private_media.py backend/studio_catalog.py backend/diagram_contract.py backend/engine_primitives.py backend/local_generator.py \
 backend/compare_sources.py backend/server.py backend/healthcheck.py backend/providers.py backend/studio_voice.py backend/ludo_ai.py backend/video_ai.py backend/media_engine.py backend/game_search.py \
 backend/pedagogical.py backend/pedagogical_state.py backend/pedagogical_space.py backend/pedagogical_materials.py backend/pedagogical_sequence.py backend/pedagogical_persistence.py \
 backend/proposal_validation.py backend/catalog_bridge.py backend/http_guard.py backend/mcp_catalog.py backend/requirements-mcp.txt backend/migrate.py backend/media_audit.py \
 Revisar-medios.html index.html manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png \
 ludomundo-icon.jpg catalog-studio.json catalog-client.js studio-engine-adapter.js 'studio-engine/*.js' studio-realistic.js gltf-loader-r160.js gltf-buffer-utils-r160.js styles.css studio-theme.css app.js studio-editor.js three-r160.module.js \
 realistic-engine-v08/assets/teen-rigged-lod.glb \
 recovery.js participation.js studio-local-planner.js video-card.js video-poster.js ludo-ai.js video-ai.js sw.js 'data/*.json' \
 scripts/actualizar-studio3d-prueba.py scripts/instalar.sh scripts/prepare.sh scripts/preflight.sh scripts/inventory.sql scripts/export-motorlab.sql scripts/original-db.sh scripts/verify-original.sh scripts/original-media.py scripts/media-backup.py scripts/media-backup.sh scripts/combine-media.sh scripts/backup.sh scripts/verify-restore.sh scripts/check-restored.sh \
 docs/INICIO.md docs/INSTALACION.md docs/ORIGINALES.md docs/USO.md docs/IA.md docs/PRUEBAS.md docs/ACEPTACION.md docs/CONCILIACION_CATALOGO.md docs/COORDINACION.md SPEC.md PLAN.md STATUS.md MASTER_PLAN.md PROGRESS.md
python3 -B scripts/catalog-review.py "$out"
unzip -tq "$out"
sha256sum "$out" > "$out.sha256"
echo "$out"
