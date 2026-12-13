# Supabase — Fitgymness backend

```
supabase/
  config.jsonc        Supabase CLI config (local dev; project_id "fitgymness")
  migrations/         SQL migrations — the ONLY way to change the database schema
  tests/              RLS & integrity tests (plain PostgreSQL harness)
```

## What the schema contains (migration `20261213000001_core_schema.sql`)

| Table | Purpose | Client access (RLS) |
|---|---|---|
| `profiles` | One row per user, auto-created on sign-up; 18+ enforced by trigger | read/update own |
| `training_preferences` | Onboarding answers | read/insert/update own |
| `consents` | Append-only consent audit trail | read/insert own (no edit/delete) |
| `workout_sessions`, `workout_exercises`, `workout_sets` | Mirror of on-device SQLite | full CRUD on own rows; children can only reference the same user's parents (composite FKs) |
| `delete_my_account()` | GDPR erasure: deletes the caller's auth user, everything cascades | authenticated only |

Sync rules: client UUIDs, upsert by `id`, updates with an older `updated_at` are ignored (last-writer-wins), `server_updated_at` set by the server. Anonymous clients have no access to any table.

## Connect a real Supabase project (founder steps)

1. Create a project at supabase.com (free plan is enough). Choose an **EU region** (e.g. Frankfurt or Ireland) because the data is health-adjacent and the first market is Spain.
2. Apply the schema — either:
   - **Dashboard:** SQL Editor → paste the content of `migrations/20261213000001_core_schema.sql` → Run; or
   - **CLI:** `npx supabase login`, `npx supabase link --project-ref <your-ref>`, then `npx supabase db push`.
3. Authentication → Providers → Email: keep it enabled and keep **Confirm email** on.
4. Project Settings → API: copy the **Project URL** and the **anon / publishable key** (never the `service_role` / secret key).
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

A full local Supabase (`npx supabase start`) needs Docker and can be used for manual end-to-end testing on a developer machine.
