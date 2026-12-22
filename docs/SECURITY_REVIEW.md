# Security review — 2026-12-22 (session 70)

Scope: hosted Supabase project (schema, RLS, grants, functions, advisors), Edge Functions, the app's
handling of secrets, sessions and logs, the public repository, and npm dependencies.
Method: Supabase security advisors, SQL checks on the hosted database, code reading, `npm audit`.
Not a penetration test; re-run before the store release and after big server changes.

## Checked and fine
- **Secrets:** no keys, tokens or service-role values in the repo or its history (history scan 2026-12-17,
  re-checked). The app only uses `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`
  (public by design). `.env` is ignored. Server keys live only in Edge Function secrets.
- **Session storage:** the Supabase session is kept in the iOS Keychain / Android Keystore
  (`expo-secure-store`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`). `detectSessionInUrl` is off.
- **Logs:** no `console.*` calls in app code. Edge Functions log only ids and error codes, never
  message text, health data or e-mails.
- **RLS:** enabled on every public table (hosted check). Every client policy is tied to `auth.uid()`
  (checked: no SELECT/UPDATE/DELETE policy without it, no INSERT/UPDATE `with check` without it).
  Tables with no client policies on purpose: `reports`, `app_admins`, `social_suspensions`,
  `revenuecat_events` (advisor INFO "RLS enabled, no policy" is expected).
- **Writable columns:** no client-writable column grants privileges (plan, admin, suspension are in
  separate tables the client cannot write). Every client-writable text/jsonb column has a size check
  (after this review's fix below).
- **Functions:** every `SECURITY DEFINER` function sets `search_path = ''`. Anon can execute none of
  them. The 23 functions the advisor lists as "signed-in users can execute" are the intended app API
  (social, rivalry, moderation, account deletion); each checks the caller inside, and admin ones refuse
  non-admins (RLS + API tests). Internal helpers are not executable by clients.
- **Storage:** no Storage buckets (journal and progress photos never leave the device).
- **Edge Functions:** `coach-chat` verifies the user's JWT, validates and bounds the body, checks
  consent and quota before calling the AI; CORS `*` is fine because auth is a bearer token, not a
  cookie. `revenuecat-webhook` and `report-alert` use a shared secret compared in constant time.
- **Abuse limits:** friend requests, reports (20/day), rivalry (10/day) and AI usage have server-side
  limits; social payloads are whitelisted per kind on the server.

## Fixed in this review
- Trigger-only helpers (`set_server_updated_at`, `skip_stale_update`, `enforce_adult_profile`) were
  executable by `anon` / `authenticated` through default grants. Not callable over the API (they return
  `trigger`), but revoked anyway (migration `20261222000001_security_hardening.sql`).
- `training_preferences.equipment` (text array) had no size limit: now max 40 items / 1200 bytes.

## Open items (need the founder or a later step)
1. **Leaked-password protection** (HaveIBeenPwned check): only on Supabase's paid plan. Turn on when
   upgrading before launch.
2. **Minimum password length on the server:** the app asks for 8 characters, but the server rule
   should match so nobody can bypass the app. Free setting: Supabase → Authentication → Providers →
   Email → "Minimum password length" = 8 (and ideally "Lowercase, uppercase letters and digits").
3. **Custom SMTP** (auth e-mails): needs the e-mail provider decision; until then Supabase's built-in
   sender has very low rate limits.
4. **Per-user row caps:** a signed-in user could insert very many rows in their own tables (only
   costs storage; RLS still isolates them). Consider caps or monitoring before launch.
5. **npm audit (17: 12 high, 5 moderate):** all in build tooling (`@expo/cli`, config plugins,
   `plist`/`xcode` parsers, `minimatch`) except `css-what` via `react-native-svg`, which only parses
   our own SVGs. None reach user data at runtime. The suggested "fix" downgrades Expo to SDK 52, so it
   is not applied; update with the next Expo SDK patch release.
6. **Web build** keeps the session in `localStorage` (no Keychain on web). The web build is only for
   testing; do not publish it as a product without revisiting this.
7. **Security review by a professional** before handling payments at scale (Roadmap item stays).
