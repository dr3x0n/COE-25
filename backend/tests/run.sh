#!/usr/bin/env bash
# Starts a throwaway PostgreSQL, loads the schema and runs the tests. Needs PostgreSQL 15+, pytest, pyjwt[crypto].
# Run from the backend folder, as a normal (non-root) user: bash tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BIN="${PG_BIN:-$(pg_config --bindir)}"
DIR="$(mktemp -d)"
trap '"$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$BIN/initdb" -D "$DIR/data" -U postgres --auth=trust >/dev/null
"$BIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
export PGHOST="$DIR" PGUSER=postgres PGDATABASE=postgres
for f in tests/supabase_stub.sql supabase/0[1-7]_*.sql; do psql -X -q -v ON_ERROR_STOP=1 -f "$f"; done
python3 -m pytest -q -p no:cacheprovider tests