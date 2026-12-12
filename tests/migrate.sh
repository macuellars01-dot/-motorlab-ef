#!/bin/sh
set -eu
id="fixture-$(date +%s)-$$"
snapshot(){
 printf '{"items":[{"type":"game","id":"%s","data":{"id":"%s","manual":true,"title":"%s","description":"Prueba","videoUrl":"https://example.org/video","updatedAt":"2026-01-01T00:00:00.000Z"},"deleted":false,"updatedAt":"2026-01-01T00:00:00.000Z"}]}' "$id" "$id" "$1"
}
migrate(){
 docker compose exec -T app python -B migrate.py "$@"
}
snapshot EF | migrate | grep '"new": 1'
snapshot EF | migrate --apply | grep '"new": 1'
snapshot EF | migrate --apply | grep '"new": 0'
if snapshot VARIANTE | migrate --apply; then exit 1; fi
snapshot EF | migrate | grep '"new": 0'
