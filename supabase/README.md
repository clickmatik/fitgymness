# Supabase — Fitgymness backend

```
supabase/
  config.jsonc        Supabase CLI config (local dev; project_id "fitgymness")
  migrations/         SQL migrations — the ONLY way to change the database schema
  tests/              RLS & integrity tests (plain PostgreSQL harness)
```

## What the schema contains (migrations `20261213000001_core_schema.sql`, `20261214000001_routines.sql`)

| Table | Purpose | Client access (RLS) |
|---|---|---|
| `profiles` | One row per user, auto-created on sign-up; 18+ enforced by trigger | read/update own |
| `training_preferences` | Onboarding answers | read/insert/update own |
| `consents` | Append-only consent audit trail | read/insert own (no edit/delete) |
| `workout_sessions`, `workout_exercises`, `workout_sets` | Mirror of on-device SQLite | full CRUD on own rows; children can only reference the same user's parents (composite FKs) |
| `routines`, `routine_exercises` | Workout templates (target sets, rep range, rest) | full CRUD on own rows; a session's `routine_id` can only point to the same user's routine |
| `delete_my_account()` | GDPR erasure: deletes the caller's auth user, everything cascades | authenticated only |

Sync rules: client UUIDs, upsert by `id`, updates with an older `updated_at` are ignored (last-writer-wins), `server_updated_at` set by the server. Anonymous clients have no access to any table.

## Connect a real Supabase project (founder steps)

1. Create a project at supabase.com (free plan is enough). Choose an **EU region** (e.g. Frankfurt or Ireland) because the data is health-adjacent and the first market is Spain.
2. Apply the schema — either:
   - **Dashboard:** SQL Editor → New query → paste the content of each file in `migrations/`, **in filename order** (`20261213000001_core_schema.sql`, then `20261214000001_routines.sql`) → Run each once; or
   - **CLI:** `npx supabase login`, `npx supabase link --project-ref <your-ref>`, then `npx supabase db push`.
3. Authentication → Sign In / Providers → Email: keep it enabled and keep **Confirm email** on.
3b. **Email codes (required for sign-up confirmation and password reset in the app).** Authentication → Emails (Email Templates):
   - **Confirm signup**: add a line with the code, e.g. `<p>Tu código de Fitgymness: <strong>{{ .Token }}</strong></p>`.
   - **Reset password**: add the same line.
   The app asks for this code instead of relying on links (links would need deep-link redirect URLs that differ between Expo Go and store builds). The default Supabase email sender is rate-limited to a few emails per hour — fine for testing; production needs a custom SMTP provider (to be chosen with the founder).
4. **Connect** button (top of the project page) or Project Settings → API Keys: copy the **Project URL** and the **publishable key** (`sb_publishable_…`; legacy `anon` also works) — never a secret / `service_role` key. It goes in `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
5. In the app folder create `.env.local`:
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<your-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
   ```
6. Restart `npx expo start`. Profile → "Iniciar sesión o crear cuenta" now works.

## Tests

```bash
npm run test:db
```

Creates a throwaway database on a local PostgreSQL 15+ server, loads `tests/harness.sql` (emulates Supabase's `auth` schema and API roles — test-only, never apply it to Supabase), applies all migrations and runs `tests/rls.test.sql`. Any failed assertion stops the run with a non-zero exit code.

```bash
POSTGREST_BIN=/path/to/postgrest npm run test:api
```

API integration test: starts PostgREST 12 (the REST server Supabase uses) on a throwaway database with the same harness + migrations, then runs the app's real sync code (`src/features/sync/data/supabaseRemote.ts` with push + pull engines) against it with signed JWTs for two users: restore on a second device with keyset paging, cross-device edits, isolation, and rejected cross-user writes. Needs a PostgREST binary (GitHub releases, `postgrest-v12.x-linux-static-x64`).

A full local Supabase (`npx supabase start`) needs Docker and can be used for manual end-to-end testing on a developer machine.
