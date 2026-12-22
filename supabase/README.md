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
| `handle_new_user()` | Sign-up trigger that creates the profile row | none (trigger only; EXECUTE revoked in `20261215000002`) |

Sync rules: client UUIDs, upsert by `id`, updates with an older `updated_at` are ignored (last-writer-wins), `server_updated_at` set by the server. Anonymous clients have no access to any table.

## Connect a real Supabase project (founder steps)

1. Create a project at supabase.com (free plan is enough). Choose an **EU region** (e.g. Frankfurt or Ireland) because the data is health-adjacent and the first market is Spain.
2. Apply the schema — either:
   - **Dashboard:** SQL Editor → New query → paste the content of each file in `migrations/`, **in filename order** (`20261213000001_core_schema.sql`, then `20261214000001_routines.sql`) → Run each once; or
   - **CLI:** `npx supabase login`, `npx supabase link --project-ref <your-ref>`, then `npx supabase db push`.
3. Authentication → Sign In / Providers → Email: keep it enabled and keep **Confirm email** on.
3b. **Email codes (needed for sign-up confirmation by code and for password reset in the app).** Authentication → Emails → Templates:
   - **Confirm signup** and **Reset password**: add a line with the code, e.g. `<p>Tu código de Fitgymness: <strong>{{ .Token }}</strong></p>`.
   - ⚠️ Supabase Free projects created on or after 2026-06-03 **cannot edit templates while using the built-in email service**: templates become editable once custom SMTP (or the Send Email hook) is configured, or on a paid plan. The built-in service also only delivers to members of the project's team and a few emails per hour.
   - Until custom SMTP exists: sign-up still works through the link in the default email (it confirms the account; the page it opens may show an error — then sign in in the app). Password reset needs the code template, so it waits for SMTP.
   - Do **not** turn on "Enable custom SMTP" without a real provider's host/user/password: auth emails would stop being sent. Choosing a provider (free tiers exist) is a founder decision.
3c. **Email link back to the app.** Authentication → URL Configuration → **Redirect URLs** → add `fitgymness://**` (installed app / development build) and `exp://**` (Expo Go). The app asks Supabase to send the confirmation link to `…/auth-callback`; without these entries Supabase falls back to the **Site URL** (default `http://localhost:3000`, a page that does not load on a phone — the account is still confirmed, then sign in in the app).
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

## Managing the hosted project from GitHub Actions

Two workflows let changes reach the hosted database without anyone pasting keys into a chat:

| Workflow | What it does | Who runs it |
|---|---|---|
| **Supabase check (read-only)** — `.github/workflows/supabase-check.yml` | Migration history, schema health (`supabase/checks/schema_check.sql`: tables, RLS, policies, triggers, anon access), pending migrations (dry run), security advisors. Structure only — never user data (the repo and its Actions logs are public). | Automatically on every push to `main` that touches `supabase/`, or by hand. |
| **Supabase apply (manual, needs approval)** — `.github/workflows/supabase-apply.yml` | `dry-run`, `apply` (runs pending migrations), or `mark-existing` (records migrations that were run by hand in the SQL editor; refuses if the schema is incomplete). | Only by hand, and every run waits for approval in the `supabase-production` environment. |

### One-time setup (founder)
1. **Supabase access token**: Supabase dashboard → your account (avatar) → *Access Tokens* → *Generate new token* (name: `github-actions-fitgymness`). Copy it once.
2. **Database password**: Project → *Project Settings* → *Database* → *Database password*. If you don't have it, use *Reset database password* (the app is not affected: it uses API keys, not this password).
3. **GitHub** → repository → *Settings* → *Secrets and variables* → *Actions*:
   - *Secrets* tab → *New repository secret*: `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`.
   - *Variables* tab → *New repository variable*: `SUPABASE_PROJECT_REF` = the id in your project URL (`https://<ref>.supabase.co`).
4. **GitHub** → *Settings* → *Environments* → *New environment* `supabase-production` → tick *Required reviewers* and add yourself → *Deployment branches*: `main` only.
5. **GitHub** → *Actions* → *Supabase check (read-only)* → *Run workflow*.

Because the first three migrations were run by hand in the SQL editor, the hosted migration history is empty. After the first check shows "Schema check: all ok", run **Supabase apply** with `mark-existing` once; from then on new migrations go through `apply`.

Note: the token and password are powerful. Anyone who can push workflow files to this repository could use them, so keep write access to the repository limited. Revoke the token in Supabase if it is ever exposed.

## RevenueCat webhook (prepared, not deployed)

`functions/revenuecat-webhook/` receives RevenueCat events and keeps `subscription_entitlements` up to date. The decision logic is in `functions/_shared/revenuecat.ts` (Jest-tested); the write is the SQL function `apply_revenuecat_event` (idempotent by event id, ignores late events, service role only; RLS-tested). The app must identify buyers with the Supabase user id (`Purchases.logIn(userId)`).

