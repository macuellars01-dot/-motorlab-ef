#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
node --check video-ai.js
node tests/video-save.cjs
node --check studio-editor.js
node --check ludo-ai.js
node tests/ludo-local.cjs > /dev/null
python3 -B -m unittest discover -s tests
node tests/studio-offline.cjs
NO_CATALOG=1 node tests/studio-offline.cjs
node tests/rig-contact.mjs
