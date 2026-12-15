#!/usr/bin/env bash
# Read-only report on the hosted Supabase project, used by the GitHub workflows.
# Prints structure only (migration history, schema health, pending migrations, security
# advisors). Never queries user data: this repository and its Actions logs are public.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${SUPABASE_CLI:?}" "${SUPABASE_PROJECT_REF:?}" "${SUPABASE_ACCESS_TOKEN:?}" "${SUPABASE_DB_PASSWORD:?}"
OUT="${RUNNER_TEMP:-/tmp}/supabase-report"
mkdir -p "$OUT"
sb() { npx --yes "$SUPABASE_CLI" "$@"; }

# GitHub annotation (visible on the commit's checks, readable through the API).
annotate() { # level title file
  local body
  body=$(sed -e 's/%/%25/g' "$3" | awk 'BEGIN{ORS="%0A"}{print}' | sed 's/\r/%0D/g')
  echo "::$1 title=$2::${body}"
  { echo "### $2"; echo '```'; cat "$3"; echo '```'; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
}

sb link --project-ref "$SUPABASE_PROJECT_REF" > "$OUT/link.txt" 2>&1 || { annotate error "Link failed" "$OUT/link.txt"; exit 1; }

sb migration list --remote > "$OUT/migrations.txt" 2>&1 || true
annotate notice "Migration history" "$OUT/migrations.txt"

status=0
if sb db query --remote --read-only -f supabase/checks/schema_check.sql > "$OUT/schema.txt" 2>&1; then
  if grep -Eq 'MISSING|NO_RLS|NO_POLICIES|ANON_READ' "$OUT/schema.txt"; then
    annotate error "Schema check: problems found" "$OUT/schema.txt"; status=1
  else
    annotate notice "Schema check: all ok" "$OUT/schema.txt"
  fi
else
  annotate error "Schema check could not run" "$OUT/schema.txt"; status=1
fi

sb db push --remote --dry-run --skip-vault > "$OUT/pending.txt" 2>&1 || true
annotate notice "Pending migrations (dry run)" "$OUT/pending.txt"

sb db advisors --remote --type security --level warn > "$OUT/advisors.txt" 2>&1 || true
annotate notice "Security advisors" "$OUT/advisors.txt"

exit "$status"
