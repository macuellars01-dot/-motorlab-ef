#!/bin/sh
set -eu
target=${1:?Indica la base independiente del simulacro}
case "$target" in *[!0-9_restore]*) exit 1;; esac
printf '%s\n' "$target" | grep -Eq '^restore_[0-9]{14}_[0-9]+$' || exit 1
docker compose exec -T -e PGDATABASE="$target" -e PGOPTIONS="-c default_transaction_read_only=on" app python -B - <<'PY'
import os
import sys
import psycopg
from server import ROOT, sync, validate
from migrate import check_references, catalog_ids, equivalent

try:
    with psycopg.connect() as db:
        name, mode = db.execute("SELECT current_database(), current_setting('transaction_read_only')").fetchone()
        if name != os.environ["PGDATABASE"] or mode != "on":
            raise ValueError
        inconsistent = db.execute("""
            SELECT count(*) FROM records WHERE body->>'type' IS DISTINCT FROM kind
              OR body->>'id' IS DISTINCT FROM id OR rev < 1
        """).fetchone()[0]
        if inconsistent:
            raise ValueError
    snapshot = sync([])
    rows = snapshot["items"]
    for row in rows:
        if not equivalent(dict(validate(row), version=row["version"]), row):
            raise ValueError
    check_references(rows, [], catalog_ids(ROOT / "data"))
except Exception:
    sys.exit("Restauración incompatible. Revisa registros y referencias antes de continuar.")
print("Lectura y referencias verificadas", len(rows))
PY
