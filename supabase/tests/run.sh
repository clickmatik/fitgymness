#!/usr/bin/env bash
# Runs the database (RLS) tests against a throwaway local PostgreSQL database.
# Requires a local PostgreSQL 15+ server and psql. Usage: npm run test:db
set -euo pipefail
shopt -s inherit_errexit 2>/dev/null || true
cd "$(dirname "$0")/.."
DB="fitgymness_rls_test_$$"
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)
if [ "$(id -u)" = "0" ] && id postgres >/dev/null 2>&1; then
  run() { su postgres -c "$(printf '%q ' "$@")"; }
else
  run() { "$@"; }
fi
run createdb "$DB"
trap 'run dropdb --if-exists "$DB"' EXIT
run "${PSQL[@]}" -d "$DB" -f "$PWD/tests/harness.sql"
for f in "$PWD"/migrations/*.sql; do
  run "${PSQL[@]}" -d "$DB" -f "$f"
done
run "${PSQL[@]}" -o /dev/null -d "$DB" -f "$PWD/tests/rls.test.sql" 2>&1 | sed -n -e "s/.*NOTICE:  /  /p" -e "/ERROR/p"
echo "ALL RLS TESTS PASSED"