When the RevenueCat account exists (founder):
1. Supabase → Edge Functions → Secrets: `REVENUECAT_WEBHOOK_AUTH` (a long random value), optionally `REVENUECAT_ENTITLEMENT_ID` (default `pro`) and `REVENUECAT_ALLOW_SANDBOX` (`true` while TestFlight testers should get Pro).
2. Deploy: `npx supabase functions deploy revenuecat-webhook --no-verify-jwt` (RevenueCat sends no Supabase token; the Authorization secret protects it).
3. RevenueCat → Integrations → Webhooks: URL `https://<ref>.supabase.co/functions/v1/revenuecat-webhook`, Authorization header = the same secret value.


## Report moderation and alert e-mail (`report-alert`, prepared, not deployed)

Migration `20261220000001_moderation.sql`: admins (table `app_admins`, no client access) review open reports in the app (Perfil › Moderación) and can dismiss them, hide the post or suspend the person from Friends (`social_suspensions`, survives re-creating the profile). A post reported by 3 different people is hidden automatically until reviewed. All `admin_*` functions refuse non-admins (RLS-tested and API-tested).

Make someone an admin (service role / SQL editor only, never from the app):
`insert into public.app_admins (user_id) select id from auth.users where email = '<their sign-in email>';`

`functions/report-alert/` e-mails the admins on every new report, with no personal data (reason and whether it is a post; details only in the app). Logic in `functions/_shared/reportAlert.ts` (Jest-tested). It is written for Resend's HTTP API; it waits on the founder's e-mail provider choice (the same one needed for auth e-mails over SMTP). Without `RESEND_API_KEY` it answers "skipped" and sends nothing. When the provider exists:
1. Secrets: `REPORT_ALERT_AUTH` (long random value), `REPORT_ALERT_TO`, `REPORT_ALERT_FROM`, `RESEND_API_KEY`.
2. Deploy: `npx supabase functions deploy report-alert --no-verify-jwt`.
3. Supabase → Database → Webhooks: on `public.reports` INSERT, POST to `https://<ref>.supabase.co/functions/v1/report-alert` with header `Authorization: <REPORT_ALERT_AUTH>`.

## Friends push notifications (`push-notify`, prepared, not deployed)

Migration `20261222000002_push_notifications.sql`: `push_tokens` (written only via `push_register` / `push_unregister`; a token belongs to whoever registered it last), `notification_settings` (per-type opt-outs, all on by default) and the service-role function `push_plan`, which decides who to notify for a webhook row and checks preferences, blocks, rivalry mutes, suspensions and hidden posts (RLS-tested). `functions/push-notify/` formats the text in the recipient's language (only the friend's display name; logic in `functions/_shared/push.ts`, Jest-tested) and sends through Expo's push service, deleting tokens Expo reports as gone.

Needs a TestFlight / App Store / development build with push credentials (Apple Developer account; EAS manages the APNs key). Expo Go and the web build cannot receive these pushes. When that build exists:
1. Secret `PUSH_WEBHOOK_AUTH` (long random value); optionally `EXPO_ACCESS_TOKEN`.
2. Deploy: `npx supabase functions deploy push-notify --no-verify-jwt`.
3. Supabase → Database → Webhooks, each POST to `https://<ref>.supabase.co/functions/v1/push-notify` with header `Authorization: <PUSH_WEBHOOK_AUTH>`: `friendships` INSERT + UPDATE, `supports` INSERT, `rivalry_events` INSERT.

## AI coach (`coach-chat`, prepared, not deployed)

`functions/coach-chat/` answers the Coach tab. Flow: verify the Supabase user (JWT on) → validate the body (≤ 20 turns, ≤ 2000 chars each, data summary ≤ 4000 chars) → require the latest `ai_processing` consent to be granted → plan from `subscription_entitlements` → `reserve_ai_usage` (atomic quota + idempotency by request id, service role only; RLS-tested) → call Claude → record token usage in `ai_usage_records`. Message text and the data summary are never stored or logged. Pure logic and the system prompt live in `functions/_shared/coach.ts` (Jest-tested). Quotas (`COACH_QUOTAS`) are provisional: Free 5/day · 10/month, Pro 40/day · 300/month.

Without `ANTHROPIC_API_KEY` the function runs in **development mode**: replies are labelled "RESPUESTA SIMULADA" and counted apart from real usage (`simulated = true`).

To deploy (founder approval needed for the paid key):
1. Migration `20261218000003_ai_usage.sql` applied to the hosted project.
2. Deploy: `npx supabase functions deploy coach-chat` (JWT verification stays on).
3. Supabase → Edge Functions → Secrets: `ANTHROPIC_API_KEY` (from the Claude Console; never in the app or the repo) and optionally `COACH_MODEL` (default `claude-sonnet-5-5`, founder decision 2026-12-18; e.g. `claude-haiku-5-5` to save cost).
