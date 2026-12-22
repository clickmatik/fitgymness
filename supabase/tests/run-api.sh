#!/usr/bin/env bash
# API integration test: the app's real sync code (push + pull) against PostgREST
# (the REST server Supabase uses) on a throwaway local PostgreSQL database with
# our migrations and RLS. Needs PostgreSQL 15+ and a PostgREST 12 binary:
#   POSTGREST_BIN=/path/to/postgrest npm run test:api
set -euo pipefail
cd "$(dirname "$0")/.."
: "${POSTGREST_BIN:?Set POSTGREST_BIN to a PostgREST 12 binary}"
DB="fitgymness_api_test_$$"
PORT="${PGRST_PORT:-3901}"
SECRET="test-only-jwt-secret-$(date +%s)-0123456789abcdef"
PSQL=(psql -X -v ON_ERROR_STOP=1 -q)
if [ "$(id -u)" = "0" ] && id postgres >/dev/null 2>&1; then
  run() { su postgres -c "$(printf '%q ' "$@")"; }
else
  run() { "$@"; }
fi
PGRST_PID=""
cleanup() {
  [ -n "$PGRST_PID" ] && kill "$PGRST_PID" 2>/dev/null || true
  run dropdb --if-exists "$DB"
}
trap cleanup EXIT
run createdb "$DB"
run "${PSQL[@]}" -d "$DB" -f "$PWD/tests/harness.sql"
for f in "$PWD"/migrations/*.sql; do run "${PSQL[@]}" -d "$DB" -f "$f"; done
# Login role PostgREST connects as; it switches to anon/authenticated per request (like Supabase).
run "${PSQL[@]}" -d "$DB" -c "do \$\$ begin
  if not exists (select from pg_roles where rolname = 'fitgym_authenticator') then
    create role fitgym_authenticator login noinherit password 'authenticator';
  end if; end \$\$;
  grant anon, authenticated to fitgym_authenticator;
  insert into auth.users (id, email) values
    ('11111111-1111-1111-1111-111111111111', 'alice@example.test'),
    ('22222222-2222-2222-2222-222222222222', 'bob@example.test'),
    ('33333333-3333-3333-3333-333333333333', 'carol@example.test'),
    ('44444444-4444-4444-4444-444444444444', 'dave@example.test'),
    ('55555555-5555-5555-5555-555555555555', 'erin@example.test'),
    ('66666666-6666-6666-6666-666666666666', 'frank@example.test'),
    ('77777777-7777-7777-7777-777777777777', 'gina@example.test');
  -- Test-only admin (moderation API test). On hosted, admins are added by hand.
  insert into public.app_admins (user_id) values ('55555555-5555-5555-5555-555555555555');"

PGRST_DB_URI="postgres://fitgym_authenticator:authenticator@localhost:5432/$DB" \
PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRET" \
PGRST_SERVER_PORT="$PORT" PGRST_DB_CHANNEL_ENABLED=false \
  "$POSTGREST_BIN" >/tmp/fitgymness-postgrest.log 2>&1 &
PGRST_PID=$!
for _ in $(seq 1 50); do curl -sf "http://localhost:$PORT/" >/dev/null && break; sleep 0.2; done

cd ..
API_URL="http://localhost:$PORT" API_JWT_SECRET="$SECRET" npx jest --testPathPatterns 'api\.test' --testPathIgnorePatterns '/node_modules/'
