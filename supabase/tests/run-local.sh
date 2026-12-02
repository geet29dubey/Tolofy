#!/usr/bin/env bash
# Applies migrations + seed to a throwaway local Postgres and runs the RLS tests.
# With --with-db -- <cmd>, runs <cmd> against that database instead (TOLOFY_TEST_DATABASE_URL is set).
# Needs Postgres 15+ binaries (initdb, pg_ctl, psql). Does not need Docker or the Supabase CLI.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORK="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
RUNAS=()
if [ "$(id -u)" = "0" ]; then RUNAS=(runuser -u postgres --); chown postgres "$WORK"; fi

cleanup() { "${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${RUNAS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust -E UTF8 --no-locale >/dev/null
"${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=("${RUNAS[@]}" "$PGBIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -t -A)
"${PSQL[@]}" -f "$ROOT/supabase/tests/local_auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "migrate $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"

# --with-db -- <command>: run a command against the migrated database instead of the SQL tests.
if [ "${1:-}" = "--with-db" ]; then
  shift; [ "${1:-}" = "--" ] && shift
  export TOLOFY_TEST_DATABASE_URL="postgresql://postgres@/postgres?host=$WORK&port=$PORT"
  "$@"
  exit $?
fi
"${PSQL[@]}" -f "$ROOT/supabase/tests/_helpers.sql"
for f in "$ROOT"/supabase/tests/rls_*.sql; do
  [ -e "$f" ] || continue
  echo "test $(basename "$f")"; "${PSQL[@]}" -f "$f" 2>&1 | sed -n "s/^psql:[^ ]* NOTICE:  /  /p; /PASSED/p; /ERROR/p; /FAIL/p; /error/p"
done
