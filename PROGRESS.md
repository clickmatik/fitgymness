# Fitgymness — Progress Log

## Current phase
**Phase 1 — Core application: in progress** (Supabase foundation, auth, onboarding and push sync done locally; waiting on the hosted Supabase project).

---

## Session 1 — 2026-12-13

### Environment
- Linux x86_64 cloud container (no iOS simulator / Android emulator / physical device attached).
- Node 22.23.5, npm 10.9.9 (pnpm, yarn, bun also present; **npm is the project package manager**), Git 2.43.
- Expo SDK 58.1.3 (latest stable), React Native 0.88.2, React 19.3.0, TypeScript 6.0, Expo Router 58.1.
- Network: npm registry reachable; `api.expo.dev` blocked in this sandbox → dependencies installed with `EXPO_OFFLINE=1 npx expo install` (uses the SDK's bundled version map, `node_modules/expo/bundledNativeModules.json`).

### Completed
- Permanent docs: `FITGYMNESS_MASTER.md`, `CLAUDE.md` (imports Expo's `AGENTS.md`), `ROADMAP.md`, `PROGRESS.md`, `README.md`, `.env.example`.
- Expo app scaffold, strict TS (`noUncheckedIndexedAccess`), path alias `@/`, ESLint flat config, Jest (`jest-expo`).
- Design system: tokens (dark/light, spacing, radii, typography, motion), theme provider honouring system/user preference, UI primitives.
- i18n (i18next): full ES/EN with type-enforced key parity; device-language default + override in Settings.
- Navigation: five tabs (Inicio, Gym, Nutrición, Coach, Progreso), profile button top-right, Profile and Settings stack screens, workout modals.
- Settings persisted locally (Zustand + `expo-sqlite/kv-store`): name, theme, language, kg/lb, rest timer, haptics, wellbeing mode.
- **Workout logging vertical slice (functional, offline):** start/resume workout, add exercises from a 30-exercise seed catalog (search ES/EN, muscle filter), add/edit/remove sets, set types (warm-up/working/drop/failure), kg/lb input (comma or dot), "previous" values, complete sets, automatic rest timer, reorder/remove exercises, workout notes, finish with summary (duration, volume, sets, personal records), discard, history list, consistency strip, progress totals.
- SQLite schema v1 (`workout_sessions`, `workout_exercises`, `workout_sets`) with sync-ready columns (client UUIDs, timestamps, soft delete, `sync_status`) and CHECK constraints.

### Important technical decisions
1. **Expo SDK 58 + Expo Router (`src/app`)**, JS tabs from `expo-router/js-tabs` (the root `Tabs` export is deprecated in SDK 58).
2. **SQLite is the on-device source of truth**; every edit is written immediately (serialized write queue) → crash/kill-safe. Verified by reloading mid-workout.
3. **Repositories depend on a small `Db` interface**, so tests run real SQL against Node's built-in `node:sqlite` (no extra dependency).
4. **Exercise catalog lives in code for now** (stable ids such as `barbell_bench_press`); it moves to the database/Supabase with custom exercises in Phase 1. No technique text or media included until written/licensed and reviewed.
5. **PR rules:** first log of an exercise = baseline (no record) — avoids trivial records and Power XP farming later. Warm-ups/incomplete sets never count; 0.01 kg tolerance avoids kg↔lb false records; e1RM (Epley) only for 1–12 reps.
6. **Weights stored canonically in kg**, converted at the UI edge.
7. **No fake features:** Nutrition/Coach/Power Level are clearly badged "Fase N", "Pro" or "No conectado"; no invented numbers.
8. Web is a **QA preview only**: expo-sqlite on web needs cross-origin isolation, which `expo start --web` does not apply to the HTML page in SDK 58 → `npm run web:preview` (export + `scripts/serve-web.js` with COOP/COEP headers).

### Test results (executed this session)
- `npm run typecheck` — pass.
- `npm run lint` — pass (0 errors, 0 warnings).
- `npm test` — **6 suites, 37 tests, all passing** (units, time, catalog, workout calculations/PR detection, repository with real SQLite, locale parity).
- Web E2E (Playwright, headless Chromium, 390×844, ES dark + EN light): start workout → add bench press → log 80 kg × 8 → complete → add set → **reload (simulated app kill) → sets restored and resume banner shown** → finish → second workout 82.5 kg → summary shows **+2.5 kg max-weight PR and e1RM PR**; all tabs, profile and settings render; **0 console errors**. (Script kept outside the repo; not yet part of `npm test`.)
- **Not tested:** on a physical iOS/Android device or native simulator (none available in this environment). Expo Go compatibility is expected (only Expo Go–bundled native modules are used) but unverified.

### Known bugs / limitations
- Rest timer does not notify when the app is backgrounded (needs `expo-notifications`, Phase 1).
- RIR/RPE are stored in the schema but have no input UI yet.
- Long exercise names wrap to two lines in the workout card (acceptable; revisit with final typography).
- Workout name defaults to "Entrenamiento/Workout" (no rename UI yet; repository supports it).
- `expo-doctor` not run (needs `api.expo.dev`, blocked here).
- `npm audit` reports 6 moderate advisories in transitive dev/tooling dependencies (not addressed; `audit fix --force` would break SDK alignment).

### Blockers / missing credentials
- Supabase project (URL + anon key) and server secrets — **needs founder approval** (free tier is enough initially).
- Apple Developer and Google Play / Google Cloud OAuth accounts for social sign-in and store builds.
- AI provider key (server-side only), RevenueCat, Sentry — later phases, need approval.
- A GitHub remote to push to — **not created/pushed without approval**.

### Recommended next action
Phase 1, slice 1: **Supabase foundation + onboarding (local-first)** — create Supabase project (with approval), SQL migrations for profiles/preferences/consents + workout tables mirrored from SQLite, RLS + isolation tests, email auth, then onboarding writing to the local profile and syncing when signed in. In parallel (no credentials needed): routines + RIR/RPE inputs + rest-timer notifications.

---

## Session 2 — 2026-12-13 — Phase 1: Supabase foundation

### Completed
- Code pushed to GitHub: `clickmatik/fitgymness` (`main`).
- **Supabase schema** (`supabase/migrations/20261213000001_core_schema.sql`): `profiles` (auto-created on sign-up, 18+ trigger), `training_preferences`, append-only `consents`, `workout_sessions/exercises/sets` (mirror of SQLite + `user_id`), RLS on every table, composite FKs so a user can never attach rows to another user's workout, last-writer-wins trigger, `server_updated_at`, `delete_my_account()` RPC. Anonymous role has no table access.
- **RLS test suite** (`npm run test:db`): plain-PostgreSQL harness emulating Supabase `auth` + roles; 21 assertions.
- **Supabase client** (`src/lib/supabase.ts`): only created when `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` exist; otherwise the app runs in clearly-labelled local mode.
- **Auth (email + password)**: sign-up / sign-in screen with validation, safe error mapping (raw server text never shown), email-confirmation state, required cloud-storage consent (recorded in `consents`), sign-out, account deletion with confirmation. Google/Apple buttons visible but disabled and labelled as planned.
- **Onboarding** (local-first, 5 steps): name, birth date with strict validation and **18+ gate**, goals, experience, weekly days, session minutes, location, declared limitations (with no-diagnosis note). Editable later from Profile/Settings ("Preferencias de entrenamiento").
- **Sync engine (push)**: uploads pending SQLite rows parents-first, upsert by UUID, marks synced only if the row wasn't edited mid-upload, failures keep everything pending. **Ownership guard:** this device's data is claimed by the first account that syncs it and is never uploaded into a different account. Triggers: sign-in, app foreground, workout finished; manual "Sincronizar ahora". Profile + preferences pushed when changed. Status card shows state, pending count and reason.
- SQLite migration 2: `sync_meta` + sync indexes.

### Technical decisions
1. **Local-first stays the rule**: the app is fully usable without an account; the account adds backup/sync.
2. Persisted stores read storage synchronously on native; on web (async SQLite worker) they fall back to async and the tab layout waits for hydration. **Bug found and fixed in this session**: on web, saved settings/profile were never restored (sync read threw before the worker loaded) — this also affected Phase 0 settings on web; native was not affected.
3. Supabase sessions stored with `expo-sqlite/localStorage` (Supabase's Expo guidance). Encrypting tokens at rest is a tracked hardening item.
4. Consent document version recorded as `draft-2026-12` until legal texts exist — **not a valid legal basis for commercial launch**.
5. Supabase CLI added as dev dependency (`npx supabase db push` for migrations). Full local Supabase could not run here: its Docker images are served from hosts blocked in this sandbox.

### Test results (executed this session)
- `npm run typecheck` — pass. `npm run lint` — pass (0 warnings).
- `npm test` — **10 suites, 56 tests passing** (new: sync engine ×8, ownership ×3, auth validation ×3, birth date/onboarding ×5).
- `npm run test:db` — **21/21 RLS & integrity checks passing** on PostgreSQL 16; a deliberately broken assertion was confirmed to fail the run.
- Web E2E: onboarding redirect, under-18 block, invalid date (31/02) blocked, completion → home greets by name, **persists after reload**, consent required before sign-up, unreachable server shows an honest network error; Phase 0 workout flow re-run with onboarding: pass; 0 unexpected console errors.
- **Not tested:** sign-up/sign-in/sync against a real Supabase project (none exists yet; Supabase hosts unreachable from this sandbox); native device.

### Known limitations
- Sync is push-only: a second device does not download history yet (next slice).
- A returning user on a new device repeats onboarding (no profile pull yet).
- No password reset flow yet (needs deep-link redirect setup).
- Signing out keeps local data on the device (by design: local-first); a "wipe this device" option is planned.

### Blockers
- **Founder action:** create the Supabase project (EU region), apply the migration and add URL + anon key to `.env.local` (steps in `supabase/README.md`).
- Apple Developer / Google Cloud accounts for social sign-in.
- Legal texts (privacy policy, terms, health-data consent) before any public beta.

### Recommended next action
After the hosted project exists: verify sign-up → onboarding → workout → sync on a real phone, then build **pull sync / restore on a new device** and **password reset**. Without credentials, continue with **routines + RIR/RPE inputs + rest-timer notifications**.

---

## Session 3 — 2026-12-13 — Phase 1: routines + RIR/RPE

### Completed
- **Routines**: create / edit / delete (name, exercises, target sets 1–10, rep range, rest per exercise); listed in the Gym tab with one-tap **Start**. Starting a routine creates the workout with the planned sets **pre-filled from what the user did last time** (same set position → last working set → bottom of rep range; weight never invented). Target line ("Objetivo: 3 series × 6–10") shown in the logger; rest timer uses the routine's rest for that exercise. **Save as routine** from the workout summary. Unsaved-changes guard in the editor.
- **RIR / RPE per set**: after completing a working set, a compact chip row lets the user log RIR (0–5+) or RPE (6–10); scale chosen in Settings (default RIR, can be turned off). Only the entered value is stored — no conversion between scales.
- Local SQLite migration 3 + server migration `20261214000001_routines.sql` (RLS, composite FKs so a session can only reference the user's own routine, LWW triggers). Sync engine now pushes routines before sessions.
- Docs: founder Supabase steps corrected to the current dashboard (Sign In / Providers, Connect button, publishable key).
- Accessibility fix: checked state of the set checkbox and effort radios is now exposed on web too (`aria-checked`).

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **13 suites, 70 tests passing** (new: routine domain ×7, effort ×2, routine repository ×4, routine sync ×1).
- `npm run test:db`: **27 RLS/integrity checks passing** (new: routine isolation, cross-user routine links rejected, inverted rep range rejected).
- Web E2E (routines): empty state, name validation, rep range normalisation, routine listed, discard guard, RIR chips, save-as-routine, start routine with pre-filled 80 kg × 8/6, target line, RIR persisted after reload, 0 console errors. Phase 0 workout E2E re-run: pass.
- **Not tested:** native device; routine sync against a real Supabase project.

### Known limitations
- Progression suggestions (e.g. "add 2.5 kg") not implemented — pre-fill only repeats last time.
- Rest timer still has no background notification (needs `expo-notifications` + dev build decision).
- Routine pull/restore on a new device depends on pull sync (planned).

### Recommended next action
Founder: connect the Supabase project (apply BOTH migrations) and test on a phone. Next build slice: **pull sync / restore on a new device + password reset**, or, without credentials, **rest-timer notifications + progress charts per exercise**.

---

## Session 4 — 2026-12-15 — Pull sync (restore on another device)

### Context
- Founder created the Supabase project (EU), applied both migrations (8 tables confirmed) and an Expo project (`fitnessgym`, id linked in `app.json`; slug changed to match). App not yet run on the phone: Windows setup in progress (PowerShell execution policy, `.env.local` location) and no shared Wi‑Fi at the time — suggested the iPhone personal hotspot.

### Completed
- **Pull sync** (`src/features/sync/data/pullEngine.ts`): downloads routines and workouts (parents first) after every push. Last-writer-wins on `updated_at` via SQLite upsert-with-WHERE; soft deletes propagate; pulled rows are marked synced (never re-uploaded); Postgres values normalised (µs timestamps, numeric strings, booleans). Keyset paging on `(server_updated_at, id)` with a 2‑minute overlap window for late-committing transactions; guard that fails instead of looping if a page repeats.
- `supabaseRemote.ts`: Supabase sink/source isolated from the store; errors never include row data.
- Active workout is pinned in the logger, so a sync that brings an active session from another device can't swap the workout being logged.
- **New test tier `npm run test:api`**: real PostgREST 12 + PostgreSQL with our migrations/RLS, signed JWTs for two users, running the app's actual sync code.

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **14 suites, 77 passing, 2 skipped** (the API suite skips without PostgREST).
- `npm run test:db`: 27 checks passing.
- `npm run test:api`: **2/2 passing** — push 7 rows, restore on a fresh device with page size 1 over rows sharing one timestamp, routine link kept, other user receives 0 rows, edit on device B reaches device A, cross-user upsert rejected. Mutation check: breaking the keyset filter makes the suite fail.
- **Not tested:** hosted Supabase (unreachable from this sandbox); native device.

### Known limitations
- Profile/preferences are not pulled yet: a returning user on a new device still repeats onboarding.
- Password reset not implemented.
- Two devices with simultaneous active workouts: each keeps its own; the other one appears as a second active session only after the first is finished.

### Recommended next action
Founder: run the app on the phone (`cd C:\Users\2025\fitgymness`, `.env.local` there, `npx expo start`; hotspot if no Wi‑Fi) and test sign-up → workout → sync. Next slice: profile pull + password reset.

---

## Session 5 — 2026-12-15 — Password reset, email codes, profile restore

### Completed
- **Sign-up confirmation by code**: after "Crear cuenta" the app asks for the code from the email (`verifyOtp` type `email`), with resend and a fallback note if the email still contains a link.
- **Password reset by code** (`/reset-password`): email → code + new password (+ cloud consent) → signed in. Retry-safe (a code already verified is not re-sent). The request step never reveals whether an email has an account.
- **"Ya tengo cuenta"** on onboarding step 1 → sign in → sync restores workouts, routines **and profile/preferences** → onboarding is skipped automatically ("Recuperando tu perfil…" while it runs).
- Profile pull with LWW (`shouldApplyRemoteProfile`), sanitised preferences mapping; values applied from the server don't count as local edits (no echo upload).
- Consent checkbox extracted to a shared component; `useFinishSignIn` hook.

### Decisions
- Codes instead of magic links: links need deep-link redirect URLs that differ between Expo Go (`exp://…`) and store builds; codes work everywhere. **Founder action:** add `{{ .Token }}` to the "Confirm signup" and "Reset password" email templates (supabase/README.md step 3b).
- Supabase's built-in email sender is rate-limited (a few emails/hour). OK for testing; production needs a custom SMTP provider — founder decision.

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **83 passing, 2 skipped** (new: OTP validation/error mapping, profile merge + preferences mapping).
- `npm run test:db` 27/27, `npm run test:api` 2/2.
- Web E2E with **simulated Supabase responses** (Playwright route interception, test-only): new-device restore skips onboarding and shows the restored workout; sign-up code (local validation, wrong code error, `type: email`, spaces stripped, email normalised); password reset (`recover`, `verify type: recovery`, password update, flow closes signed in). Workout + routines regressions pass.
- **Not tested:** real Supabase Auth emails (sandbox can't reach Supabase; attaching the Supabase Auth server repo for a local run was not permitted here).

### Recommended next action
Founder: edit the two email templates, then test on the phone: sign up with code → workout → sync; second device/web: "Ya tengo cuenta" → data restored. Next slice candidates: rest-timer notifications, per-exercise progress charts, or data export (GDPR).
- 2026-12-15 (later): Supabase docs confirm Free projects created after 2026-06-03 can't edit email templates on the built-in email service. Password reset by code and sign-up by code therefore need custom SMTP (founder decision); sign-up works meanwhile via the default confirmation link. `supabase/README.md` step 3b updated.

---

## Session 6 — 2026-12-15 — Per-exercise progress

### Completed
- Founder decision: keep Supabase's built-in email for now (no custom SMTP yet). Sign-up confirms via the default link; password reset by code stays blocked until custom SMTP.
- **Progress by exercise**: Progress tab lists every exercise with completed sets (sessions, last date) → new `/exercise-progress?id=` screen with metric picker (weighted: e1RM / top weight / volume; bodyweight: reps; timed: duration), latest / best / change (+ % since first session), a dependency-free bar chart of the last 12 sessions (one summary label for screen readers), the last 10 sessions and an Epley note ("estimate, not a max test").
- Domain `workouts/domain/progress.ts` (pure, unit-tested); repository `listTrainedExercises`, `getExerciseProgressSets` (completed sessions only, active workout excluded); hooks in `state/useExerciseProgress.ts` refresh when history changes (finish or sync).
- The "planned" card on Progress now only covers the muscle heatmap/balance.

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **93 passing, 2 skipped** (new: progress domain suite, repository progress query test).
- Web E2E (local data, no server): two bench-press workouts → list shows the exercise → e1RM 101.3 → 104.5 kg, top weight 80 → 82.5 kg, volume 640 → 660 kg (matches hand calculation); 0 console errors. Workout regression flow passes in the same run.
- **Not tested:** native device.

### Recommended next action
Founder: try it on the phone. Next slice candidates: rest-timer background notifications, data export (GDPR), or nutrition diary groundwork.

---

## Session 7 — 2026-12-15 — Rest-timer notifications

### Completed
- **Local notification when rest ends** (`expo-notifications` ~58.1.11, config plugin with `enableRemoteNotifications: false`: no push entitlement, no token, nothing leaves the phone). One fixed notification id, so +15 s / skip / a new set replace or cancel the alert instead of stacking duplicates. Generic text ("Descanso terminado · A por la siguiente serie."), no exercise or health data on the lock screen.
- Rest state moved to a persisted store (`workouts/state/restTimerStore.ts`): survives closing the workout screen and app restarts; a rest left from another workout is cleared; finishing/discarding the workout cancels it.
- While the countdown is on screen, the foreground banner/sound is suppressed (the in-app timer + haptic already signal it); elsewhere in the app the banner shows.
- Permission is requested the first time a rest starts (or when turning the setting on); never re-asked after denial. Settings: "Aviso al terminar el descanso" toggle (default on), denied state links to system settings, web shows "Disponible en la app del móvil".
- Domain `workouts/domain/restTimer.ts` (clamping, +15 s from end or now, max 30 min, notification delay).

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **104 passing, 2 skipped** (new: rest-timer domain, store tests with a fake notifier: permission flow, reschedule/cancel order, denied, setting toggle, foreground suppression, expired rest).
- `expo prebuild` (iOS, local check, output deleted): config plugin applies; no `aps-environment` entitlement.
- Web E2E: rest starts at 1:30 after completing a set, +15 s works, survives reload and leaving/returning to the workout, skip clears it; Settings shows the toggle with the web note; routines and progress regressions pass; 0 console errors.
- **Not tested:** the actual OS notification on iOS/Android (needs the phone; Expo Go supports local notifications, but this has not been verified here).

### Recommended next action
Founder: on the phone, complete a set, lock the screen, and check the alert arrives when rest ends. Next slice candidates: data export (GDPR), nutrition diary groundwork.

---

## Session 8 — 2026-12-15 — Nutrition diary v1 (manual) + rest default 2:00

### Completed
- **Default rest 2:00** (was 1:30) for new installs. Existing installs keep whatever is stored; it can be changed in Settings.
- **Nutrition diary (manual entry)** on the Nutrition tab: day switcher (Hoy/Ayer/…, tap to go to today), day totals (energy, protein, carbs, fat), four meals (Desayuno, Comida, Cena, Snacks) with subtotals, add/edit/delete, recent foods to refill the form.
  - Values per serving, or **per 100 g from the label** + grams eaten (scaled deterministically, live preview).
  - Blank values stay unknown (never counted as 0); totals note "N alimentos sin calorías: el total es como mínimo".
  - Gentle typo check when kcal is far from 4/4/9 × macros. Limits per 100 g (≤ 900 kcal, ≤ 100 g per macro) and per entry.
  - **Wellbeing mode**: no numbers shown or asked; editing keeps stored numbers.
  - Source column (`manual`) ready for future database/AI sources.
- Storage: SQLite migration 4 (`diary_entries`, local day key `YYYY-MM-DD`), Supabase migration `20261215000001_diary.sql` (owner-only RLS, no anon, value checks, LWW + server_updated_at triggers, cascades on account deletion). Added to push/pull sync; diary refreshes after a pull.
- `AppText` gained a `warning` tone (token already existed).

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **121 passing, 2 skipped** (new: nutrition maths/dates/form validation, diary repository, diary sync round-trip with unknown values).
- `npm run test:db`: all RLS checks pass (7 new diary checks: owner-only read/update/delete, spoofed owner rejected, negative kcal, unknown meal, anon blocked, cascade on deletion).
- `npm run test:api` (real PostgREST + PostgreSQL): 2/2 — diary rows (incl. nulls and decimals) push from device A and restore on device B.
- Web E2E: per-serving and per-100 g entries (200 g × 130 kcal/100 g = 260 kcal), validation messages, typo warning (≈251 kcal implied), recent foods, unknown-calorie note, edit, delete, reload persistence, day navigation, wellbeing mode hides all numbers; rest now starts at 2:00; rest/routines regressions pass; 0 console errors.
- **Not tested:** native device; hosted Supabase (the new server migration must be applied there — founder action below).

### Founder action
- Run `supabase/migrations/20261215000001_diary.sql` in the Supabase SQL editor (same way as the first two), otherwise diary sync will fail for signed-in users (local diary still works).

### Recommended next action
Next slice candidates: nutrition calculator (BMR/TDEE/macros with safety floors, needs profile data) to give the diary goals; data export (GDPR); food search (needs a data-source/licensing decision: Open Food Facts is ODbL, USDA FDC is public domain).

---

## Session 9 — 2026-12-15 — Nutrition calculator + daily targets

### Completed
- **Safety screening first** (pregnancy/breastfeeding, eating-disorder history, medical condition affecting diet). Any "yes" → no automated targets, referral to a doctor/dietitian, option to turn on Wellbeing mode. Answers are never stored — only the outcome (`clear` / `referred`).
- **Calculator** (`nutrition/domain/calculator.ts`, pure): Mifflin-St Jeor BMR (age from the profile birth date, adults only), TDEE = BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725 / 1.9), goal lose/maintain/gain with capped paces (−10/−20 %, +5/+10 %). Safety floors: never below max(BMR, 1500 kcal men / 1200 kcal women), never above maintenance because of the floor, no deficit when BMI < 18.5. Macros: protein 2.0/1.6/1.8 g/kg (reference weight at BMI 25 for higher BMIs), fat ~25 % (min 0.6 g/kg), carbs the rest (min 50 g). Method and notes shown on screen; disclaimer "estimación orientativa, no es consejo médico".
- **Targets**: "Usar como objetivos diarios", manual adjustment (marked "Ajustados a mano"), "Borrar mis datos de la calculadora".
- **Diary**: energy and macro progress bars against targets, "Quedan N kcal" / "N por encima"; CTA to the calculator when no targets.
- Privacy decision: calculator inputs (sex, height, weight) and targets are **stored only on the device** (not synced) until a server table with explicit health-data consent exists.

### Test results (executed this session)
- typecheck, lint: pass. `npm test`: **133 passing, 2 skipped** (new: 11 calculator tests against hand-computed references — e.g. man 80 kg/180 cm/30 y → BMR 1780, TDEE 2759, target 2760, P128/C389/F77; floor 1320 for 60 kg/165 cm/30 y sedentary woman losing; low-BMI block; high-BMI protein; store test).
- Web E2E: screening (continue disabled until answered, referral path with no numbers, review answers), age from profile, same numbers as the unit tests, lose-moderate 2210 kcal/160 g protein, floor note, low-BMI note, out-of-range height hides the result, save targets, diary shows 760 / 2760 kcal with "Quedan 2000 kcal", manual edit persists after reload, clear data returns to screening; diary regression passes; 0 console errors.
- **Not tested:** native device.

### Pending (founder / professional)
- Professional review (dietitian/doctor) of formulas, floors, protein ranges and copy before commercial release.

### Recommended next action
Data export (GDPR), or food search (needs a data-source decision: Open Food Facts — ODbL, attribution/share-alike; USDA FDC — public domain, US foods).

---

## Session 10 — 2026-12-15 — Supabase via GitHub Actions

### Completed
- Founder chose GitHub Actions to manage the hosted project (no keys in chat, every change in git, approval gate).
- `supabase-check.yml` (read-only, automatic on `supabase/` changes + manual): migration history, `supabase/checks/schema_check.sql` (9 tables: present, RLS, policies, triggers, anon cannot read; 3 functions), dry-run of pending migrations, security advisors. Results as job summary + annotations (readable from the commit's checks). Structure only, never user data (public repo ⇒ public logs).
- `supabase-apply.yml` (manual, `supabase-production` environment approval): `dry-run` / `apply` / `mark-existing` (refuses unless the schema check is all ok).
- Supabase CLI pinned to 3.6.0 (same as devDependency); commands and env vars checked against the installed CLI's own help.

### Test results (executed this session)
- `schema_check.sql` run against a local PostgreSQL with all migrations: 12 rows, all `ok` (expected counts).
- `run-remote.sh` with a stub CLI: annotations/summary written; a missing table makes the job fail.
- Workflow YAML parses. **Not run on GitHub yet** (needs the founder's secrets); not run against the hosted project.

### Founder action
See `supabase/README.md` → "Managing the hosted project from GitHub Actions" (token, DB password, project ref variable, `supabase-production` environment, first run).


## Session 11 — 2026-12-15 — Hosted project verified, migration history, advisor fix

### Completed
- `Supabase check` ran on GitHub against the hosted project (after the founder set the `sbp_` access token): schema check all `ok` (9 tables with RLS and expected policies/triggers, anon cannot read, 3 functions). Confirms the diary SQL applied by hand is correct.
- `Supabase apply` with `mode=mark-existing` (founder-approved): the 3 hand-applied migrations are now recorded in the remote history; dry run reports "Remote database is up to date".
- Security advisors flagged `handle_new_user()` (SECURITY DEFINER sign-up trigger) as callable via `/rest/v1/rpc` by anon and authenticated. New migration `20261215000002_lock_handle_new_user.sql` revokes EXECUTE from public/anon/authenticated (trigger execution does not check EXECUTE). `delete_my_account()` callable by authenticated is intended (GDPR self-erasure, caller-only).
- RLS test 9d: anon and authenticated must not have EXECUTE on `handle_new_user()`.

### Test results (executed this session)
- `npm run test:db`: ALL RLS TESTS PASSED, including 9d and "profiles auto-created on sign-up" (trigger still works). 9d fails without the new migration (checked).
- `npm run test:api`: 2/2 passed.
- `npm run check`: typecheck + lint + jest pass (133 passed, 2 skipped).

### Applied to the hosted project
- `Supabase apply` (`mode=apply`) ran after the founder's approval in the `supabase-production` environment (required reviewer now set). `20261215000002` is recorded in the remote history; dry run: "Remote database is up to date"; schema check all `ok`; security advisors now report only the intended `delete_my_account()` warning.

## Session 12 — 2026-12-15 — Personal data export (GDPR access/portability)

### Completed
- Settings → Privacy → "Exportar mis datos" opens `/data-export`: what is included, health-data warning, what the server also stores, "Crear archivo".
- `src/features/privacy/domain/exportData.ts` (pure): `buildExport` (self-describing JSON `fitgymness-export` v1; workouts → exercises (with catalog name) → sets, routines → exercises, diary; canonical units kg/g/kcal/s; null = not entered; orphans dropped), `summarizeExport`, `serializeExport`, `exportFileName` (local date), `pickPlainData` (no functions / sync bookkeeping).
- `data/exportRepository.ts`: reads all non-deleted rows of the 6 local tables. `data/exportFile.ts` (native: `expo-file-system` `File`/`Paths.cache` + `expo-sharing` share sheet, temp file deleted afterwards) and `exportFile.web.ts` (Blob download).
- `state/useDataExport.ts`: gathers rows + profile/settings/nutrition-goals stores + signed-in account id/email; never logs contents.
- Dependencies: `expo-file-system ~58.0.18`, `expo-sharing ~58.0.24` (Expo SDK versions, both in Expo Go). The `expo-sharing` config plugin added by `expo install` was removed: it only configures receiving shares (disabled by default).
- Privacy card copy updated (accounts and deletion exist now).

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest pass (144 passed, 2 skipped); new `exportData.test.ts` (9) and `exportRepository.test.ts` (1).
- Web E2E (Playwright, scratchpad `e2e-export.js`): onboarding → workout (bench 80 kg × 8) → 2 diary entries, 1 deleted → export downloads `fitgymness-export-2026-12-15.json`; JSON has the workout with Spanish exercise name, only the kept diary entry, profile/settings, no sync fields; status line counts correct; 0 console errors.
- Not tested: native share sheet on a device.

### Known gaps / planned
- Export is built from the device. Server-only records (consent audit trail rows, account creation date) are not included; a server-side export (Edge Function) is planned. Soft-deleted rows kept as sync tombstones are not exported; retention/purge policy still planned.
- CSV export (spreadsheet-friendly) planned.

## Session 13 — 2026-12-15 — Food search (Open Food Facts)

### Decision
- Founder chose Open Food Facts (ODbL). Read the live API docs and terms before coding: search is limited to **10 req/min per IP** ("per user" when calls come from the app), full-text search is only on the legacy `/cgi/search.pl` (Search-a-licious has no country filter), apps must send `User-Agent: AppName/Version (contact)`, reuse requires naming the licence and crediting Open Food Facts with a link.
- **Changed from the plan told to the founder:** calls go **directly from the device**, not through a Supabase proxy. A proxy would put all users behind one IP (10 searches/min for the whole app, risk of an IP ban). Privacy trade-off: OFF sees the search words and the device IP; disclosed on the search screen and in Settings → Privacy. Revisit with a self-hosted OFF mirror if traffic grows.
- Product photos are not used (third-party trademark/packaging rights).

### Completed
- `domain/foodSearch.ts`: `parseOffProduct`/`parseOffSearch` (name in user language, first brand, per-100 g kcal (kJ→kcal only when kcal missing), out-of-range → null, float noise rounded, serving grams only when in g, `needsCheck` when kcal≠kJ, energy≠macros or macros >100 g), `normalizeQuery`, `checkThrottle` (8 per rolling minute), `offProductUrl`, `entryNameFor`. `domain/entryForm.ts`: `formFromProduct`, `originFor` (stays OFF only while nutrient values are the published ones), `numberText`. `domain/dates.ts`: `mealForTime`.
- `data/openFoodFacts.ts`: search on submit, `cc=es`, 10 s timeout, `User-Agent` on native (browsers can't set it), 429 → rateLimited, other non-2xx / HTML gate page → unavailable, network → offline. UA contact: project email chosen by the founder (`OFF_CONTACT`).
- `state/foodSearchStore.ts`: session-only cache (30 queries), throttle, stale-response guard, pick hand-off (nonce).
- Routes: `/food-search` (modal; from "Añadir" → "Buscar alimento", or from the nutrition tab row, which opens a new entry after the pick). Entry form shows OFF attribution + product link, "Revisa la etiqueta" warning, and "se guardará como entrada manual" after editing values. Wellbeing mode hides numbers in results and keeps the published values silently.
- Schema: local migration 5 rebuilds `diary_entries` (CHECK can't be altered in SQLite) adding `source in ('manual','open_food_facts')` + `external_id` (barcode, digits 4–24, required iff OFF). Server migration `20261215000003_diary_food_source.sql` mirrors it. Sync columns + export (`openFoodFactsCode`, ODbL note in the file) updated.
- Nutrition tab: working "Buscar alimento" row; the master-plan "verified basic foods (raw/cooked)" stays planned.

### Bugs found and fixed during the session
- Server CHECK `source = 'open_food_facts' and external_id ~ '...'` let a NULL barcode through (NULL in a CHECK passes). Caught by the new RLS test; fixed with `external_id is not null` before the migration was applied anywhere.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 182 passed, 2 skipped (new: foodSearch 17, openFoodFacts client 4, store 5, entryForm 9, dates 1, migrations 2, diary repository origin 1).
- `npm run test:db`: ALL RLS TESTS PASSED (5 new source/barcode checks).
- `npm run test:api`: 2/2 passed (OFF entry round-trips with its barcode).
- Web E2E (scratchpad `e2e-foodsearch.js`, `e2e-foodsearch-tab.js`):
  - Plain browser request → OFF answers 503 "account required" page → app shows "no responde… añade el alimento a mano". This is expected: OFF gates browser traffic; the native app sends requests like curl.
  - Live OFF with native-style headers (request made from Node with only `User-Agent` + `Accept`): 20 results of 2628 for "pechuga pavo", 2 flagged, prefill name/brand/serving/values, attribution, save, edit → manual note, 0 console errors.
  - Tab entry flow with a replayed real response: pick → new entry (meal by time), grams required when the label has no gram serving, save → back to diary.
- Live OFF reliability: during the session OFF also returned 503 intermittently to identified requests from this sandbox. The app handles it, but search availability depends on OFF.
- Not tested: a real device (iOS/Android network stack), hosted Supabase with the new migration.

### Applied to the hosted project
- `20261215000003` applied via `Supabase apply` after founder approval: recorded in the remote history, "Remote database is up to date", schema check all ok, advisors only the intended `delete_my_account()` warning.

### Pending
- Founder: optionally tell OFF about the app (reuse@openfoodfacts.org asks apps to get in touch); legal review of the privacy note.
- Barcode scanning (P1) can reuse the parser with the product endpoint (15 req/min).

## Session 14 — 2026-12-15 — Barcode scanning (Open Food Facts)

### Completed
- `expo-camera ~58.0.15` (SDK version; included in Expo Go, so no development build is needed to try it — correction of what was told to the founder earlier). Config plugin: camera permission text (ES/EN in one string until iOS permission localisation exists), **microphone off** (`microphonePermission: false`, `recordAudioAndroid: false`); `android.blockedPermissions` removes the storage and audio permissions the plugin adds. Resolved manifest checked with `expo config --type introspect`: CAMERA, INTERNET, VIBRATE, SYSTEM_ALERT_WINDOW (already present before).
- `domain/barcode.ts`: GS1 mod-10 check (EAN-8/13, UPC-A, GTIN-14), UPC-E → UPC-A expansion, `normalizeBarcode` (spaces/dashes allowed; misreads and typos never sent), `LOOKUP_LIMIT` 12/min (OFF allows 15 product reads/min per user). OFF's API pads leading zeros itself (read its barcode-normalisation reference).
- `data/openFoodFacts.ts` `lookupOpenFoodFacts`: API v3 product read with the app identity; `notFound` (404 `product_not_found`) vs `noData` (no name/nutrients) vs outage errors. Fixtures: real v3 responses (found / not found), ODbL attribution in the fixture.
- `foodSearchStore`: `lookup` (validate → cache → throttle → read → becomes the pick), `lookupStatus`, `resetLookup`.
- `/barcode-scan` (modal): camera with food barcode types only (EAN-13/8, UPC-A/E; no QR), one code handled at a time, permission card (ask / open system settings when denied), "Escanear otro", typed-code fallback (the only option on web), not-found → "Añadir a mano", privacy note, ODbL attribution. Entry points: "Escanear código" next to "Buscar alimento" in the entry form, and the nutrition tab row (no longer "planned").

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 194 passed, 2 skipped (new: barcode 6, lookup client 2, store lookup 4).
- Web E2E (scratchpad `e2e-barcode.js`, live OFF via Node with native-style headers): typed invalid code rejected with 0 OFF calls; `8480000057105` → 200 → entry prefilled (meal kept, 100 g serving, attribution) → saved; `8480000999993` → 404 → "no está en Open Food Facts" → "Añadir a mano" opens an empty entry; 0 console errors.
- **Not tested:** the camera itself and the permission flow (needs a phone).

### Pending
- Founder: try "Escanear código" on the iPhone with Expo Go (the permission prompt there shows Expo Go's own text; ours applies to the built app).
- iOS permission text localisation (one ES/EN string for now).

## Session 15 — 2026-12-15 — CSV export (spreadsheets)

### Completed
- `privacy/domain/csvExport.ts` (pure): two tables built from the same document as the JSON export — **workout sets** (one row per set; discarded workouts skipped; set number 1-based) and **nutrition diary** (one row per food, with the Open Food Facts code when the entry came from OFF).
- Format follows the app language: Spanish → `;` separator and decimal comma (what Excel in Spanish expects); English → `,` and `.`. UTF-8 BOM so accents open correctly in Excel; CRLF line ends; RFC 4180 quoting; numbers rounded to 2 decimals; unknown values are empty cells, never 0.
- CSV/formula injection guard: text cells starting with `= + - @`, tab or CR get a leading `'` (food and workout names are user text).
- File delivery now takes the MIME type (`text/csv` + UTI `public.comma-separated-values-text` on iOS; JSON unchanged). File names: `fitgymness-workouts-YYYY-MM-DD.csv`, `fitgymness-diary-YYYY-MM-DD.csv`.
- `useDataExport().run(kind)`; export screen has a "Para hojas de cálculo (CSV)" card with two buttons and a format note; status shows the row count. i18n ES/EN for column headers, labels and source (`Open Food Facts (ODbL)`).

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 202 passed, 2 skipped (new: csvExport 8).
- Web E2E (scratchpad `e2e-export-csv.js`, Spanish): both files downloaded with BOM + CRLF + `;`; a name with `;` and quotes is quoted correctly; a food named `=1+1` is written as `'=1+1`; the deleted entry is excluded; 0 console errors.
- **Not tested:** share sheet on a device; opening the files in Excel/Numbers (format chosen to match Excel's Spanish locale, not verified in Excel here).

## Session 16 — 2026-12-15 — Verified basic foods (Anses-Ciqual 2025)

### Data source decision
- **Anses-Ciqual 2025** (French Agency for Food, Environmental and Occupational Health & Safety): official food composition table, 3,484 foods, raw/cooked explicit, per 100 g of edible portion. Chosen over USDA (US foods) and BEDCA (reuse terms unclear).
- Licence read on the official download page and documentation (§1): Open Licence; reuse allowed (commercial included) if the data is not altered, its sense is not distorted, and the source and version date are cited: "Anses. 2025. Ciqual French food composition table". Version file: `Table_Ciqual_2025_ENG_2025_11_03.xlsx` (sha256 `021d80f2…778b0`), downloaded from ciqual.anses.fr (hosts added to the cloud environment with founder approval).
- Columns used: energy per EU Regulation 1169/2011 (kcal) and **crude protein N × 6.25** (the pair used on EU labels, consistent with Open Food Facts), carbohydrate, fat.
- Value conventions from the documentation: "-" = unknown (kept null, never 0); "traces" and "< x" kept as published for display and **counted as 0 in the diary** (the app says so on the entry).

### Completed
- `scripts/ciqual/selection.tsv` (161 curated basic foods: code, group, raw/cooked/as-sold, Spanish name) + `scripts/ciqual/build.py` (checks the file checksum, copies values unchanged, fails on missing codes or missing energy) → `src/features/nutrition/domain/ciqualFoods.generated.ts`. The Excel file is not committed.
- `domain/basicFoods.ts`: accent-insensitive prefix search over Spanish + official English names, group filter, value display, form prefill (per 100 g, grams required).
- Diary source `ciqual` with `external_id` = Ciqual food code: SQLite migration 6 (table rebuild, rows kept) and `supabase/migrations/20261215000004_diary_ciqual_source.sql` + RLS test 9f. Entry origin generalised (`SourceBaseline`): stays Ciqual while the published values are unchanged, otherwise manual.
- `/basic-foods` modal (search, group chips, raw/cooked badge, values as published with "< 0,5 g"/"trazas", citation + licence card, link to ciqual.anses.fr); entry form "Alimentos básicos" button; nutrition tab row (no longer "planned"). Export JSON/CSV gain `ciqualCode`.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 219 passed, 2 skipped (new: basicFoods 13 incl. dataset ↔ selection sync and spot checks against the official file, migration 6 ×2, repository, entry origin).
- `npm run test:db`: ALL RLS TESTS PASSED (incl. 9f: Ciqual code stored; null / non-numeric / 7-digit codes rejected).
- `npm run test:api`: 2/2 (a Ciqual entry round-trips with its code; 11 rows pushed/pulled).
- Web E2E (scratchpad `e2e-basicfoods.js`): tab → search "arroz cocido" (3 cooked rices) → prefill 155/3,31/33,2/0,7 → grams required → 200 g = 310 kcal → saved; tomato shows "G < 0,5 g" and the counted-as-0 note; editing fat → manual note, restoring → Ciqual again; English query works; CSV has `Código Ciqual` 9104/20385; **0 requests leave the device**; 0 console errors.
- **Not tested:** on a phone.

### Applied to the hosted project
- `20261215000004` applied via `Supabase apply` after founder approval: recorded in the remote history, schema check all ok, advisors only the intended `delete_my_account()` warning.

### Pending
- Professional review of the Spanish names and of the selection; more foods can be added by editing `selection.tsv` and re-running `build.py`.

## Session 17 — 2026-12-15 — Exercise library v1: filters, detail, favorites

### Completed
- Domain (`exercises/domain/catalog.ts`): filters by difficulty, movement pattern and an id set (favorites) on top of search/muscle/equipment; `activeFilterCount`; `alternativesFor` (same main muscle + movement pattern; same tracking type first, then other equipment, then muscle overlap). Presented as a classification match, not a coaching recommendation.
- Favorites: new synced table `exercise_favorites` — SQLite migration 7 and `supabase/migrations/20261215000005_exercise_favorites.sql` (owner-only RLS, stale-update and server timestamp triggers, exercise id `^[a-z0-9_]{1,64}$`, anon revoked) + RLS test 9g; added to `SYNC_ORDER`/`COLUMNS` and `schema_check.sql`. No server unique constraint: two offline devices may each favorite the same exercise; reads dedupe by exercise id and un-favoriting soft-deletes every live row. `FavoritesRepository` + `useFavoritesStore` (optimistic toggle, reverted on a write error; refreshed after a sync pull).
- Library screen: favorites chip, "More filters" panel (equipment, level, movement type), clear filters, result count, star per row; in browse mode a row opens the new `/exercise-detail` screen (add/routine modes unchanged).
- Detail screen: muscles, equipment, movement, level, tracking, unilateral; favorite toggle; link to progress; alternatives; an explicit notice that there is **no technique guide yet** (nothing unverified is shown).
- Data export (JSON) gains `favoriteExercises` (one per exercise, with catalog name).
- Fixed a brittle migration test that hard-coded the latest schema version.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 229 passed, 2 skipped (new: catalog filters/alternatives, favorites repository ×3, favorites store ×2, favorites push, favorites export).
- `npm run test:db`: ALL RLS TESTS PASSED (incl. 9g: owner-only, stale update ignored, bad ids rejected, anon denied, cascade on account deletion).
- `npm run test:api`: 2/2 (favorites round-trip through PostgREST + RLS; a removed favorite stays removed on the second device; 13 rows).
- Web E2E (scratchpad `e2e-library.js`, ES dark + EN light): 30 → advanced 1 → hinge + barbell 3 → cleared 30; favorite two, favorites view 2, remove one → 1; detail shows classification, technique notice and alternatives; alternative → its own detail → progress link; favorites persist after reload; 0 console errors; 0 external requests.
- **Not tested:** on a phone.

### Applied to the hosted project
- `20261215000005` applied via `Supabase apply` after founder approval: recorded in the remote history; schema check all ok (`exercise_favorites`: RLS on, 4 policies, 2 triggers, no anon read); advisors only the intended `delete_my_account()` warning.

### Pending
- Next slice: custom exercises (synced table, `custom_` ids usable in workouts/routines, name shown in history after deletion).

## Session 18 — 2026-12-15 — Exercise library v1: custom exercises

### Completed
- Domain (`exercises/domain/customExercises.ts`): record type; exercise id = `custom_` + the row UUID without dashes (fits the server's `^[a-z0-9_]{1,64}$`); form validation (name 1–80 after whitespace cleanup, unique among the user's active exercises ignoring accents/case, catalog names may be reused; muscle, equipment, movement and tracking required); `toExercise` (no level assigned, no secondary muscles invented). `Exercise.difficulty` is now nullable; `custom`/`archived` flags.
- Catalog registry: `setCustomExercises` / `libraryExercises`; `getExercise` resolves catalog first, then the user's exercises (deleted ones too, so history keeps names); a custom entry can never shadow a catalog id.
- New synced table `custom_exercises`: SQLite migration 8 and `supabase/migrations/20261215000006_custom_exercises.sql` (owner-only RLS, stale-update + server timestamp triggers, value checks matching the app enums, anon revoked) + RLS test 9h; first in `SYNC_ORDER`; added to `schema_check.sql`.
- `CustomExercisesRepository` + `useCustomExercisesStore` (create/edit/soft delete; tracking type fixed after creation because logged sets depend on it) + `useExerciseLookup` hook so every screen that shows exercise names re-renders when the user's exercises load or change (active workout, routines, summary, progress, history, detail). Loaded at start-up before restoring an in-progress workout, and again after a sync pull.
- UI: "Crear ejercicio" in the library (all modes); `/exercise-custom` form (wrapping chip groups, inline errors); custom rows marked "Tuyo"; detail screen shows Edit/Delete for the user's own exercises, an honest notice (no level or technique guide), and hides fields the app never asked for.
- Data export (JSON) gains `customExercises` with the id workouts use.
- Fixed a pull-engine test whose fake source answered every table with a routine row.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 244 passed, 2 skipped (new: custom exercise domain 10, repository 2, store 2, export 1).
- `npm run test:db`: ALL RLS TESTS PASSED (incl. 9h: owner-only, stale update ignored, unknown muscle/equipment/movement/tracking and bad names rejected, anon denied, cascade on account deletion).
- `npm run test:api`: 2/2 (a custom exercise and a workout using it round-trip through PostgREST + RLS; 15 rows).
- Web E2E (scratchpad `e2e-custom.js`): empty save shows 4 errors → create "  Press   Hammer  " (saved as "Press Hammer") → listed as "Pecho · Máquina · Tuyo" → duplicate name rejected → detail shows custom notice, no level, alternatives from the catalog → edit (tracking locked) → added to a free workout → deleted: gone from the library, the workout still shows its name after a reload; 0 console errors; 0 external requests. `e2e-library.js` re-run: still passes.
- **Not tested:** on a phone.

### Applied to the hosted project
- `20261215000006` applied via `Supabase apply` after founder approval: recorded in the remote history; schema check all ok (`custom_exercises`: RLS on, 4 policies, 2 triggers, no anon read); advisors only the intended `delete_my_account()` warning.

### Pending
- Technique guides and media: blocked until written and professionally reviewed content exists.

## Session 19 — 2026-12-15 — Home dashboard v1 (real cards, reorder/hide)

### Completed
- Domain (`features/home/domain/homeCards.ts`): five real cards (`workout`, `nutrition`, `quickLog`, `week`, `lastWorkout`), layout normalisation for stored layouts (unknown ids dropped, duplicates removed, new cards inserted at their default position), move up/down, hide/show with at least one card always visible.
- `useHomeLayoutStore` (persisted on the device; repaired on rehydrate). `useTodayDiary` hook: today's entries whatever day the Nutrition tab shows; reloads on focus and when the diary changes.
- Home screen rebuilt from the layout: today's workout (resume banner, free start, up to 3 latest routines), today's nutrition (real totals vs targets; wellbeing mode shows only how many foods were logged; empty state with an add button), quick log (manual entry, basic foods, barcode — all real flows for today), week consistency, last workout (duration, exercises, sets; volume hidden in wellbeing mode). Removed the "planned" teasers (photo/AI log, Power Level, hydration) from Home: they showed no data; they stay in the ROADMAP.
- `/home-cards` screen: arrows to reorder (screen-reader friendly), switch to show/hide, restore default.
- Fix (also on the Nutrition tab): a nutrient total that no logged food has a value for now shows "—" instead of "0 g", with a note that totals are a minimum when some values are missing (`coverage`, `macrosIncomplete`).

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 251 passed, 2 skipped (new: home layout 4, layout store 2, nutrient coverage 1).
- Web E2E (scratchpad `e2e-home.js`): empty Home shows honest empty states → quick manual entry → Home shows 233 kcal, protein 8 g, carbs/fat "—" with the note → free workout with one set → last-workout card and "1 sesión" → hide quick log and move last workout up → order persists after reload → hiding all but one locks the last switch → restore default → wellbeing mode shows "Hoy has registrado 1 alimento." and no numbers; 0 console errors; 0 external requests. `e2e-basicfoods.js` re-run: passes.
- No server or schema change in this session.
- **Not tested:** on a phone.

## Session 20 — 2026-12-15 — Personal records (bests, history, recent)

### Decision
- Personal records are **derived, not stored**: computed from completed (non-warm-up) sets with the same `detectPersonalRecords` rules used at the end of a workout. Editing or deleting a workout, on any device after sync, updates them automatically; no SQLite migration and no server table. The future Power XP ledger (idempotent rewards) is a separate piece.

### Completed
- Domain (`features/workouts/domain/records.ts`): `recordTimeline` (replays sessions in order), `personalBests` (max weight with its reps, estimated 1RM with the set it came from, max reps / max duration; earliest session wins ties; distance tracking has no bests yet), `recentRecords` across exercises.
- Repository: `getAllProgressSets()` (completed sessions and sets, in order). Hooks: `useExerciseProgress` also returns the sets; `useRecentRecords(limit)`.
- Shared `RecordCard` (summary screen now uses it). Exercise progress screen: "Tus mejores marcas", "Historial de récords" (newest first, max 20) and a note explaining how they are computed (Epley estimate, not a measurement). Progress tab: "Récords recientes" (tap opens the exercise), with empty and error states. i18n ES/EN.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 258 passed, 2 skipped (new: records domain 7; repository query covered in `workoutRepository.test.ts`).
- Web E2E (scratchpad `e2e-records.js`): empty state → 80×5 gives no record → 82.5×5 gives max weight and e1RM → 80×8 gives more reps with 80 kg and e1RM → Progress tab lists 4 recent records and opens the exercise → bests and history correct; 0 console errors; 0 external requests.
- No server or schema change.
- **Not tested:** on a phone.

### Known gaps
- No UI yet to edit or delete a completed workout (records would follow automatically).
- `formatWeight` shows a decimal point in Spanish ("93.3 kg").

## Session 21 — 2026-12-15 — Edit and delete finished workouts

### Completed
- Repository: `deleteCompletedSession(id)` soft-deletes a finished session with its exercises and sets in one transaction (tombstones sync to every device); refuses active or missing sessions. Existing set/exercise/name/notes writes are reused for edits.
- `useSessionEditStore`: loads only finished sessions, shares the active workout's write queue (`enqueueWorkoutWrite`), re-reads the session and refreshes history after every write, so volume, stats and the derived personal records follow.
- `ExerciseBlock` accepts optional `actions` so the same set editor works for a finished workout (no "previous" column or routine targets there).
- New route `/workout/session?id=`: read-only view (date, stats, completed sets per exercise, unmarked sets noted as not counted, notes) → "Editar" mode (name, sets, add/remove/reorder exercises via the library with `mode=session`, notes) → delete with confirmation. Workout history rows (Gym and Progress tabs) now open it.
- i18n ES/EN (`pastWorkout.*`, `common.edit`).

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 260 passed, 2 skipped (new: repository edit/delete 1, edit store 1).
- Web E2E (scratchpad `e2e-past.js`): two workouts (80×5, 82.5×5) → 2 recent records → open the second from history → read-only "1. 82.5 kg × 5" → edit: rename, 82.5 → 75 kg, add an exercise from the library → back on the workout with the new exercise (unmarked, not counted) → recent records disappear (75 kg is no longer a record) and the history row shows the new name and 375 kg → delete → history has 1 workout, records empty → unknown id shows "no longer exists"; 0 console errors; 0 external requests. `e2e-records.js` re-run (active workout path after the `ExerciseBlock` change): passes.
- No server or schema change.
- **Not tested:** on a phone.

### Pending
- Editing a workout's date/time; the summary shown right after finishing still lists the records detected at that moment.

## Session 22 — 2026-12-15 — Supersets and notes per exercise

### Completed
- Model: nullable `superset_id` on `workout_exercises` and `routine_exercises` (SQLite migration 9; Supabase `20261215000007_supersets.sql`, uuid, no FK: it only groups rows inside one session/routine). Synced (`COLUMNS`), exported in the JSON export (`supersetId`).
- Domain (`workouts/domain/supersets.ts`): a superset is a run of ADJACENT exercises sharing an id (≥2); a stale lone id is a plain exercise, so stored data can never describe an impossible superset. `linkWithNext` (merges into tri-sets), `unlink` (splits a superset with a fresh id for the second half), `restAfterSet` (rest only after the last exercise of a superset), labels A, B…
- Active workout: "Superserie con el siguiente" / "Quitar de la superserie", superset badge with position and a hint; marking a set done inside a superset does not start the rest timer, the last exercise does. Routines: same link/unlink in the editor; starting a routine carries its supersets; "save workout as routine" keeps only real supersets of the session.
- Notes per exercise (column existed, no UI): "Añadir nota" in the active and finished workout editors (saved on blur), shown in the finished workout view.
- Schema check now also reports the two new columns.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 275 passed, 2 skipped (new: supersets domain 11, routine-from-session supersets 1, workout repository 1, routine repository 1, store flow 1).
- `npm run test:db`: ALL RLS TESTS PASSED (new 9i: owner-only, stale update ignored, non-uuid rejected).
- `npm run test:api`: 2/2 (superset ids and exercise notes round-trip for workouts and routines).
- Schema check SQL run against a local database with all migrations: new column rows `ok`.
- Web E2E (scratchpad `e2e-superset.js`, `e2e-superset-routine.js`): link bench + row → badges "Superserie A · 1/2, 2/2" → first set done: no rest; second: rest 2:00 → note "Asiento en 4" survives a reload → finished workout view shows badges and note → unlink in edit mode removes them; routine editor link → saved → starting the routine shows the superset. `e2e-past.js` and `e2e-records.js` re-run: pass. 0 console errors, 0 external requests.
- **Not tested:** on a phone. **Not applied:** the server migration (needs the founder's approval in the `supabase-production` environment). Until it is applied, a push from this app version stops at the first pending routine/workout exercise row, so the tables after it in `SYNC_ORDER` (sets, diary, favorites, custom exercises) also wait; rows stay `pending` on the device and go up on the next sync after the apply. Nothing is lost.

### Pending
- Unilateral UI (left/right). Showing last session's exercise note as a hint.

### Applied to the hosted project (Session 22)
- `20261215000007` applied via `Supabase apply` (run 49641867269) after founder approval: recorded in the remote history; schema check all ok, including `col:workout_exercises.superset_id` and `col:routine_exercises.superset_id`; advisors only the intended `delete_my_account()` warning. Sync from this app version is unblocked.

## Session 23 — 2026-12-15 — Unilateral exercises (left/right)

### Decision
- A set records an optional side (`left` / `right`; null = both sides or not recorded) instead of separate left/right numbers in one set: each side keeps its own weight, reps, effort and completion, and volume, progress and records keep working unchanged (each side's set counts as a set).
- The side selector sits on its own line under each set of a unilateral exercise: the set row has no room for it without dropping the "previous" column on a 390 pt screen.

### Completed
- Schema: `workout_sets.side` and `custom_exercises.unilateral` (SQLite migration 10; Supabase `20261215000008_unilateral.sql`, with a check on side values). Synced (`COLUMNS`, boolean mapping for `unilateral` both ways), JSON export (`side`, `unilateral`) and CSV export (new "Lado" column, localised).
- Domain (`workouts/domain/sides.ts`): `nextSide` (left → right → left), `toggleSide`, `sideBalance` (completed non-warm-up sets per side). Repository: adding a set after a left/right set pre-selects the other side; routines pre-fill last time's side by position and keep alternating beyond it (`planSets`).
- UI: "Lado: Izquierdo | Derecho" radio chips under each set of unilateral exercises (catalog flag, or custom exercises marked "Un lado cada vez"); per-side count shown when sides are uneven; finished workout view shows the side; custom exercise form has the "Un lado cada vez" switch (editable later); exercise detail shows the flag for custom exercises too.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 280 passed, 2 skipped (new: sides domain 3, planSets sides 1, repository sides 1; export, CSV, pull mapping and custom exercise tests extended).
- `npm run test:db`: ALL RLS TESTS PASSED (new 9j: side recorded, unilateral flag, default false, owner-only, unknown side rejected).
- `npm run test:api`: 2/2 (a set's side and a unilateral custom exercise round-trip).
- Schema check SQL against a local database with all migrations: the 4 column rows `ok`.
- Web E2E (scratchpad `e2e-unilateral.js`): only the one-arm row shows the side selector → left set done → "Añadir serie" pre-selects Derecho, then Izquierdo → "Series hechas: izquierdo 2 · derecho 1" → finished workout lists "30 kg × 10 · izquierdo/derecho" → custom exercise created with "Un lado cada vez" shows it in its detail. `e2e-custom.js`, `e2e-superset.js` re-run: pass. 0 console errors, 0 external requests.
- **Not tested:** on a phone. **Not applied:** the server migration (needs the founder's approval). Until it is applied, a push from this version stops at the first pending set or custom exercise row (rows stay pending on the device; nothing is lost).

### Applied to the hosted project (Session 23)
- `20261215000008` applied via `Supabase apply` (run 49650124208) after founder approval: schema check all ok, including `col:workout_sets.side` and `col:custom_exercises.unilateral`; advisors only the intended `delete_my_account()` warning. Sync from this app version is unblocked.

## Session 24 — 2026-12-15 — Basic statistics

### Completed
- Fix: the Progress tab totals ("Entrenos", "Series", "Volumen total") only counted the last 30 workouts (the history list). They now come from every completed workout on the device for the chosen period.
- Domain (`workouts/domain/stats.ts`, pure, `now` injected, Monday-based local weeks): totals, total and average duration (workouts without an end time are left out of the average, never invented), "weeks trained N of M" (consistency without streaks, per the no-guilt principle), weekly buckets including empty weeks (chart capped at 26 weeks, totals never capped), sets per primary muscle (a set counts once for each primary muscle; warm-ups and unfinished sets excluded; sets of exercises unknown on the device are reported, not dropped silently).
- Repository `getStatsData(since)`; hook `useTrainingStats(period)` recomputed when history or custom exercises change.
- Progress tab "Resumen": period selector (4 semanas / 12 semanas / Todo), totals card, "Por semana" bar chart with a Entrenos / Volumen toggle (one measure at a time: no dual axis), "Series por músculo" horizontal bars (one hue, values in text ink), screen-reader summaries for both charts, empty and error states.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 286 passed, 2 skipped (new: stats domain 5, repository stats query 1).
- Web E2E (scratchpad `e2e-stats.js`): empty state → bench 80×5 ×2 and walking lunge 20×12 ×2 → 4 weeks: 2 workouts, 4 sets, 1280 kg, "1 de 4" weeks; chart summary "… 14 dic: 2", volume "14 dic: 1280 kg"; muscles Pecho 2, Glúteos 2, Cuádriceps 2; "Todo" → "1 de 1"; 0 console errors, 0 external requests.
- No server or schema change. **Not tested:** on a phone.

## Session 25 — 2026-12-15 — Weekly routine calendar

### Completed
- Schema: `routines.weekdays`, a 7-bit mask (bit 0 = Monday … bit 6 = Sunday, 0 = not planned) with a 0–127 check (SQLite migration 11; Supabase `20261215000009_routine_weekdays.sql`, `smallint not null default 0`). Synced with the routine row (`COLUMNS.routines`, numeric on pull). Added to the schema check and to the JSON export as `plannedWeekdays` (`["monday", …]`), readable instead of a bitmask.
- Sync hardening: a pulled row without a newer NOT NULL column (`weekdays`, `unilateral`) now gets the local default instead of failing the insert. This happens when the server has not yet run the matching migration (`select('*')` returns no such field).
- Domain (`routines/domain/weekdays.ts`, pure, `now` injected): mask helpers (normalize, toggle, list), `buildWeekPlan` (current local week Monday → Sunday; a planned routine is "done" only if a completed workout was started from it on that day; any workout marks the day as trained), `pendingToday`.
- Workouts store keeps this week's completed sessions with their routine id (`completedSessionsSince`); `weekDates` derived from it.
- UI: day toggles L M X J V S D in the routine editor (checkbox role, full day name as label, 44 pt); routine list shows "Días: …"; Gym "Esta semana" (shown once there is a routine: planning hint when no routine has days, otherwise seven rows with today highlighted, "Hecha" mark, Start button for today's pending routines, missed days shown neutrally with no failure mark); Home workout card shows "Hoy toca: <rutina>" first and "Hoy ya has hecho lo planificado" when done. The date is re-checked on focus, so the plan moves on after midnight.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 296 passed, 2 skipped (new: weekdays domain 8, repository weekdays 1, pull default 1; export test extended).
- `npm run test:db`: ALL RLS TESTS PASSED (new 9k: default 0, owner update, other user blocked, 128 and −1 rejected).
- `npm run test:api` (PostgREST): 2/2, the round trip now carries `weekdays`.
- Schema check SQL against a local database with all migrations: 5 column rows `ok` (including `routines.weekdays`).
- Web E2E (scratchpad `e2e-weekplan.js`, Madrid time, Tuesday): no section without routines → planning hint with an unplanned routine → "Pierna" planned on Tuesday (chip checked) → Gym row "Hoy, martes: Pierna, planificada", Monday "sin rutina planificada", caption "Días: mar" → Home "Hoy toca: Pierna" above free workout and a "Brazos" shortcut → workout done → Home "Hoy ya has hecho lo planificado", Gym "Hecha" → unplanning Tuesday brings the hint back; 0 console errors, 0 external requests. Fixed during E2E: day chips needed `aria-checked` on web.
- **Not tested:** on a phone.
- 2026-12-16: server migration `20261215000009_routine_weekdays.sql` applied after founder approval (workflow run 49795625960, success). Schema check: `col:routines.weekdays` ok, no MISSING rows; advisors: only the expected `delete_my_account` warning.

## Session 26 — 2026-12-16 — Encrypted session storage

### Context
- Founder ran the app on the iPhone with Expo Go. First attempt: white screen with no "iOS Bundling" line in the terminal (the Expo login prompt interrupted the first request; local-network permission and `--tunnel` given as fallbacks). After retrying it works.

### Completed
- `src/lib/encryptedStorage.ts` (pure, dependencies injected): the Supabase session is encrypted with AES-256-GCM before it reaches expo-sqlite localStorage. The value is bound to its storage name (GCM additional data). One key per install, shared by concurrent callers, with a retry after a keychain error.
  - Plaintext sessions from older versions are migrated in place, so the update does not sign the user out.
  - Undecryptable values are deleted and treated as "no session": this covers a key lost on a new phone, tampering and a swapped name.
  - If encryption fails, nothing is written in plaintext (fail closed; the session stays in memory).
  - Own UTF-8 encode/decode, so it does not depend on TextEncoder.
- `src/lib/sessionStorage.ts`:
  - iOS/Android use `expo-crypto` AES (`AESEncryptionKey`, `aesEncryptAsync`/`aesDecryptAsync`, combined IV+ciphertext+tag) with the key in `expo-secure-store` (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: not in backups, not moved to another device).
  - Web keeps plain localStorage (no secure key store in browsers; the web build is a development aid).
- Dependency: `expo-secure-store ~58.0.4` (SDK version, in Expo Go). Config plugin with `faceIDPermission: false` (no biometrics used, so no Face ID permission). Android backup/extraction rules from the plugin keep the store out of backups (checked with `expo config --type introspect`).

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 303 passed, 2 skipped (new: encrypted storage 6, UTF-8 1).
  - The tests use Node's real AES-GCM and cover: round trip with no token text in storage, a single key, plaintext migration, swapped name / tampered / lost key → null and deleted, fail closed, keychain retry, and UTF-8 parity with TextEncoder.
- iOS bundle export: OK. Web E2E `e2e-weekplan.js` (adjusted to Wednesday): all checks pass, 0 errors.
- **Not tested:** on a device. Founder check on the iPhone:
  1. after updating, the user is still signed in (plaintext migration);
  2. close and reopen the app: still signed in;
  3. sign out and sign in again.

## Session 27 — 2026-12-16 — Polish slices (no phone needed)

The founder asked to continue with work that does not need the phone. No schema or server change in this session.

### Completed
- **Weights in the user's language:** `formatWeight(kg, unit, language)` uses Intl (82,5 kg and 12.800 kg in Spanish). Editable fields use `formatWeightInput` without grouping, so a value always parses back (1280,5). All display sites pass the UI language. The calculator weight field no longer patches the separator by hand.
- **Last note as a hint:** while logging, each exercise shows "Nota anterior (14 dic): …". The note is the most recent non-empty note from a completed workout, never from the current one (`getPreviousNote`, store `previousNotes`). It is not shown when editing a past workout.
- **Edit date, start time and duration of a finished workout:**
  - Pure validation in `sessionTimes.ts`: 24-hour time (`18:30` or `18.30`); duration 1–720 minutes, or empty for unknown; never in the future, including the end time; DST-gap times rejected.
  - Repository `setSessionTimes` moves the set completion times by the same offset, in one transaction, and only for completed workouts.
  - Editor in the past-workout edit mode: day back/forward (forward blocked at today), start and duration fields, and a "Guardar fecha y hora" button. "Listo" also saves and stays open on an error.
- **Export includes server records:** when signed in, the JSON export adds `serverRecords` with the consent history (type, granted, document version, time; RLS returns only the caller's rows) and the account creation date.
  - Offline, timeout or server error: `"status": "unavailable"`, with a warning on screen telling the user to export again online. The history is never shown as empty.
  - Signed out: `"notSignedIn"`. CSV exports are unchanged.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 316 passed, 3 skipped (the third skipped test is the new API test, which runs only under `test:api`). New: localized weights 2, previous note 1, session times 8, set-times repository 1, export server records 1.
- `npm run test:api` (PostgREST + RLS): 3/3. New: consent history returns only the caller's rows, timestamps normalized, a failing client gives "unavailable".
- Web E2E:
  - `e2e-records.js`: records read "82,5 kg", "101,3 kg", "+2,5 kg".
  - `e2e-stats.js`: pass.
  - `e2e-prevnote.js`: the note from the first workout shows in the second; the weight field shows "82,5".
  - `e2e-times.js` (Madrid):
    - save disabled until there is a change; next day disabled today;
    - future and bad-time errors shown;
    - moved to Monday 18:30 for 75 min → header, duration 1:15:00 and history row updated.
  - `e2e-export2.js`: signed out → `serverRecords: notSignedIn`.
  - Regressions `e2e-superset.js`, `e2e-unilateral.js`, `e2e-past.js`, `e2e-weekplan.js`: pass. 0 console errors and 0 external requests in all.
  - Fixed during E2E: the time field was invisible inside a card (same background); the editor no longer uses a card.
- **Not tested:** on a phone. The signed-in export path was tested against PostgREST only, not the hosted project.

## Session 28 — 2026-12-16 — Routine folders

### Decision
- A folder is a name stored on each routine (`routines.folder`, '' = none), not a separate table.
  - It syncs with the routine row: no new table, RLS or sync order.
  - Renaming a folder updates its routines; there are no empty folders.
  - Names match regardless of case and accents ("pierna" files into "Pierna").

### Completed
- Schema: SQLite migration 12 and Supabase `20261216000001_routine_folders.sql` (`text not null default ''`, at most 40 characters).
  - Added to `COLUMNS.routines`, to the pull defaults (a server without the column gives ''), to the schema check and to the JSON export (`folder`).
- Domain `routines/domain/folders.ts`:
  - `normalizeFolderName` (trim, collapse spaces, at most 40);
  - `folderKey` (case/accent-insensitive);
  - `folderNames`, `resolveFolderName` (reuses the existing spelling);
  - `groupByFolder` (folders alphabetical, order kept inside, unfiled last).
- Repository: `folder` on list/get/save; `renameFolder(from, to)` in one transaction (`to = ''` takes routines out). Only changed rows are re-queued for sync.
- UI:
  - Routine editor: "Carpeta (opcional)" field with chips of the existing folders plus "Ninguna".
  - Gym routine list: grouped by folder once any folder exists. Collapsible headers with count (`aria-expanded`) and "Sin carpeta" last.
  - "⋯" opens the new `/routine/folder` screen:
    - rename;
    - merge into an existing folder, after a confirmation;
    - "Quitar carpeta", which moves routines to "Sin carpeta" and never deletes them.
- Fix found by E2E: the routine editor and the folder screen now load the routine list when opened directly. Before, the existing folders were missing.

### Test results (executed this session)
- `npm run check`: typecheck, lint, jest — 323 passed, 3 skipped (new: folders domain 6, repository folders 1; pull default and export tests extended).
- `npm run test:db`: ALL RLS TESTS PASSED (new 9l: default '', owner update, other user blocked, 41 characters rejected).
- `npm run test:api`: 3/3, the round trip carries `folder`.
- Schema check SQL on a local database with all migrations: `col:routines.folder` ok.
- Web E2E `e2e-folders.js`:
  - no headers without folders;
  - "  pierna ", "PIERNA" and the chip → one folder with 3 routines, plus "Sin carpeta" 1;
  - collapse hides routines;
  - rename to "Tren inferior";
  - "Quitar carpeta" → no headers, 4 routines still listed;
  - 0 errors, 0 external requests.
  - Regressions `e2e-weekplan.js` and `e2e-superset-routine.js`: pass.
- **Not tested:** on a phone.
- 2026-12-16: server migration `20261216000001_routine_folders.sql` applied after founder approval (workflow run 49820525349, success). Schema check: `col:routines.folder` ok, no MISSING rows; advisors: only the expected `delete_my_account` warning.


## Session 29 — 2026-12-16 — Onboarding v2 part 1: "My equipment"
- **Implemented:**
  - `profile.ts`: `SELECTABLE_EQUIPMENT`, `normalizeEquipment`, `availableEquipment` (bodyweight/none always count; null when nothing declared), `withPreferenceDefaults`; `TrainingPreferences.equipment`.
  - Profile store persist v2 with migration (old installs get `equipment: []`).
  - Sync: push/pull `training_preferences.equipment` (column already existed on the server; **no migration**), normalized on pull.
  - Catalog filter `availableEquipment`; library chip "Con mi equipo" shown only when equipment was declared; cleared by "Quitar filtros".
  - Onboarding training step (also `/onboarding?mode=edit`): optional equipment chips. i18n ES/EN.
- **Tested:** `npm run check` (328 pass, 3 skipped); lint clean; web E2E `e2e-equipment.js` (declare Mancuerna → library "press" shows only dumbbell presses, barbell hidden), 0 errors, 0 external requests; regressions `e2e-weekplan`, `e2e-folders` pass.
- **Not tested:** on a phone; sync of equipment against the hosted project (covered by existing column, not exercised live).
- **Next:** remaining Onboarding v2 parts (preferred/avoided exercises, diet, allergies, budget, schedules, sleep) — these need server migrations and founder approval.

## Session 30 — 2026-12-16 — Onboarding v2 part 2: preferred / avoided exercises
- **Decision:** "preferred exercises" = the existing favorites (already synced); no second list. Only "avoided" is new. Favorite and avoided are exclusive: setting one clears the other.
- **Implemented:**
  - `profile.ts`: `avoidedExercises` in `TrainingPreferences`, `normalizeExerciseIds` (trim, dedupe, ≤80 chars, cap 300), `toggleAvoided` (refuses beyond the cap). Profile store persist v3.
  - Sync push/pull `training_preferences.avoided_exercises` (sanitized on pull).
  - Catalog: `excludeIds` filter; `alternativesFor(..., avoided)` ranks avoided alternatives last instead of dropping them.
  - Exercise detail: "Evitar" / "Dejar de evitar" button, note, avoided alternatives tagged. Library: "Evitado" tag and "Ocultar evitados" chip (only when the list is non-empty). Onboarding/preferences: explanation + avoided count. i18n ES/EN.
  - Fix (pre-existing, web only): `/onboarding` now waits for persisted stores to hydrate, so a direct visit in edit mode can no longer start from (and save) empty preferences.
  - Server: `supabase/migrations/20261216000002_avoided_exercises.sql` (`text[] not null default '{}'`, ≤300 entries); RLS test 9m; schema check column.
- **Tested:** `npm run check` (336 pass, 3 skipped); lint; `test:db` ALL PASSED (9m); `test:api` 3/3; schema check `avoided_exercises` ok; web E2E `e2e-avoid.js` (favorite→avoid clears favorite, alternatives order + tag, library tag + hide, preferences count), regressions `e2e-equipment`, `e2e-weekplan`, `e2e-folders`, `e2e-records`: 0 errors, 0 external requests.
- **Not done yet:** hosted migration (needs founder approval). Until it is applied, a signed-in sync from this build stops at the profile upload (unknown column) and retries later; local data stays pending, nothing is lost. Apply before using sync with this build.
- **Not tested:** on a phone.
- 2026-12-16: server migration `20261216000002_avoided_exercises.sql` applied after founder approval (workflow run 49825830857, success). Schema check: `col:training_preferences.avoided_exercises` ok, no MISSING rows; advisors: only the expected `delete_my_account` warning.

## Session 31 — 2026-12-16 — Onboarding v2 part 3: diet and allergies
- **Implemented:**
  - `src/features/nutrition/domain/dietary.ts`: the 14 EU-regulated allergens (Reg. 1169/2011 Annex II) mapped to OFF taxonomy ids (checked against `taxonomies/food/allergens.txt`), diets (omnivore / vegetarian / vegan / pescatarian), `parseDietaryInfo` (OFF `allergens_tags`, `traces_tags`, `ingredients_analysis_tags`), `checkDietary`, `hasDietaryWarning`.
  - OFF requests now ask for those three fields; `FoodProduct.dietary`.
  - `TrainingPreferences.diet` + `allergens` (profile store v4), synced (`training_preferences.diet`, `allergens`), only with cloud consent like all sync.
  - Onboarding step 6 "Alimentación" (also in preferences edit): diet chips, allergen chips, note that warnings are a help, not a guarantee.
  - `DietaryNotice`: search rows show "Contiene / Puede contener / No es vegano según OFF" for the user's own allergens/diet only (also in the a11y label); the diary entry shows the same under the food name plus "Revisa siempre la etiqueta"; when OFF declares nothing it says so without calling the product safe; Ciqual (generic) foods say they have no allergen data. Pescatarian/omnivore never produce warnings (OFF has no data to judge them). Shown in wellbeing mode too (safety, not numbers).
  - Server: `supabase/migrations/20261216000003_diet_allergens.sql` (diet check, allergens subset check); RLS test 9n; schema check columns.
- **Tested:** `npm run check` (347 pass, 3 skipped); lint; `test:db` ALL PASSED (9n); `test:api` 3/3; schema check ok; web E2E `e2e-diet.js` with a **test fixture** OFF response (not real data): onboarding step, search warnings, entry warnings, "nothing declared" note, generic-food note; 0 errors. E2E scripts updated for the extra onboarding step; regressions `e2e-foodsearch` (real OFF search, 20 results, parsed with the new fields), `e2e-barcode`, `e2e-basicfoods`, `e2e-diary`, `e2e-equipment`, `e2e-avoid`, `e2e-weekplan`, `e2e-export2`: 0 errors.
- **Not tested:** real OFF responses with allergen fields in the app (fields verified against OFF taxonomy only); on a phone.
- **Pending:** hosted migration (founder approval). Until applied, signed-in sync from this build stops at the profile upload and retries; nothing is lost.
- 2026-12-16: server migration `20261216000003_diet_allergens.sql` applied after founder approval (workflow run 49832400432, success). Schema check: `col:training_preferences.diet` and `.allergens` ok, no MISSING rows; advisors: only the expected `delete_my_account` warning.

## Session 32 — 2026-12-16 — Onboarding v2 part 4: "Your day" (budget, schedules, sleep)
- **Data-minimisation note:** nothing uses these answers yet (meal plans and reminders are Planned). They are all optional, the step says what they are for, and the only immediate use is showing the time in bed. No sleep or health advice is given.
- **Implemented:**
  - `src/features/onboarding/domain/dailyRoutine.ts`: food budget (tight / moderate / flexible — qualitative, no currency), cooking minutes (5–180, chips 15/30/45/60+), household size (1–10, chips 1–6+), meals per day (1–8, chips 2–6), training time (morning / midday / afternoon / evening / varies), bedtime and wake-up as minutes after midnight, `minutesFromClock`, `clockFromMinutes`, `sleepDurationMinutes` (crosses midnight). `normalizeDailyRoutine` in profile.ts; profile store v5.
  - Sync push/pull of the seven new `training_preferences` columns (sanitised on pull).
  - Onboarding step 7 "Tu día" (also in preferences edit): single-choice chips (tap again to clear), HH:MM fields with validation (invalid blocks saving), "Unas X h Y min en la cama".
  - `Chip` primitive: optional `accessibilityLabel` (e.g. "2" → "2 personas") and `aria-selected` on web.
  - Profile entry renamed "Preferencias de entrenamiento" → "Tus preferencias" (it now covers food and day too).
  - Server: `supabase/migrations/20261216000004_daily_routine.sql` (range / allowed-value checks); RLS test 9o; schema check columns.
- **Tested:** `npm run check` (353 pass, 3 skipped); lint; `test:db` ALL PASSED (9o); `test:api` 3/3; schema check ok; web E2E `e2e-day.js` (choices, invalid time blocked, duration, values restored in edit mode, clearing saves) run twice, 0 errors; E2E scripts updated for the extra step; regressions `e2e-diet`, `e2e-equipment`, `e2e-avoid`, `e2e-library`, `e2e-weekplan`, `e2e-diary`, `e2e-export2`, `e2e-calc`: 0 errors.
- **Not tested:** on a phone.
- **Pending:** hosted migration (founder approval). Until applied, signed-in sync from this build stops at the profile upload and retries; nothing is lost.
- 2026-12-16: server migration `20261216000004_daily_routine.sql` applied after founder approval (workflow run 49835200708, success). Schema check: `food_budget`, `bedtime_minutes`, `wake_minutes` ok, no MISSING rows; advisors: only the expected `delete_my_account` warning.

## Session 33 — 2026-12-16 — Program templates and routine sharing
- **No migration:** both features use the existing routines, folders and weekdays.
- **Implemented:**
  - `src/content/programTemplates.ts` (TEMPORARY, original, **not reviewed by a qualified coach** — the screen says so): full body 3 days, upper/lower 4 days, push/pull/legs, at home with dumbbells. Only library exercises; rest values limited to the editor's options.
  - `src/features/routines/domain/templates.ts`: `instantiateTemplate` (one routine per day, new folder with a unique name, optional weekday plan, avoided exercises swapped for an alternative of the same tracking type that fits the user's equipment when possible, unknown ids dropped), `templateEquipment`, `fitsEquipment`, `uniqueFolderName`.
  - `src/app/routine/templates.tsx`: program cards (days, level, needed equipment, fits / does not fit your equipment), expandable day list with avoided exercises tagged, "Asignar los días de la semana", create → result screen with swaps. `routineStore.saveMany`.
  - Sharing: `src/lib/base64url.ts` (pure, RFC 4648 vectors tested) and `src/features/routines/domain/shareCode.ts` — code `FGR1.` + base64url(UTF-8 JSON) with exercises, sets, reps, rest, supersets and notes; never weights, history or personal data. The user's custom exercises are left out (counted and shown). Import treats the code as untrusted: found anywhere in pasted text, size and count capped, control characters stripped, values clamped to editor limits, unknown exercises skipped and reported, lone superset members unlinked.
  - Routine editor: "Compartir rutina" → system share sheet with a readable list + code; where the share sheet is unavailable (some browsers) the text is shown to copy. `src/app/routine/import.tsx`: paste, live preview, errors, import → opens the new routine.
  - Gym list: "Plantillas" and "Importar" buttons. i18n ES/EN.
- **Tested:** `npm run check` (368 pass, 3 skipped); lint; web E2E `e2e-templates.js` (4 templates listed, avoided tag in preview, "Torso / pierna" creates 4 routines in their folder with weekdays, back squat swapped for goblet squat, share text + code, "not found" error, import round-trip opens the editor with the routine), 0 errors, 0 external requests; regressions `e2e-folders`, `e2e-weekplan`, `e2e-superset-routine`, `e2e-routines` (stale selector fixed in the script, app unchanged), `e2e-avoid`, `e2e-equipment`: 0 errors.
- **Not tested:** the native share sheet (needs a phone); on a phone in general.
- **Founder action:** have a qualified coach review the templates before launch.

## Session 34 — 2026-12-16 — Nutrition calculator sync with its own consent
- **Decision:** body measurements (sex, height, weight) are more sensitive than the rest, so the general cloud consent is not enough: a separate, explicit opt-in ('body_metrics_sync') in the calculator, recorded in the consent audit trail. Withdrawing it deletes the server copy first (if that fails, the switch stays on and the user is told). The consent text is a **draft pending legal review**.
- **Implemented:**
  - Server `supabase/migrations/20261216000005_nutrition_goals.sql`: consent type `body_metrics_sync`; table `nutrition_goals` (one row per user, same ranges as the app, targets all-or-nothing, a referral never keeps targets, only the screening outcome — never the answers), skip-stale + server_updated_at triggers, owner-only RLS (select/insert/update/delete), no anon access, cascades with the account. RLS test 9p; cascade check; schema check table + column.
  - `src/features/nutrition/domain/goalsSync.ts` (to/from server row with re-validation), `data/goalsRemote.ts` (upsert, fetch, delete, consent), `state/useGoalsSync.ts` (enable / disable), store v2 with `editedAt`, `dirtyAt`, `remoteAt`, `syncConsentAt`. Turning sync on uploads local data only if it was edited, and the edit time — not the moment of consent — competes with the server copy, so an empty new phone receives the data instead of overwriting it.
  - Sync engine: after profile, push then pull `nutrition_goals` only with the consent.
  - `GoalsSyncCard` in the calculator (replaces "solo en este dispositivo"): explains what is stored, consent dialog, turn off + delete, hints when signed out / without cloud backup. i18n ES/EN.
- **Tested:** `npm run check` (unit + store tests); lint; `test:db` ALL PASSED (9p, 12 new checks); `test:api` 4/4 (real PostgREST: round-trip, other user sees/changes nothing, older copy ignored, delete + consent history); schema check ok; web: calculator card in the unconfigured build and the signed-out state (build against a dummy local URL), `e2e-calc` and regressions `e2e-diary`, `e2e-export2`, `e2e-diet`, `e2e-day`, `e2e-home`: 0 errors.
- **Not tested:** turning the switch on/off against the real hosted project in the app (needs sign-in on a device after the migration); on a phone.
- **Pending:** legal review of the consent text.
- **Hosted:** `20261216000005_nutrition_goals.sql` applied (run 49842797250, founder approved): `nutrition_goals` ok (RLS, 4 policies, 2 triggers), `consents` ok, no MISSING rows; only advisor is the known `delete_my_account`.

## Session 35 — 2026-12-16 — Hydration (water log)
- **Decision:** one row per drink (not one daily total) so two devices logging offline add up instead of overwriting each other, and undo/delete are ordinary soft deletes. The daily goal is optional, chosen by the user (presets 1.5/2/2.5/3 L or a typed value) and synced with the training preferences; no goal is set by default. The EFSA 2010 adequate-intake figures are shown as a general reference with a "follow your health professional" note; the text is pending professional review. Water logs sync under the existing cloud consent, like the diary.
- **Implemented:**
  - `src/features/hydration/domain/hydration.ts` (limits 10–3000 ml per drink, goal 500–6000 ml, parsing/validation, totals, progress, 7-day series), `data/waterRepository.ts`, `state/hydrationStore.ts`, `state/useWater.ts`, `components/WaterCard.tsx`.
  - SQLite migration 13 `water_logs`; sync engine table `water_logs` (push + pull, `amount_ml` numeric).
  - Server `supabase/migrations/20261216000006_water_logs.sql`: table `water_logs` (owner-only RLS, no anon, skip-stale + server_updated_at triggers, cascades with the account) and `training_preferences.water_goal_ml` (500–6000). RLS test 9q, cascade check, schema check table + 2 columns.
  - Preferences `waterGoalMl` (profile store v6, profileMerge, push/pull).
  - Route `/hydration` (day switcher, quick add, custom amount, drinks list with delete, goal editor, last 7 days, EFSA note); water card in the Nutrition tab (follows the diary day) and new Home card "Agua de hoy" (inserted after nutrition in stored layouts).
  - JSON export `waterLog` + summary count; export screen texts updated (also fixed the stale "calculator only on this device" note after Session 34).
- **Tested:** `npm run check` 387 pass; lint 0; `test:db` ALL PASSED (9q, 10 new checks); `test:api` 4/4 (water logs round-trip incl. a deleted drink); schema check `water_logs` ok (4 policies, 2 triggers) + columns; web `e2e-water` (quick add, undo, goal presets and custom goal, validation errors, goal reached, delete, other day, Nutrition tab, Home cards list): 0 errors, no external requests; regressions `e2e-home` (script updated for the extra card), `e2e-diary`, `e2e-export2`, `e2e-day`, `e2e-calc`: 0 errors.
- **Not tested:** on a phone; sync against the hosted project (needs the migration).
- **Hosted:** `20261216000006_water_logs.sql` applied (run 49847236607, founder approved): `water_logs` ok (RLS, 4 policies, 2 triggers), columns `water_logs.amount_ml` and `training_preferences.water_goal_ml` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Pending:** professional review of the EFSA reference text; water reminders (Planned).

## Session 36 — 2026-12-16 — Custom habits
- **Decision:** no streaks and nothing marked as missed (MASTER §1 "No guilt, no shame"): a habit shows "X de Y esta semana" and the day shows "X de Y hechos". Pause instead of delete for breaks. A check on a non-planned day still counts ("Hecho hoy, aunque no tocaba"). One row per check (like favorites): two offline devices may both check a day, so reads dedupe and un-checking removes all live rows. Habits sync under the existing cloud consent.
- **Implemented:**
  - `src/features/habits/domain/habits.ts` (validation, 14 Ionicons, due days with the routine weekday mask, day list, week counts, reorder; max 30 habits, names ≤ 60), `data/habitRepository.ts`, `state/habitStore.ts`, `state/useHabitDay.ts`, `components/HabitDayList.tsx`. Suggestions in `src/content/habitSuggestions.ts` (TEMPORARY founder copy).
  - SQLite migration 14 (`habits`, `habit_logs`); sync tables (habits before logs; `paused` boolean).
  - Server `supabase/migrations/20261216000007_habits.sql`: owner-only RLS, no anon, skip-stale + server_updated_at triggers, logs can only reference the user's own habits (composite FK), cascades with the account. RLS test 9r, cascade check, schema check.
  - Routes `/habits` (day checklist with day switcher, manage list with edit + reorder, create) and `/habit-edit` (name or suggestion, icon picker, weekdays, pause, delete with confirm). Home card "Hábitos de hoy"; Progress tab section "Hábitos y bienestar" (habits + water).
  - JSON export `habits` (with done dates, deduped) + summary count and texts.
- **Tested:** `npm run check` 398 pass; lint 0; `test:db` ALL PASSED (9r, 10 new checks); `test:api` 4/4 (habits + logs round-trip, an unchecked day stays unchecked); schema check ok; web `e2e-habits` (light mode: validation, suggestion, weekdays, check, week count, due vs not due, next day, reorder, pause keeps the done mark as extra, uncheck, delete, reload): 0 errors, no external requests; regressions `e2e-home` (script updated for the extra card), `e2e-water`, `e2e-diary`, `e2e-export2`, `e2e-routines`: 0 errors.
- **Not tested:** on a phone; sync against the hosted project (needs the migration).
- **Hosted:** `20261216000007_habits.sql` applied (run 49855373339, founder approved): `habits` and `habit_logs` ok (RLS, 4 policies, 2 triggers each), columns `habits.paused` and `habit_logs.log_date` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Pending:** founder review of the suggestion texts; habit reminders (Planned).

## Session 37 — 2026-12-16 — Sleep log
- **Decision:** a night is keyed by the local date you woke up; it stores the times as typed (minutes after midnight) and an optional feeling 1–5. It is presented as *time in bed you report*, never as measured sleep, with no scores and no judgement; averages only use logged nights. Reference: AASM/SRS 2015 consensus (7 h or more for adults) plus "talk to a health professional" — pending professional review. Accepted range 30 min–16 h (catches typos). Two offline devices may both log a night: the most recently updated entry wins on read, deleting removes all. Synced under the existing cloud consent.
- **Implemented:**
  - `src/features/sleep/domain/sleep.ts` (validation, duration across midnight, summary, latest per night), `data/sleepRepository.ts`, `state/sleepStore.ts` (+ `useSleepNights`), `components/format.ts`.
  - SQLite migration 15 `sleep_logs`; sync table. Server `supabase/migrations/20261216000008_sleep_logs.sql` (owner-only RLS, no anon, triggers, cascade). RLS test 9s, cascade, schema check.
  - Route `/sleep` (night picker up to today, form prefilled from the entry or from "Tu día", quality chips, save/update/delete, last 7 nights with averages, reference note). Home card "Sueño de anoche"; Progress entry. JSON export `sleepLog` + summary/texts.
- **Tested:** `npm run check` 406 pass; lint 0; `test:db` ALL PASSED (9s); `test:api` 4/4 (sleep round-trip, deleted night stays deleted); schema check ok; web `e2e-sleep` (prefill, validation, save/update, previous night, averages, future blocked, delete, Home card): 0 errors, no external requests; regressions `e2e-home` (script updated), `e2e-habits`, `e2e-water`, `e2e-day`, `e2e-export2`: 0 errors.
- **Not tested:** on a phone; sync against the hosted project (needs the migration).
- **Hosted:** `20261216000008_sleep_logs.sql` applied (run 49877937003, founder approved): `sleep_logs` ok (RLS, 4 policies, 2 triggers), column `sleep_logs.quality` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Pending:** professional review of the reference text.

## Session 38 — 2026-12-16 — Weekly wellbeing summary
- **Decision:** one screen that puts together what was logged in a Monday–Sunday week (workouts, food diary days, water, habits, sleep). It only reports: no score, no comparison with other weeks, no "missed" wording, and days of the current week that have not come yet are not counted as due habit days. No kcal shown, so it is the same in wellbeing mode. Built from local data, so no server migration.
- **Implemented:**
  - `src/features/wellbeing/domain/weekSummary.ts` (pure; sessions kept by the local day they started; counted set types working/drop/failure; water average over logged days and days at goal; habits ticked on due days so far + extra days; sleep via `summarize`).
  - `DiaryRepository.datesWithEntries(from, to)`.
  - `src/features/wellbeing/state/useWeekSummary.ts` (reloads on focus and after water/habit/sleep/workout writes).
  - Route `/week-summary` (week switcher capped at this week, "Llevas N días de esta semana", empty state, one row per area that opens it, note). Progress entry "Resumen de la semana"; "Ver resumen de la semana" button on the Home "Esta semana" card. `FeatureRow` takes an optional `accessibilityLabel` so the row reads its value. i18n ES/EN `weekSummary.*`.
- **Tested:** `npm run check` 409 pass (4 skipped); lint 0; typecheck 0. Web E2E `e2e-week` (dark and light: empty week, next week disabled, water/habit/sleep rows after logging, previous week empty, back to this week, row opens its screen): 0 errors, no external requests. `e2e-progress` (selector updated for the favourites button) now also checks the workouts row: "2 entrenamientos · 2 series". Regressions `e2e-home`, `e2e-habits`, `e2e-sleep`, `e2e-water`: 0 errors.
- **Not tested:** on a phone.
- **Next action:** founder chooses the next slice (candidates: habit and water reminders with local notifications; Power XP needs founder approval of thresholds and names).

## Session 39 — 2026-12-16 — Water and habit reminders
- **Decision:** reminders are local repeating notifications (expo-notifications DAILY/WEEKLY triggers, already installed; no push server, no token, nothing leaves the phone). Settings are stored on this device only and are not synced: notifications are per device, and syncing would need a migration for little gain. Water: a window (default 10:00–20:00, off by default) and a frequency (1, 1.5, 2, 3, 4 h; max 16 a day). Habits: an optional time per habit, fired only on its planned days; paused or deleted habits get none. At most 60 reminders are scheduled (iOS keeps 64 pending per app; room left for the rest alert); habits that do not fit are listed as such. Permission is asked only when the user turns a reminder on. Wording is neutral and never mentions missed days. The habit name shows in the notification (said in the UI). While the app is open, reminders are not shown as banners unless the rest-timer handler is active (iOS/Android default) — acceptable: the user is already in the app.
- **Implemented:**
  - `src/features/reminders/domain/reminders.ts` (water window validation and times, habit cost, `reminderPlan` with budget, weekday mapping to the notification API, normalisers).
  - `data/reminderNotifier.ts` (replaces every `fitgymness.reminder.*` notification; Android channel "Recordatorios"; shares the app's notification permission with rest alerts).
  - `state/remindersStore.ts` (persisted water + habit times; serialised apply; forgets times of deleted habits), `state/useReminderSync.ts` (re-applies at start-up, after habit changes and on language change; never asks permission).
  - Route `/reminders` (web/denied notes with "open system settings", water switch, window fields outside cards, frequency chips, habit list with each reminder state). Habit editor: "Recordármelo" switch + time. Entry points: Settings → Bienestar, Agua screen, Hábitos screen. i18n ES/EN `reminders.*`.
- **Tested:** `npm run check` 421 pass (4 skipped); lint 0; typecheck 0. Domain tests (times, validation, weekday mapping, plan, budget) and store tests with a fake notifier (asks only when turning on, no scheduling without permission, habit name in content, deleted habits forgotten, error flag). Web E2E `e2e-reminders` (dark + light: unsupported note, water switch and times, frequency, window validation and save, persistence after reload, habit reminder validation/save/prefill/off, entry points): 0 errors, no external requests. Regressions `e2e-habits`, `e2e-water`, `e2e-home`, `e2e-week`, `e2e-sleep`: 0 errors.
- **Not tested:** that notifications actually fire on iOS/Android (needs a development build on a phone; the web build cannot schedule them).
- **Next action:** founder tests reminders on the phone when possible; then choose the next slice.

## Session 40 — 2026-12-16 — Saved meals
- **Decision:** a saved meal stores *copies* of the foods of a diary meal (name, grams, nutrients, source and external id), so Open Food Facts / Ciqual attribution survives and later diary edits never change it. Logging it adds one diary entry per food (each editable there) to the chosen meal of the day shown in the diary. Unknown values stay unknown. Limits: 50 saved meals, 30 foods each. Synced under the existing cloud consent; server rows mirror the diary's source rules and use a composite FK so items can only belong to the user's own meals.
- **Implemented:**
  - `src/features/nutrition/domain/savedMeals.ts` (validation, copy from entries, entries to log, unique suggested name), `data/savedMealRepository.ts`, `state/savedMealsStore.ts`, `DiaryRepository` unchanged API.
  - SQLite migration 16 (`saved_meals`, `saved_meal_items`); sync tables (parents first). Server `supabase/migrations/20261216000009_saved_meals.sql` (owner-only RLS, no anon, triggers, cascade, source check). RLS test 9t, cascade, schema check.
  - Routes `/saved-meals` (meal chips for the target meal, cards with foods and kcal — hidden in wellbeing mode — add, delete with confirm, empty state, note) and `/saved-meal-new` (modal: name prefilled with the meal name, foods to save). "Guardar como comida" button in each diary meal with foods; Nutrition › "Comidas guardadas" row. JSON export `savedMeals` + summary/texts. i18n ES/EN `savedMeals.*`.
- **Tested:** `npm run check` 427 pass (4 skipped); lint 0; typecheck 0; `test:db` ALL PASSED (9t); `test:api` 4/4 (round trip now 27 rows; deleted meal stays deleted; sources and null values kept); schema check ok on a fresh database. Web E2E `e2e-saved` (dark + light: no save button on an empty meal, suggested name, name validation, save, list summary, add to dinner, diary shows the foods, delete): 0 errors, no external requests. Regressions `e2e-diary`, `e2e-basicfoods`, `e2e-export2`, `e2e-foodsearch-tab`, `e2e-week`: 0 errors.
- **Not tested:** on a phone; sync against the hosted project from the app.
- **Hosted:** `20261216000009_saved_meals.sql` applied (run 49900338242, founder approved): `saved_meals` and `saved_meal_items` ok (RLS, 4 policies, 2 triggers each), column `saved_meal_items.external_id` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.

## Session 41 — 2026-12-16 — Copy a meal from another day
- **Decision:** copying creates ordinary diary entries (same values, grams and source/attribution; unknown stays unknown), so no new table or migration. Source defaults to the same meal of the previous day; every food starts ticked and can be unticked.
- **Implemented:** `src/features/nutrition/domain/copyMeal.ts` (`entriesToCopy`, reusing the saved-meal copy rules); `diaryStore.addMany`; `state/useDiaryDay.ts`; modal route `/copy-meal` (day switcher, source meal chips, food checkboxes, "Copiar N alimentos a {comida}", empty and same-meal notes); "Copiar" button next to "Guardar como comida" in every diary meal. i18n ES/EN `copyMeal.*`.
- **Tested:** `npm run check` 428 pass (4 skipped); lint 0; typecheck 0. Web E2E `e2e-copy` (dark + light: log yesterday's breakfast, copy one of two foods into today, empty source meal, selection resets when the source changes, grams kept): 0 errors, no external requests. Regressions `e2e-saved`, `e2e-diary`, `e2e-basicfoods`, `e2e-home`: 0 errors.
- **Not tested:** on a phone.
- **Next action:** founder chooses the next slice.

## Session 42 — 2026-12-16 — Custom foods ("Mis alimentos")
- **Decision:** custom foods store the user's own values per 100 g (optional brand and usual serving). Logging one opens the normal entry form per 100 g with the usual grams, so the diary entry is a *manual* entry (the values are the user's, not a published source) and the UI says Fitgymness does not verify them. In wellbeing mode the food's values are kept silently, as with published sources. Each value is optional but at least one is required; kcal ≤ 900 and protein + carbs + fat ≤ 100 g per 100 g. Limit 300 foods. Synced under the existing cloud consent.
- **Implemented:**
  - `src/features/nutrition/domain/customFoods.ts` (validation, edit-form round trip, entry-form prefill, accent/case-insensitive filter), `data/customFoodRepository.ts`, `state/customFoodsStore.ts`; `foodSearchStore` pick kind `custom`; diary entry form handles it.
  - SQLite migration 17 `custom_foods`; sync table + numeric columns. Server `supabase/migrations/20261216000010_custom_foods.sql` (owner-only RLS, no anon, triggers, cascade). RLS test 9u, cascade, schema check.
  - Routes `/custom-foods` (search, list with brand · kcal/100 g (hidden in wellbeing mode) · usual serving, create, edit) and `/custom-food-edit` (modal: name, brand, per-100 g values, usual serving, delete). Entry points: Nutrition › "Mis alimentos" and a "Mis alimentos" button in the entry form. JSON export `customFoods` + summary/texts. i18n ES/EN `customFoods.*`.
  - Fix: `SegmentedControl` options now expose `aria-checked` on web (screen readers and tests could not tell which meal/basis was selected).
- **Tested:** `npm run check` 434 pass (4 skipped); lint 0; typecheck 0; `test:db` ALL PASSED (9u); `test:api` 4/4 (round trip 28 rows, custom food values kept); schema check ok on a fresh database. Web E2E `e2e-customfoods` (dark + light: empty state, validation incl. macros over 100 g, create, list, choose from Nutrition → 40 g → 180 kcal in the diary, choose from the entry form keeps the meal, search with accents/case, no results, wellbeing mode keeps values, edit prefill, delete): 0 errors, no external requests. Regressions `e2e-diary`, `e2e-basicfoods`, `e2e-foodsearch-tab`, `e2e-export2`, `e2e-saved`, `e2e-copy`, `e2e-home`: 0 errors.
- **Not tested:** on a phone; sync against the hosted project from the app.
- **Hosted:** `20261216000010_custom_foods.sql` applied 2026-12-17 (run 50001177256, founder approved): `custom_foods` ok (RLS, 4 policies, 2 triggers), column `custom_foods.kcal_100g` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.

## Session 43 — 2026-12-17 — Weight and measurements
- **Decision:** optional body log ("Peso y medidas"), one entry per local date: bodyweight in kg (typed and shown in the kg/lb setting; stored with 2 decimals so lb values survive; a value left as shown keeps its stored precision) and waist, hips, chest, arm, thigh in cm. Every value optional, at least one required; ranges only catch typos (20–400 kg, 10–300 cm). Shows plain changes between the first and the latest entry of 30 days / 90 days / all, with no targets, no BMI and no colours that judge a change. Opened only from Progress (not pushed on Home).
- **Privacy decision:** like the calculator, this is body data, so it is **not** synced under the general cloud consent: it needs its own explicit consent `body_log_sync` (per device, off by default, recorded server-side; draft text pending legal review). Without it the sync engine neither uploads nor downloads `body_logs` and they are not counted as pending (`CONSENT_GATED_TABLES`). Withdrawing deletes the server rows first, records the withdrawal, then marks local rows pending and clears the pull cursor so a later opt-in uploads/downloads everything. Limitation: another device that still has the consent on would upload its own copy again (the UI says to turn it off there too).
- **Implemented:**
  - `src/features/body/domain/body.ts` (validation with units, latest entry per date, changes per field, logged fields); `data/bodyRepository.ts`; `data/bodySyncRemote.ts`; `state/bodyStore.ts`, `state/bodySyncStore.ts`, `state/useBodySync.ts`; `components/BodySyncCard.tsx`.
  - SQLite migration 18 `body_logs`; sync table + numeric columns; `pushPending`/`pullChanges`/`countPending` accept tables to skip; `resetTableSync`; `whenSyncIdle`. Server `supabase/migrations/20261217000001_body_logs.sql` (consent type `body_log_sync`, owner-only RLS, no anon, triggers, cascade, at-least-one-value check). RLS test 9v (+ withdrawal delete, cascade), schema check.
  - Route `/body` (day switcher, form, changes with period control, entries list, sync card, note); Progress › "Peso y medidas". JSON export `bodyLog` + summary/texts; export server note now also lists saved meals and My foods (was missing).
- **Tested:** `npm run check` 449 pass (4 skipped); lint 0; typecheck 0; `test:db` ALL PASSED (9v); `test:api` 4/4 (round trip 29 rows, body values kept); schema check ok on a fresh database (`body_logs` ok). Unit test of the consent gate (no upload/download/pending count without consent; reset after withdrawal). Web E2E `e2e-body` (dark + light: empty/range/invalid errors, save, past day, changes −1,2 kg and −1,5 cm, 30-day period, lb display 181,9 lb and −2,6 lb, re-save in lb keeps 82.5 kg, delete from the list, export bodyLog and summary): 0 errors, no external requests. Regressions `e2e-progress`, `e2e-sleep`, `e2e-export2`, `e2e-home`, `e2e-week`, `e2e-calc-signedout`: 0 errors.
- **Not tested:** on a phone; the consent card while signed in (needs the hosted project); sync against the hosted project from the app.
- **Hosted:** `20261217000001_body_logs.sql` applied 2026-12-17 (run 50006908634, founder approved): `body_logs` ok (RLS, 4 policies, 2 triggers), column `body_logs.weight_kg` ok, no MISSING rows; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.


## Session 44 — 2026-12-17 — Body log chart and inches
- **Decision:** a dependency-free line chart (plain Views; no `react-native-svg`) for one value at a time, chosen with chips among the values logged in the selected period (30 / 90 days / all). The x axis follows the calendar from the field's first entry in the period to today (gaps stay visible); the y axis is padded, does not start at zero and is at least ~2 kg / 4 lb / 2 cm / 1 in tall, so small wobbles are not drawn as cliffs. One colour, no targets, no "good" zones. Tapping a point shows its date and value (default: the latest). Fewer than two entries → a short note instead of a chart.
- **Decision:** new device setting "Unidad de medidas corporales" (cm / in). Measurements are still stored in cm with 1 decimal (no migration); an inch value typed with 1 decimal reads back the same (unit test over 4–118 in). The range error shows the limits in the chosen unit (4–118,1 in). The nutrition calculator's height stays in cm (not changed in this slice). The JSON export stays in canonical kg/cm.
- **Implemented:** `src/features/body/domain/bodyChart.ts` (`bodySeries`, `daysBetween`, `chartScale`, `plotPoints`, `seriesExtent`); `validateBodyEntry` takes a length unit; `src/lib/units.ts` length helpers (`toCm`, `fromCm`, `formatLength`, `formatLengthInput`); settings `lengthUnit`; `src/features/body/components/BodyLineChart.tsx` (screen readers: a summary label with count, dates, first/last and min/max, plus one button per point; the entries list below stays the table view); `/body` "Evolución" section and unit-aware labels, values and changes; Settings control. i18n ES/EN.
- **Tested:** `npm run check` 462 pass (4 skipped); lint 0; typecheck 0. Web E2E `e2e-bodychart` (dark + light: three days of weight → 3 points, latest selected, tap first point → 84 kg, summary label, chips only for logged values, single-entry note for hips, waist chart, "Todo" period, switch to inches → labels in in, 35 in shown, range error "entre 4 y 118,1 in", save 34,5 in and read back 34,5, back to cm → 87,6): 0 errors, no external requests. Screenshots checked in both themes.
- **Not tested:** on a phone (touch accuracy of the points, rotated line segments on iOS/Android).
- **Next action:** founder chooses the next slice.

## Session 45 — 2026-12-17 — Muscle map ("Músculos por semana")
- **Context:** basic statistics (Session 24), records (20) and per-exercise progress already existed; the open item was the muscle heatmap (Progress showed it as "planned").
- **Decision:** a heatmap of counted sets per muscle (rows, fixed anatomical order) and week (columns, Monday-based, 4 / 8 / 12 weeks), from completed workouts only, with the same counting rules as the basic statistics (working / drop / failure sets; no warm-ups). Optional switch "Contar músculos secundarios" adds ½ set for each secondary muscle that is not also primary (off by default, so totals match "Series por músculo"). One hue in 4 steps, relative to the map's own maximum (it compares weeks and muscles with each other, never with a target); empty weeks are a neutral surface, never red. "Última vez" per muscle uses all history. No recommended set ranges: they would be professional advice that has not been reviewed (the note says the right number depends on the person). Rows are whole buttons (≥44 pt) instead of 168 tiny cells; tapping one shows the per-week detail. Full body / cardio rows appear only when they have data. Not synced or stored: derived from workouts, no migration.
- **Implemented:** `src/features/workouts/domain/muscleMap.ts` (`computeMuscleMap`, `heatLevel`, `daysSince`); `state/useMuscleMap.ts`; route `/muscle-map` (period control, secondary switch, grid with week labels and totals, legend with the maximum, detail card, notes, empty state); Progress › "Músculos por semana" row replaces the "Mapa muscular y equilibrio · planned" row. i18n ES/EN `muscleMap.*`.
- **Tested:** `npm run check` 471 pass (4 skipped); lint 0; typecheck 0. Web E2E `e2e-musclemap` (dark + light: empty state; three real workouts logged through the UI — bench 2 sets today, lat pulldown 3 sets moved 8 days back, bench 1 set moved 40 days back; entry from Progress; row labels "Pecho: 2 series en 4 semanas. hoy", "Dorsales: 3 series … hace 8 días", "Bíceps: 0 … aún no registrado"; no cardio row; legend maximum 3; detail; secondaries → Bíceps 1,5, Tríceps 1 and detail "0 principales + 3 como secundario × ½"; 8 weeks → Pecho 3; 12 weeks): 0 errors, no external requests; 3/3 consecutive passes after making the script's navigation waits robust (earlier flaky runs were the test's page-load wait, not the app). Screenshots checked: the selected row now uses a border because a fill hid its empty cells.
- **Not tested:** on a phone.
- **Next action:** founder chooses the next slice.

## Session 46 — 2026-12-17 — Workout reminders on planned days
- **Decision:** one device setting "Recordatorio de entreno" (off by default, time default 18:00). It schedules one weekly local notification for each weekday that at least one routine is planned for (routine `weekdays`, Session 25), titled "Hoy toca: Pierna" / "Pierna y Brazos" / "Pierna, Brazos y 1 más" (names sorted, duplicates once) with a neutral body ("Cuando te venga bien. Si hoy no puede ser, no pasa nada."). Repeating notifications cannot skip a single day, so it still arrives if that day's workout is already done; the screen says so plainly instead of implying it checks. It is rescheduled when the routine list changes (edit, delete, sync pull refreshes the routine store) and when the language changes. Order inside the 60-notification budget: water, then workout (at most 7, always fits), then habits. Device-only, not synced, not in the export (same as the other reminders); the routine name appears in the notification, as the habit name already did (the note says so).
- **Implemented:** `reminders/domain/reminders.ts` (`WorkoutReminder`, `normalizeWorkoutReminder`, `plannedDays`, `shortNameList`, workout specs in `reminderPlan`); `remindersStore` (`workout`, `setWorkout`, routine source + test seam, notification titles); `useReminderSync` also follows the routine list; `/reminders` "Entrenamiento" section (switch, time field with validation, planned days list, "no planned days" card with a Gym button, note); Gym › "Esta semana" shortcut row with the current state (screen reader label includes it). i18n ES/EN.
- **Tested:** `npm run check` 480 pass (4 skipped); lint 0; typecheck 0 (new: 6 domain tests, 3 store tests incl. the real notification titles and permission request on enable). Web E2E `e2e-workoutreminder` (dark + light: off by default, on without planned days → explanation, web "unsupported" notice, two routines created through the editor, Gym shortcut label "A las 18:00 los días planificados", days list "lun Pierna / jue Brazos, Pierna", invalid time error, 07:30 saved and kept after reload, unplanning Monday → "A las 07:30: jue", off): 0 errors, no external requests; 3/3 runs passed.
- **Not tested:** that notifications actually fire on a phone (iOS/Android) — web cannot schedule them.
- **Next action:** founder chooses the next slice.

## Session 47 — 2026-12-17 — Custom recipes ("Mis recetas")
- **Decision:** a recipe is a name, the servings it makes (whole number 1–50) and its ingredients by raw weight, each a **copy** of its values per 100 g with its source (like saved meals), so later changes to a food never change a recipe. A recipe value is shown only when every ingredient has it; otherwise the screen says "sin datos" and names the ingredients missing it (never a silently lower total). An ingredient keeps its Ciqual / Open Food Facts source only while its values per 100 g are the published ones (name and grams are free); "Mis alimentos" picks are manual. Logging creates **one** manual diary entry named "Lentejas · 1,5 raciones" (kcal whole, macros 1 decimal, from unrounded totals), so editing the recipe later does not change what was logged. Weights are raw; the screen says cooking changes the weight, not the content. Wellbeing mode hides kcal/macros everywhere (picked values are kept silently). Limits: 200 recipes, 40 ingredients, 5 kg per ingredient. Synced with the normal cloud backup (not a separate consent, same as Mis alimentos) and included in the JSON export.
- **Implemented:** `nutrition/domain/recipes.ts` (validation, `recipeTotals`, `entryFromRecipe`, `ingredientOrigin`, `prefillFromPick`, `filterRecipes`, `upsertIngredient`); `data/recipeRepository.ts` (ingredients updated in place by id, removed ones soft-deleted, limit error); `state/recipesStore.ts` and `state/recipeDraftStore.ts` (draft shared by the recipe and ingredient screens); SQLite migration 19 (`recipes`, `recipe_ingredients`); sync tables (parents first) + `servings` numeric on pull; server `supabase/migrations/20261217000002_recipes.sql` (owner RLS ×4, no anon, composite FK with cascade, stale-write and server_updated_at triggers, source/external_id check); RLS test 9w + account-deletion cascade; schema check rows; JSON export `recipes` (+ summary and screen texts, server note). Routes `/recipes`, `/recipe-edit`, `/recipe-ingredient` (pick from Alimentos básicos, Mis alimentos, Open Food Facts search, barcode), `/recipe-log`; Nutrition tab row "Mis recetas". Picker hints made neutral ("Usa los valores de este alimento"). i18n ES/EN.
- **Tested:** `npm run check` 500 pass (4 skipped), lint 0, typecheck 0 (new: 15 domain tests, 5 repository tests incl. sync round trip, export test); `npm run test:db` ALL RLS TESTS PASSED; schema check on a fresh DB all ok; `npm run test:api` 4/4 with PostgREST 12.2.3 (round trip now 33 rows incl. a recipe whose removed ingredient stays removed on the second device). Web E2E `e2e-recipes` (dark + light, 2/2 runs): empty state, validation, Ciqual pick (Lentejas secas, crudas) + two manual ingredients, totals 273 kcal / 18,8 g / 33,4 g and "Grasas: sin datos en Sal", list card, edit fills the missing value, log 1,5 servings (410 kcal) into Comida with invalid-number error, diary shows the entry, wellbeing mode hides numbers, delete keeps the logged entry; 0 console errors, no external requests.
- **Not tested:** on a phone; Open Food Facts and barcode picks inside a recipe (same picker code as the diary, not exercised by the E2E because the sandbox has no access to Open Food Facts).
- **Hosted:** `20261217000002_recipes.sql` applied 2026-12-17 (run 50018493020, founder approved in GitHub): migration history shows `20261217000002`; schema check verdict "all ok" (no MISSING / NO_RLS / NO_POLICIES / ANON_READ in the full output; columns `recipes.servings` and `recipe_ingredients.kcal_100g` ok — the per-table rows for `recipes`/`recipe_ingredients` are cut from the log by the annotation size limit); dry run afterwards: remote up to date; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.

## Session 48 — 2026-12-17 — Shopping list (first slice)
- **Decision:** a single personal list (shared lists later). Items: name (≤ 80), optional quantity stored in g / ml / pieces (kg and l typed are converted; shown back as kg / l from 1000), one of 9 fixed aisles (produce, meat & fish, dairy & eggs, bakery, pantry, frozen, drinks, household, other), bought checkbox. Adding merges only into a **pending** line with the same name (case/accents/spaces ignored) and the **same kind of unit**: quantities add up (capped at 100 kg / 100 l / 999 pieces); two lines without quantity stay one; a quantity never joins a line without one, and grams never join litres (that sum would be invented). A re-added product reuses the aisle it had before. From a recipe: raw grams × servings to shop for ÷ servings the recipe makes, whole grams (≥ 1 g), untick what you have. **No prices**: the master doc forbids invented supermarket prices; estimates, spend and budget come later and labelled. Free feature (budget-aware shopping stays Pro). Synced under the general cloud consent; in the JSON export (`shoppingList`). Limit 300 items.
- **Implemented:** `nutrition/domain/shopping.ts` (`validateShoppingInput`, `toStoredQuantity`/`displayQuantity`, `planAdd`, `additionsFromRecipe`, `shoppingSections`, `parseServingsToBuy`); `data/shoppingRepository.ts` (add with merge plan in one transaction, update, setChecked, remove, removeChecked, limit); `state/shoppingStore.ts` (optimistic tick, confirmation notice); SQLite migration 20 + server `supabase/migrations/20261217000003_shopping_items.sql` (owner RLS ×4, no anon, quantity/unit/category checks, triggers); sync table (boolean `checked`, numeric `amount`); RLS test 9x + deletion cascade; schema check row; export. Routes `/shopping`, `/shopping-item`, `/shopping-recipe`; Nutrition tab row "Lista de la compra"; cart button on each recipe in Mis recetas. i18n ES/EN.
- **Tested:** `npm run check` 517 pass (4 skipped), lint 0, typecheck 0 (new: 14 domain tests, 3 repository tests incl. sync round trip with booleans and numeric strings, export test); `npm run test:db` ALL RLS TESTS PASSED; schema check on a fresh DB 50 rows all ok; `npm run test:api` 4/4 (round trip 35 rows, shopping list identical on the second device). Web E2E `e2e-shopping` (dark + light, 2/2 runs): empty state, empty-name error, quick add with Enter, duplicate → "Ya estaba en la lista", 1,5 kg in Despensa with too-large error, recipe for 8 servings without salt → lentils merged to 2,1 kg and oil added, tick + reload keeps it, clear bought, edit oil to 1 l in Despensa, cart button from Mis recetas (oil in g stays a separate line from oil in l), delete; 0 console errors, no external requests.
- **Not tested:** on a phone.
- **Hosted:** `20261217000003_shopping_items.sql` applied 2026-12-17 (run 50021504223, founder approved in GitHub): schema check verdict "all ok" (no MISSING / NO_RLS / NO_POLICIES / ANON_READ; column `shopping_items.checked` ok); dry run afterwards: remote up to date; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.


## Session 49 — 2026-12-17 — Weekly meal plan (manual)
- **Decision:** a manual plan, free: for each day (Monday-based week) and meal, a recipe from Mis recetas with the servings to eat (0,5–20), or free text ("Cena fuera"), up to 6 items per slot. Each item keeps its own title, so a recipe deleted later still shows as "receta borrada" instead of silently vanishing; `recipe_id` has no foreign key on purpose (soft-deleted recipes must not cascade or block sync). "Repetir la anterior" copies last week shifted 7 days and skips anything already in the same slot with the same title (repeating twice copies nothing new). "A la lista" adds the ingredients of the ticked planned recipes to the shopping list, scaled to the planned servings and merged with the existing rules; free text and deleted recipes are listed as not added. "Apuntar en el diario" opens the normal recipe log with day, meal and servings preset (nothing is logged without confirming). No AI-generated plans, targets or judgements: generated plans stay Pro / later. Synced under the general cloud consent; in the JSON export (`mealPlan`).
- **Implemented:** `nutrition/domain/mealPlan.ts` (`weekStartOf`, `weekDates`, `validatePlanInput`, `planWeek`, `shoppingFromPlan`, `repeatPreviousWeek`, `weekFromParam`); `data/mealPlanRepository.ts` (`PlanSlotFullError`); `state/mealPlanStore.ts`; SQLite migration 21 (`meal_plan_items`) + server `supabase/migrations/20261217000004_meal_plan_items.sql` (owner RLS ×4, no anon, date/meal/title/servings checks, stale-write and server_updated_at triggers); sync table (last in order, numeric `servings`); RLS test 9y + deletion cascade; schema check rows; export. Routes `/meal-plan`, `/meal-plan-item`, `/meal-plan-shopping`; `/recipe-log` accepts a `servings` param; Nutrition tab row "Plan de comidas". i18n ES/EN.
- **Tested:** `npm run check` 528 pass (4 skipped), lint 0, typecheck 0 (new: 8 domain tests, 3 repository tests incl. sync round trip, export test); `npm run test:db` ALL RLS TESTS PASSED; schema check on a fresh DB all ok (52 rows, `meal_plan_items` and `meal_plan_items.servings` ok); `npm run test:api` 4/4 (round trip 37 rows, plan identical on the second device). Web E2E `e2e-mealplan` (dark + light, 2/2 runs): empty week, recipe required error, Monday lunch Lentejas × 2, free-text required error, Tuesday dinner "Cena fuera", plan → shopping list (lentils scaled), log to diary with servings preset 2, next week repeat → 2 copied then nothing new, move to Wednesday dinner with 1,5 servings, remove, reload keeps it; 0 console errors, no external requests. Fixed during E2E: the recipe/free-text selector and the free-text field shared the label "Qué vas a comer" (selector is now "Receta o texto libre").
- **Not tested:** on a phone.
- **Hosted:** `20261217000004_meal_plan_items.sql` applied 2026-12-17 (run 50027804086, founder approved in GitHub): migration history shows `20261217000004`; schema check verdict "all ok"; dry run afterwards: remote up to date; only advisor is the known `delete_my_account`.
- **Next action:** founder chooses the next slice.

## Session 50 — 2026-12-17 — Pantry at home (first slice)
- **Decision:** a pantry list with name (≤ 80), optional quantity in the shopping list units (g / ml / pieces; kg and l converted), a place (Armario / Nevera / Congelador — "Armario" so it is not confused with the shopping aisle "Despensa") and an optional date the user types from the package (day/month or day/month/year; a date without year is the next one; between a year ago and 10 years ahead; quick chips in 3 days / a week / a month / no date). The app only shows that date ("Fecha: en 3 días", "Fecha pasada hace 2 días"); it never says whether a food is still safe, and the note says to check the package. Items dated today, within 3 days or already past go to a "Usar pronto" section first (oldest first); the rest are grouped by place. Adding merges into the same product, place and unit only when neither has a date (two packs with different dates stay apart). Bought shopping items move into the pantry in one transaction (frozen → freezer, dairy/eggs and meat/fish → fridge, the rest → cupboard; household items stay on the list). "Se acabó" removes an item; "Se acabó: a la lista de la compra" also puts it back on the list without quantity. **Pantry subtraction**: when a recipe or the week's plan goes to the shopping list, what the pantry has with the same name (case/accents ignored) and the same unit kind is subtracted, each gram counted once; an item without quantity counts as "you have some"; items past their date do not count; a checkbox turns it off. Free for now: the master doc lists pantry under Pro, but there are no subscriptions yet — gating is the founder's call before launch. Limit 500 items. Synced under the general cloud consent; in the JSON export (`pantry`).
- **Implemented:** `nutrition/domain/pantry.ts` (`parseExpiryInput`, `expiryStatus`, `quickExpiryDates`, `validatePantryInput`, `pantrySections`, `planPantryAdd`, `pantryFromBought`, `shoppingFromPantry`, `subtractPantry`); `data/pantryRepository.ts` (`moveFromShopping` all-or-nothing, limit error); `state/pantryStore.ts`; `components/pantryFormat.ts`, `components/PantryToggle.tsx`; SQLite migration 22 + server `supabase/migrations/20261217000005_pantry_items.sql` (owner RLS ×4, no anon, quantity/unit/place checks, `expires_on date`, triggers); sync table (last in order); RLS test 9z + deletion cascade; schema check rows; export. Routes `/pantry`, `/pantry-item`; "Pasar a la despensa" in the shopping list's bought section; subtraction in `/shopping-recipe` and `/meal-plan-shopping`; Nutrition tab row "Despensa en casa". i18n ES/EN.
- **Tested:** `npm run check` 547 pass (4 skipped), lint 0, typecheck 0 (new: 16 domain tests, 3 repository tests incl. the all-or-nothing move and a sync round trip, export test); `npm run test:db` ALL RLS TESTS PASSED; schema check on a fresh DB 54 rows all ok; `npm run test:api` 4/4 (round trip 39 rows, pantry identical on the second device). Web E2E `e2e-pantry` (dark + light, 2/2 runs): empty state, required-name error, quick add, invalid date error, "En 3 días" chip, past-dated yogurt first in "Usar pronto", recipe for 4 servings → lentils 100 g (200 g at home) and salt covered, toggle off/on, plan for 2 servings fully covered with the add button disabled, bleach (household) stays on the list while lentils move and stay apart from the dated pack, "Se acabó: a la lista" puts yogurt on the list, "Se acabó", reload keeps it; 0 console errors, no external requests. Screenshots checked in both themes.
- **Not tested:** on a phone.
- **Hosted:** `20261217000005_pantry_items.sql` **not applied yet** — until it is, a signed-in sync ends with an error at `pantry_items` (last in the sync order, so every other table still syncs first).
- **Next action:** founder approval to apply the migration; founder decision on whether the pantry stays free or becomes Pro once subscriptions exist.

## Session 51 — 2026-12-18 — Fixes from the first iPhone test
- **Context:** first test on the founder's iPhone (Expo Go). Reported: sign-up email has a link (not a code) that "goes nowhere" and resend sends nothing; records not saved after a free workout; wants a "Tuyos" chip in the library, custom rest times, a big "¿Seguir entreno?" card when leaving the workout, and a lock-screen live timer (later).
- **Diagnosis (hosted auth logs, read-only):** the link **did** confirm the account (`user_signedup` 11:54:29 UTC) and redirected to the Site URL `http://localhost:3000`, which does not load on a phone; a second tap gave "One-time token not found"; resend returned 200 but sends nothing for an already-confirmed account. Codes cannot be added: templates are not editable on the built-in email service (needs custom SMTP — founder decision). Records: by design the first session of an exercise was only a baseline, so a free workout with new exercises showed none; routines repeated earlier exercises, so they did.
- **Implemented:** auth — `signUp`/`resend` send `emailRedirectTo` = `Linking.createURL('auth-callback')`; new route `/auth-callback` signs in with the tokens in the link (`domain/callback.ts` `parseAuthCallback`, store `completeFromLink`); check-email screen leads with the link, an "Ya lo he confirmado: entrar" button (password kept in memory only), "Reenviar email" with an honest note, code entry kept as optional. Records — `detectFirstMarks`: the first time an exercise is logged its best set is a **first mark** (`firstTime`, heaviest weight / most reps / longest time), shown in the summary, Progress and the exercise timeline as "Primera marca · Nueva". Library — "Tuyos" chip next to Favoritos (`ExerciseFilter.onlyCustom`) with its empty state. Routines — rest chip "Otro" with a free field (seconds or m:ss, 15 s – 10 min, same as the DB check; `parseRestInput`, `isValidRestSeconds`); share codes accept any valid rest. Workout — `ActiveWorkoutDock` above the tab bar on every tab while a workout is in progress (name, elapsed, sets, running rest with +15 s / Quitar, button "¿Seguir entreno?"); it replaces the banners on Home and Gym.
- **Tested:** `npm run check` 563 tests (559 pass, 4 skipped), lint 0, typecheck 0 (new: callback parser 4, first marks 4, records timeline updated, onlyCustom 1, rest parsing 3). Web E2E (throwaway script): free workout → bench 60 kg × 8 ticked → dock on Gym and Nutrition with rest 1:56 → +15 s → 2:11 → Quitar → "¿Seguir entreno?" returns to the workout → finish → summary "Peso máximo · Primera marca 60 kg"; library "Tuyos" empty state; routine rest "Otro": 5 rejected with error, 1:15 accepted and shown as a chip. 0 console errors.
- **Not tested:** on a phone; `/auth-callback` with a real email link (needs the Redirect URLs step below).
- **Founder steps:** Supabase → Authentication → URL Configuration → Redirect URLs: add `fitgymness://**` and `exp://**`. Choose an SMTP provider so emails can carry codes and more than a few emails per hour go out.
- **Planned:** lock-screen live activity (needs a development build).
- **Next action:** founder re-tests on the iPhone.

## Session 52 — 2026-12-18 — Free / Pro split, subscription screen, legal drafts
- **Context:** founder away from the phone; asked to keep going with work that does not need the app (plan step 3: minimum publishable version).
- **Decision:** the Pro list follows MASTER §6; only features that do not exist yet are **locked** (`LOCKED_PRO_FEATURES`: AI photo / text-voice logging, AI coach, adaptive planning, generated meal plans, budget shopping). Existing features listed as Pro in the master doc (pantry, advanced recipes, analytics…) stay free and are shown as "Gratis por ahora" until the founder decides. Pro counts while active, in grace, with a billing issue or cancelled-but-not-expired; expired by status or date → Free. Annual saving is rounded down (47 %), never overstated. Entitlements are written **only by the server** (future RevenueCat webhook with the service role); the client reads its own row, no row = Free.
- **Implemented:** `features/subscription/domain/plans.ts` (`activePlan`, `canUse`, `annualSavingPercent`, `annualPerMonth`, `entitlementFromRow`); `data/entitlementRemote.ts`; `state/subscriptionStore.ts` (`usePlan`, `useCanUse`, dev-only simulated plan, refreshed when the signed-in user changes); route `/subscription` (current plan, "Pagos aún no activos", monthly / annual cards with disabled "Disponible pronto", disabled restore, renewal note, Pro and Free lists, legal links, dev simulator only under `__DEV__`); Profile › Suscripción opens it. Server migration `20261218000001_subscription_entitlements.sql` (`subscription_entitlements`: read own, no client insert/update/delete, plan/status/store/period checks, cascade on account deletion; `revenuecat_events`: RLS on, no policies, unique event id). RLS test 9za + deletion cascade; schema check (entitlements row + server-only row for `revenuecat_events`). Legal: `src/content/legal.ts` (privacy policy + terms, ES/EN, DRAFT, `[brackets]` for owner name / tax ID / address / contact), route `/legal`, rows in Settings › Privacidad.
- **Tested:** `npm run check` 575 tests (571 pass, 4 skipped), lint 0, typecheck 0 (new: plans 9, store 3); `npm run test:db` ALL RLS TESTS PASSED (8 new checks); schema check on a fresh DB: all 56 rows ok. Web E2E (dark + light): Profile → Suscripción shows 7,99 € / 49,99 € / "ahorras un 47 %" / payments-off notice, buy disabled; terms screen shows the draft badge and the auto-renewal clause; 0 console errors.
- **Not done / blocked:** migration not applied to the hosted project (needs founder approval in GitHub; harmless until then: the app treats an error as Free). RevenueCat account, App Store Connect products and the webhook Edge Function need the Apple Developer account. Legal texts need the owner's details, a lawyer's review and a public URL.
- **Next action:** founder: details for the legal texts, decision on which existing features become Pro at launch, approval to apply the migration.
- **Update (same day):** owner details filled in the legal drafts (Clickmatik, San Rafael 2, Valencia, business contact email); tax ID still a visible `[NIF pendiente]` placeholder. Legal review still needed (if Clickmatik is a trade name and not a registered company, the texts must name the person or entity behind it).
- **Founder decision (2026-12-18):** no existing feature becomes Pro for now; only the not-yet-built features stay locked (code already matches). Revisit before publishing.

## Session 53 — 2026-12-18 — RevenueCat webhook (prepared), App Store listing draft
- **Context:** founder said "Sigue"; the hosted apply run (pantry + subscriptions) was dispatched and waits for the founder's approval in GitHub (run 50374921875).
- **Decision:** follow RevenueCat's event semantics: grant on purchase / renewal / uncancellation / product change / extension / non-renewing / temporary grant / refund reversed; keep access on CANCELLATION (until expiry) and BILLING_ISSUE; remove on EXPIRATION; TRANSFER expires the previous owner; SUBSCRIPTION_PAUSED and others ignored (200, so RevenueCat stops retrying). Deduplicate by event id; an event older than the last applied one is ignored. The user is the first real auth user among app_user_id / original_app_user_id / aliases (UUIDs only). Sandbox allowed by default so TestFlight testers can try Pro. Payloads are never logged.
- **Implemented:** `supabase/functions/_shared/revenuecat.ts` (`planWebhook`, `candidateUserIds`, `safeEqual`, `isStale`); `supabase/functions/revenuecat-webhook/index.ts` (Authorization check, JSON parse, calls the RPC); migration `20261218000002_revenuecat_apply.sql` (`last_event_at` column, `apply_revenuecat_event` security definer, execute only for service_role); RLS test 9zb; schema check rows; tsconfig/eslint skip the Deno entry file. App Store listing draft (ES/EN texts, App Privacy answers, checklist) as a Claude Doc: https://claude.ai/artifact/EEsLm8xp7tpPt6Agmvej9F
- **Tested:** Jest 8 new tests (webhook logic); `npm run test:db` ALL RLS TESTS PASSED (6 new checks); schema check on a fresh DB 58 rows all ok; `deno check` of the Edge Function clean; typecheck and lint 0.
- **Not tested:** the deployed function end to end (not deployed; needs RevenueCat).
- **Next action:** founder approves run 50374921875; Apple Developer account unblocks RevenueCat, App Store Connect and TestFlight.


## Session 54 — 2026-12-18 — AI coach: server layer + chat (first slice, test mode)
- **Context:** founder: "Empecemos a implementar el Coach IA". Asked which Claude model to use (decision pending; recommended Claude Sonnet 5.5 for cost vs. quality). Everything built so that nothing costs money until the founder adds an API key.
- **Decision:** AI runs only in the Edge Function `coach-chat` (Claude via the official `@anthropic-ai/sdk`, model from the `COACH_MODEL` secret, default `claude-sonnet-5-5` (founder chose Claude Sonnet 5.5 the same day), effort `low`, cached system prompt, server-side refusal fallback on non-Haiku models). Without `ANTHROPIC_API_KEY` the function returns replies labelled "RESPUESTA SIMULADA", counted apart from real usage. Explicit `ai_processing` consent (draft text) required and checked on the server; the user's data summary is optional, built on the device, visible before sending and sent as a delimited "data, not instructions" block. The conversation is stored on the device only (never synced, cleared when another account signs in); the server stores only a usage ledger (no text). Quotas per UTC day/month, **provisional**: Free trial 5/day · 10/month, Pro 40/day · 300/month; a request id makes retries free; failed calls do not count. First slice is chat only: the coach cannot change routines or data yet (proposals with accept / edit / reject are the next slice).
- **Implemented:** `supabase/functions/_shared/coach.ts` (validation, plan, consent, quota helpers, ES/EN system prompts with safety rules, context block, simulated and refusal replies); `supabase/functions/coach-chat/index.ts`; migration `20261218000003_ai_usage.sql` (`ai_usage_records` read-own only, `reserve_ai_usage` security definer with a per-user advisory lock, service role only); RLS test 9zc + deletion cascade; schema check rows. App: `features/coach/domain` (`buildCoachContext`, `turnsForRequest`, `validateDraft`, `appendMessages`, `coachOutcome`), `data/coachRemote.ts`, `state/coachStore.ts` (persisted, `bindUser`), `state/useCoachContext.ts`, `components/CoachChat.tsx` (consent card with data toggle and summary preview, suggestions, bubbles with simulated badge, error card with retry / see Pro / sign in, quota left, clear conversation, withdraw consent). `src/app/(tabs)/coach.tsx` now only renders `<CoachChat />` (agreed with the visual-redesign thread). Privacy policy draft mentions the AI coach and Anthropic as processor (to review). i18n ES/EN.
- **Tested:** `npm run typecheck` 0, `npm run lint` 0, `npm test` 603 pass (4 skipped; new: 9 server-logic, 10 domain, 5 store); `npm run test:db` ALL RLS TESTS PASSED (9 new checks); schema check on a fresh DB 60 rows all ok; `npm run test:api` 4/4; `deno check` of both Edge Functions clean. Web E2E (throwaway script, simulated Supabase, dark + light): sign in → Coach shows consent → summary preview → accept (records `ai_processing` granted) → suggestion chip → simulated reply with badge and banner → 502 → retry → 429 daily limit with "Ver Pro" → reload keeps the conversation.
- **Not tested:** the deployed function, real Claude answers, on a phone.
- **Founder steps:** choose the model; create a Claude Console account with a payment method and add `ANTHROPIC_API_KEY` (and `COACH_MODEL`) as Supabase Edge Function secrets; approve applying migration `20261218000003` and deploying `coach-chat`; confirm the provisional quotas.
- **Hosted (same day, founder approved):** `coach-chat` deployed (version 1, JWT on, no AI key = test mode). Apply run 50403748469 (migrations 000002 + 000003) dispatched, waiting for founder approval.
- **Next action:** founder approves the run, then test on the iPhone; then proposals (routine suggestions the user accepts / edits / rejects).


## Session 55 — 2026-12-18 — Premium visual redesign
- **Context:** founder asked for a deep visual renewal (premium sports look, black + green identity, no business logic changes), working in phases without approval for each small change.
- **Decision:** keep the architecture; change the look through tokens and primitives so every screen benefits. Dark-first layered blacks, one green accent (actions, progress, live data), blue/amber only for data series. Barlow Semi Condensed for titles and numbers, Inter for text (`@expo-google-fonts/*`, JS fonts, work in Expo Go). `react-native-svg` (Expo Go bundled) for progress rings. Motion with RN `Animated` only (no new native modules): press spring, ring/bar fill, staggered fade-in on Home, pop-in on the workout summary, tab cross-fade; all static under reduced motion. Light mode uses a darker green for data marks (`progress`) so rings/bars keep ≥3:1 contrast. Social screens do not exist yet (Phase 5), so nothing was invented; the Coach screen belongs to the AI-coach thread (it picks up the new primitives automatically).
- **Implemented:** `src/theme/tokens.ts` (new palette, `fontFor`, variants `hero`/`metricSmall`, `shadows`, `progress`, data colors); fonts loaded in `src/app/_layout.tsx`; primitives restyled (AppText weight→family mapping, Button `outline`/`sm`/`trailingIcon` and a proper disabled look, Card levels `default/elevated/accent/inset`, Chip, IconButton, TextField focus state, SegmentedControl, Stat, StatusBadge, FeatureRow, SectionHeader) and new ones (`IconBadge`, `ListGroup`, `PressableScale`, `ProgressRing`, `ProgressBar`, `Skeleton`/`SkeletonCard`, `EmptyState`, `FadeIn`/`PopIn`); `src/lib/useAnimatedValue.ts` (react-native-web lacks the built-in); custom `AppTabBar`. Home: new **"Hoy"** card (`today` home card, first by default, hideable) with one ring per goal the user has — energy, water, workouts in the last 7 days vs. profile training days, habits due today — from real logs only (`features/home/domain/todaySummary.ts`); cards with header + text action, skeletons while loading. Nutrition: ring with kcal left + macro bars (`DayTotalsCard`), meal cards with icon, add + icon actions, pill day switcher. Water card with ring. Gym hero, routine cards, history with date tiles. Progress stat tiles. Active workout hero timer with live badge, exercise titles, rest timer/dock. Workout summary pop-in. Profile header (avatar, plan, all-time stats). Grouped rows (`ListGroup`) across tabs. Fixed a crash on `/workout/summary` opened without a finished workout.
- **Tested:** `npm run typecheck` 0, `npm run lint` 0, `npm test` all pass (new: `todaySummary` 6, tokens 4; home layout tests updated for the new card). Web visual review with Playwright (throwaway script, local sample data typed through the UI, never committed): Home, Gym, Nutrition, Coach, Progress, active workout, summary, Profile, Settings in dark and light at 390 px and 340 px wide; issues found and fixed (pressable layout, truncated tiles, faint switches and disabled arrows, low-contrast green marks in light mode).
- **Not tested:** on a phone (fonts, SVG rings and `boxShadow` on iOS/Android).
- **Next action:** founder reviews on the iPhone (Expo Go) and gives feedback on the look.
- **Hosted (2026-12-19):** apply run 50374921875 approved by the founder and succeeded; migration history now includes `20261217000005`, `20261218000001`, `20261218000002` (and `000003` from the AI-coach thread). Security advisors: only the known `delete_my_account` warning, the intended `revenuecat_events` no-policy note, and leaked-password protection off.

## Session 55 — 2026-12-19 — AI coach: routine proposals
- **Context:** founder approved apply run 50403748469 (migrations `20261218000002` + `20261218000003` now in the hosted history; security advisors: only the known `delete_my_account` and `revenuecat_events` info) and said "sigue con lo que puedas".
- **Decision:** the coach never writes data. It proposes ONE routine (≤ 12 exercises) through the `propose_routine` tool, only with exercises from the seed catalog (listed in the cached system prompt, ids as an enum in the tool schema). The server validates and clamps (sets 1–10, reps 1–100, rest 15–600 s, unknown ids dropped) and returns it with the reply; the app checks it again against its own catalog. Accept saves a new routine (normal sync); Edit opens the routine editor with an unsaved draft (`loadDraft`, `prefilled=1`); Reject can be undone. Later turns tell the model what it proposed and what the user decided. In test mode (no key) a message asking for a "rutina" gets a fixed proposal labelled "Propuesta simulada". Custom exercises are not offered to the coach yet.
- **Implemented:** `_shared/exerciseCatalog.ts`, `PROPOSE_ROUTINE_TOOL`, `normalizeProposal`, `simulatedProposal`, `asksForRoutine`, `proposalIntro` in `_shared/coach.ts`; `coach-chat` sends the tool (`tool_choice` auto, no parallel calls) and returns `proposal`; app `coach/domain/proposal.ts` (`parseProposal`, `proposalToDraft`, `proposalMemory`), message fields `proposal` / `proposalStatus` / `routineId`, store `setProposalStatus`, `components/ProposalCard.tsx`; routine draft store `loadDraft` and `/routine/edit?prefilled=1`. tsconfig: `allowImportingTsExtensions` (+ `noEmit`) so Jest/tsc accept the Deno-style `.ts` import. i18n ES/EN.
- **Tested:** typecheck 0, lint 0, `npm test` 623 pass (4 skipped; new: 5 server, 4 domain, 1 store); `deno check` clean. Web E2E (simulated server, dark + light): proposal card → Edit opens "Nueva rutina" prefilled → back → second proposal → Accept → "Guardada en Mis rutinas" → Reject + undo shown → "Ver la rutina" opens the saved routine; 0 console errors.
- **Not tested:** real Claude proposals (no key yet), on a phone.
- **Hosted:** `coach-chat` redeployed (version 2, test mode).
- **Next action:** founder tests on the iPhone; Claude Console account + key to switch on real answers.

## Session 56 — 2026-12-19 — AI coach: changes to saved routines / today's workout
- **Context:** founder: "Sigue mientras con lo demás" (iPhone test and Claude Console key still pending; nothing with cost).
- **Decision:** the coach can propose changes to one of the user's saved routines, never apply them. The (optional, previewed) data summary lists up to 8 routines as R1…R8 with their exercises — routines planned for today first, marked — so "adapt today's workout" works; routine ids stay on the device and the app keeps the reference → routine map from the moment of sending. The tool gains an optional `replaces_routine` (validated R1–R12 on the server and in the app; an unknown reference becomes a new-routine proposal). Applying keeps the routine's name, planned days and folder, reuses row ids for the same exercise and drops supersets; the previous version is stored with the message so the user can undo. In test mode, a message asking to change/adapt when R1 was shared gets a fixed "Cambios simulados" proposal for R1.
- **Implemented:** server `ROUTINE_REF`, `replaces_routine` in `PROPOSE_ROUTINE_TOOL` + `normalizeProposal`, `simulatedTarget`, prompt rules (ES/EN); app `assignRoutineRefs` + routines section in `buildCoachContext`, `proposalToRoutineUpdate`, `routineToDraft`, `ProposalTarget`; messages carry `target` / `previousRoutine`; `send(…, routineRefs)`; `setProposalStatus(…, { routineId, previousRoutine })`; `useCoachContext` loads full routines; `ProposalCard` change mode (Apply / Edit / Reject / Undo changes, deleted-routine fallback); `loadDraft` keeps the draft id and `/routine/edit?id=…&prefilled=1` keeps the prepared draft. Third suggestion chip: "Adapta mi entreno de hoy, que voy cansado". i18n ES/EN.
- **Tested:** typecheck 0, lint 0, `npm test` 630 pass (4 skipped; new: 2 server, 4 domain, 1 store); `deno check` clean. Web E2E (simulated server, dark + light): accept a proposal → "Adapta mi entreno de hoy" (summary carried R1 with its exercises) → "Cambios para «Cuerpo completo (simulada)»" → Apply → routine shows the new sets/reps → Undo changes → next request's summary shows the original exercises again → Edit opens the saved routine with the changes; 0 console errors.
- **Not tested:** real Claude changes (no key yet), on a phone.
- **Next action:** founder tests on the iPhone; Claude Console key; then the weekly report.

## Session 57 — 2026-12-19 — AI coach: weekly report + AI data in the export
- **Context:** founder: "Sigue con lo demás" (nothing with cost).
- **Decision:** the weekly report is a normal coach request (one message of quota) with a fixed prompt, not a separate AI feature: chip "Informe de mi semana" in the Coach (empty state and above the composer) and a "Comentar mi semana con el Coach" button on the current week summary (`/coach?ask=weekly`, sent once when the summary data has loaded). The data summary adds last week for context; in wellbeing mode it is left out (the week summary screen promises no comparisons there). System prompt: three short parts (went well / improve / one achievable goal), compare only to recognise progress, a day without logs is not a failure. Data export (GDPR access): the coach conversation lives only on the device, so the JSON export now includes it (`coach`), plus the server AI usage ledger (`serverRecords.aiUsage`, no text is ever stored there).
- **Implemented:** `buildCoachContext` `lastWeek` + `weekLine`; `useCoachContext` loads both weeks and reports `loaded`; `CoachChat` weekly chip and `ask=weekly`; week-summary button; prompt rules (ES/EN); `exportData` `AiUsageRow`, `coach`, `aiUsage`; `fetchServerRecords` reads `ai_usage_records` alongside consents (any failure → "unavailable"); `useDataExport` adds the coach store; export texts (ES/EN).
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new: 2 domain, 1 server, export assertions); `npm run test:api` 4/4 (export reads an empty AI ledger for a new user); `deno check` clean. Web E2E (simulated server, dark + light): weekly chip sends the report request; water logged → week summary shows the button → opens the Coach and sends it once with this week's data; JSON export downloaded with 4 coach messages, consent date and the AI usage entry; 0 console errors.
- **Not tested:** real Claude weekly reports (no key yet), on a phone.
- **Next action:** founder tests on the iPhone; Claude Console key.

## Session 58 — 2026-12-19 — Victory achievements + Power Level (first slice)
- **Context:** founder: "Sigue con todo lo demás" (no cost, no phone testing). Picked the next Phase 4 items that need nothing external: achievements and Power Level.
- **Decision:** achievements and Power XP are **derived** from local data on every read, like personal records: no tables, no migration, no sync, and editing/deleting a workout (or a pull from another device) corrects them automatically. The master doc's append-only server ledger stays the target for social (other users must see levels); the derived ledger already uses the same idempotency keys (`workout:<id>:v1`, `record:<session>:<exercise>:v1`, `achievement:<id>:v1`). Anti-farming: only workouts with a counted set count; workout XP once per local day; record XP flat, one per exercise per workout, max 5 per workout; first marks never earn. Achievements avoid streaks (weeks need not be consecutive). Values provisional (`src/config/powerLevel.ts`), names TEMPORARY (`src/content/achievements.ts`).
- **Implemented:** `src/features/victory/domain/{achievements,powerLevel}.ts`, `state/useVictory.ts` (loads workouts, records, diary, water, habits, sleep; with a session id it also computes what that workout added), `components/VictoryParts.tsx`; screen `/victory`; Progress row (replaces the two "planned" rows); Home card `victory` (new id inserted after "Esta semana" for stored layouts); workout summary "+N Power XP" card with breakdown, level-up badge and unlocked achievements (replaces "Power XP llegan en la Fase 4"); ES/EN texts.
- **Tested:** typecheck 0, lint 0, `npm test` 648 pass (4 skipped; new: 15 domain; home layout tests updated for the new card). Web E2E (throwaway script, dark + light): onboarding → Home card "Nivel 1" → workout 1 (bench 50×5) → summary "+70 Power XP · entreno +20 · logros +50", "Primer paso" → second workout the same day (55×5) → "+65 Power XP · récords +15 · logros +50", "¡Nivel 2!" (no second workout XP the same day) → Progress "Nivel 2 · 2 de 28 logros" → screen 135 XP, "Te faltan 115 XP para el nivel 3" → Home "Último logro: Mejor que ayer"; 0 console errors.
- **Not tested:** on a phone. Not built yet: shareable achievement cards, PR animation beyond the existing pop-in, challenges, custom goals, recovery achievements.
- **Next action:** founder reviews achievement names, rank names and XP values; next candidates without cost: shareable achievement/week cards, social groundwork (friends, support button) design.

## Session 59 — 2026-12-19 — Weekly streak that respects rest
- **Context:** founder: "Sí que quiero que haya una racha de días semanalmente y que se vaya acumulando pero respetando el descanso del usuario."
- **Decision:** the streak counts WEEKS that reach the Profile "días por semana" goal (default 2 when unset), so rest days inside a week never break it; extra training days never count more (no reason to skip rest); the days trained accumulate (each week adds up to the goal). Rest weeks: start with 1, +1 every 4 weeks reached (max 2), used automatically for a week below the goal. The current week can only add. Recorded in MASTER §5.10 as a founder decision (overrides the earlier "no streaks" line only for this rest-friendly form). No XP or achievements tied to the streak yet.
- **Implemented:** `src/features/victory/domain/streak.ts`, `WEEKLY_STREAK` in `src/config/powerLevel.ts`, `useVictory` returns `streak`, `StreakBlock` on the Victory screen (with explanation) and compact on the Home card; ES/EN texts.
- **Tested:** typecheck 0, lint 0, `npm test` 655 pass (4 skipped; new: 7 streak). Web E2E dark + light: two workouts the same day → "Esta semana: 1 de 2 días", "1 semana de descanso guardada"; 0 console errors.
- **Not tested:** on a phone.
- **Next action:** founder reviews goal/rest-week values.

## Session 60 — 2026-12-19 — Streak counted in days
- **Context:** founder: "Cambia de semanas a dias" (after the weekly streak of Session 59).
- **Decision:** `dayStreak` replaces `weeklyStreak`: the streak counts calendar days in a row and rest days are part of it. Free rest in a row = ceil((7 − goal) / goal) from the Profile "días por semana" (default 3 → 2 days). Longer breaks use saved rest days (start 1, +1 every 7 training days, max 3); only then a new streak starts. Today never breaks it (the streak runs through yesterday until you train today). Shows days, training days, rest left from today, saved rest days, best streak.
- **Tested:** typecheck 0, lint 0, `npm test` 656 pass (4 skipped; streak tests rewritten: 8). Web E2E dark + light: after training today "Racha de 1 día · Hoy ya has entrenado. Puedes descansar hasta 3 días seguidos sin perderla"; 0 console errors.
- **Not tested:** on a phone.

## Session 61 — 2026-12-19 — Share images, streak achievements, streak pause
- **Context:** founder: "Sigue trabajando y haz todos los procesos" (keep going through the no-cost items).
- **Implemented:**
  - Shareable images (`src/features/sharing`): `ShareCard` (4:5, always the dark brand palette via a new `scheme` prop on `ThemeProvider`), `shareViewAsImage` (native: view-shot PNG → expo-sharing, temp file deleted; web: navigator.share with a file or download), pure `weekShareStats` / `workoutShareStats` / `shareFileName` (only real non-zero training/consistency numbers; never body or food data; file names carry no personal data). Screen `/share-card?kind=achievement|week|workout`; entry points: share icon on unlocked achievements, "Compartir mi semana", "Compartir entreno".
  - Streak achievements `streak_7`, `streak_30`, `streak_100` (dated on the first day a run reached the length; `streakRuns` shares the walk with `dayStreak`).
  - Streak pause: `StreakPause`, `pausedDays`, `startPause`, `endPause`; `dayStreak`/`streakRuns`/achievements skip paused days; `usePauseStore` (device-only).
- **Dependencies:** `react-native-view-shot` 6.1.1 (version from `bundledNativeModules.json`, works in Expo Go), `html2canvas-pro` (needed only by the web preview build; lazy-loaded by view-shot).
- **Tested:** typecheck 0, lint 0, `npm test` 665 pass (4 skipped; new: 3 share, 6 streak/pause, 1 achievement). Web E2E dark + light: the three share screens render and download `fitgymness-workout-2026-12-19.png`, `fitgymness-achievement-…`, `fitgymness-week-2026-12-14.png` (images checked visually); pause → "Racha en pausa" + "Reanudar racha" → resume → "Racha de 1 día"; 0 console errors.
- **Not tested:** native share sheet and image quality on a phone.

## Session 62 — 2026-12-19 — Private journal and guided breathing
- **Context:** continuing the no-cost items of MASTER §5.11 (mood / energy / stress, private journal, guided breathing).
- **Decision:** the journal is device-only (no server table, no sync, not in the Coach summary): it is the most private data in the app and needs no new hosted migration. It is in the JSON export (GDPR access). Deleting a day removes the row for good.
- **Implemented:** migration 23 `journal_entries` (one row per date, CHECKs 1–5 and note ≤ 2000); `features/journal` (domain validate/averages, repository, store + `useJournalEntries`); `/journal` screen; `features/breathing/domain` (`breathAt`, `sessionSeconds`) and `/breathing` screen; Progress rows; export `journal` + `journalDays` in the summary; ES/EN texts.
- **Tested:** typecheck 0, lint 0, `npm test` 672+ pass (new: journal domain 2, repository 2, breathing 3, export assertion). Web E2E dark + light: empty save shows the error → mood 4, stress 2, note → "Guardado", "Media de 1 día escrito · Ánimo 4 · Energía — · Estrés 2" → reload keeps it; breathing 4-7-8 1 min: "Coge aire" at 1.5 s, "Aguanta" at 5 s, "Quedan 1:15", stop; JSON export contains the journal entry; 0 console errors.
- **Not tested:** on a phone.

## Session 63 — 2026-12-19 — Cook with what you have
- **Implemented:** `cookWithPantry` (pure, in `nutrition/domain/pantry.ts`); screen `/cook-with-pantry`; button on the pantry screen; ES/EN texts.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new: 1 domain). Web E2E dark + light: two recipes (Tortilla: huevos, patatas; Lentejas: lentejas, cebolla, zanahoria) + pantry (huevos, patatas, lentejas, cebolla) → "Tortilla · Tienes 2 de 2 · Lo tienes todo" first, "Lentejas · Tienes 2 de 3 · Falta: Zanahoria"; 0 console errors.

## Session 64 — 2026-12-19 — Private progress photos
- **Decision:** device-only like the journal (MASTER §5.8 "private-by-default"): metadata in SQLite (migration 24), image files in the app documents folder via expo-file-system (`photoStorage.ts`; web preview keeps a data URI in localStorage, `photoStorage.web.ts`). Nothing uploaded; the export lists dates/poses/notes, not the images (they stay in the app). Camera permission text in `app.json` now mentions progress photos as well as barcodes.
- **Implemented:** `features/photos` (domain: poses, note cleaning, grouping, compare pair, two-photo selection; repository; storage; store), `/progress-photos` screen, Progress row, export `progressPhotos`, ES/EN texts. Dependency `expo-image-picker` ~58.0.10.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new: 4 domain, 2 repository, export assertion). Web E2E dark + light: two photos chosen through the file picker (pose + note) → thumbnails → compare "Del mismo día" side by side with the note → delete one → reload keeps one; 0 console errors.
- **Not tested:** camera and file copy on a phone (needs the iPhone; works in Expo Go per the bundled module list).


## Session 65 — 2026-12-19 — Social, first slice (friends, Support button, block, report)
- **Context:** founder chose "Sí, empieza con lo social" (friends, requests, support button, block and report; test locally first and ask before touching the hosted database).
- **Decisions:** online only (not part of the offline sync). Nobody can browse or search users: a friend request needs the exact username. Sharing is opt-in (off by default) and per post ("Publicar para mis amigos"); turning sharing off hides everything already posted. What can be shared is whitelisted per kind on the device and in SQL (workout: name, minutes, exercises, sets; achievement: id; record: exercise, weight, reps; streak: days), so body weight, calories, photos or journal can never travel. Blocks hide everything both ways and are never revealed (the blocked person gets "not found"). Reports are write-only for clients (moderation with the service role). Support is idempotent (primary key event + supporter).
- **Implemented:**
  - Server migration `20261219000001_social.sql`: `social_profiles` (own row only), `friendships`, `blocks`, `activity_events` (unique `user_id + source_key`), `supports`, `reports`; RLS on all; client writes only through security-definer functions `social_send_request`, `social_respond_request`, `social_remove_friend`, `social_block`, `social_unblock`, `social_connections`, `social_blocked_users`, `social_share_activity`, `social_feed`, `social_support`, `social_unsupport`, `social_report` (authenticated only; internal helpers not callable). Limits: 50 pending requests, 50 posts/day, 20 reports/day.
  - App: `features/social` (domain: handles, payload builders, feed parsing, support toggle; data: `socialRemote`; state: `socialStore`, `useSocialSession`; components: `SocialGate`, `ProfileForm`, `FeedCard`, `PublishToFriends`), screens `/social`, `/social-profile`, `/social-report`, Progress row "Amigos", "Publicar para mis amigos" on `/share-card` (workout and achievement). ES/EN texts.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new: 12 social domain tests). `npm run test:db`: all pass (new 9zd, 41 checks: anon locked out, own profile only, unique/valid handles, exact-handle requests, only the addressee accepts, crossed requests, sharing off by default, payload whitelist rejects body weight and calories, idempotent sharing, feed only for friends, one support per event, sharing off hides posts, reports write-only, block ends friendship/hides/not revealed, unblock, account deletion removes social data). `npm run test:api` (PostgREST 12.2.3): new `socialRemote.api.test.ts` drives the app's own data functions end to end. Two-user web E2E, dark + light, against a local PostgREST with a test-only auth stub: create profile (taken username error), request by "@Bob_Lifts", accept, Bob finishes a workout and posts it, Alice sees "Bob terminó un entreno", gives "¡Ánimo!" (count survives reload; Bob sees "Terminaste un entreno · 1 ánimo"), report a post (stored with reason, note and event), block → friends 0 for both and feed hidden, blocked list → unblock. Only console error: the expected 409 from the taken-username attempt.
- **Not tested:** on a phone; against the hosted project (migration not applied yet); publishing an achievement through the UI (covered by domain + SQL tests only).
- **Next action:** founder approves applying `20261219000001_social.sql` to the hosted project; then try it on two phones / accounts. Before social goes live: social data in the JSON export, moderation process for reports, legal text update (social section).

## Session 66 — 2026-12-19 — Social data in the export, legal drafts for Friends
- **Context:** founder: "Perfecto, sigue"; approved applying the social migration to the hosted project (decision card). Apply run 50524421182 (supabase-apply, mode apply) dispatched; waits for the founder's approval in GitHub.
- **Implemented:** JSON export `serverRecords.social` (own social profile, friends and requests by username, blocks, own posts, supports given; `unavailable` when that part cannot be read, so the rest of the export still works; reports are not readable by clients and the export says so). `fetchServerRecords` now needs `rpc` too. Data-export server note (ES/EN) mentions Friends. Draft privacy policy and terms (ES/EN) gained Friends: data, legal basis, retention, acceptable use; `LEGAL_VERSION` → `draft-2026-12-19`.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new export domain test); `npm run test:api` 5/5 (social export checked end to end against PostgREST).
- **Not tested:** on a phone.
- **Hosted:** run 50524421182 succeeded (founder approved in GitHub). Checked with the Supabase MCP: migration `20261219000001 social` recorded; RLS enabled on the six social tables; anon cannot execute any `social_*` function; `social_are_friends`, `social_blocked_between`, `social_require_uid` not callable by clients. Security advisor: the 12 client functions show the expected "security definer callable by signed-in users" warning (by design: each checks `auth.uid()`), `reports` "RLS without policies" (by design: write-only through `social_report`), and the existing "leaked password protection disabled" (Auth setting, founder step).
- **Next action:** founder tries Friends on the iPhone (two accounts needed to see the feed and the Support button).

## Session 67 — 2026-12-19 — Friends: records and what's new
- **Context:** founder: "Pues sigue".
- **Implemented:** `recordShares` (one `record` post per exercise that set a record in the workout, heaviest counted set, max 5, lifted weight only); "Publicar para mis amigos" on a workout also posts its records ("Publicado junto con N récords"); feed shows "batió un récord en <ejercicio> · 65 kg × 5" in the viewer's unit. In-app news without push: `newSupports` / `seenFromFeed`, device-only `useSocialSeenStore` (`fitgymness.socialSeen`, per account), `useSocialNews`; badge "N nuevas" on the Progress → Amigos row (incoming requests + new cheers) and a "Novedades" card on Amigos (marked seen when shown). No server change.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new: record posts, news), `npm run test:api` 5/5. Two-user web E2E dark + light against local PostgREST: request → Bob's badge "1 nueva"; two workouts (60 → 65 kg) → post → "Publicado junto con 1 récord"; Alice sees "Bob batió un récord en Press de banca con barra · 65 kg × 5" and cheers both posts → Bob's badge "2 nuevas" → card "2 ánimos nuevos en tus publicaciones" → gone after reload, badge gone; 0 console errors.
- **Not tested:** on a phone.

## Session 68 — 2026-12-19 — Friendly Rivalry
- **Context:** founder chose "Sí, con frases provisionales" (decision card).
- **Decisions (MASTER §5.12):** both people opt in (off by default); only records both chose to post are compared — same exercise id, same rep band (1-5, 6-12, 13-30), Epley e1RM within the band; the server recomputes the comparison and stores the numbers (the client cannot fake them); messages are phrase ids from a fixed TEMPORARY list (no free text = no abuse; about the lift only, nothing about the body); limits 1 per sender/recipient/exercise per 7 days and 10 per sender per day; a mute is never revealed (the sender sees "sent", nothing is stored); blocks stop and hide rivalries.
- **Implemented:** migration `20261219000002_rivalry.sql` (`social_profiles.rivalry_opt_in`, `rivalry_events`, `rivalry_mutes`, internal `rivalry_band` / `rivalry_best`, client functions `social_rivalry_targets`, `social_send_rivalry`, `social_rivalries`, `social_rivalries_seen`, `social_mute_rivalry`, `social_rivalry_muted`); domain `rivalryBand`, `estimatedMax`, `rivalryChances`, `unseenRivalries`; `src/content/rivalry.ts`; screen `/social-rivalry`; "Picar" on feed records; "Piques" section with mute; muted list in Perfil y privacidad; news badge/card count teases; export includes rivalry data.
- **Tested:** typecheck 0, lint 0, `npm test` all pass; `npm run test:db` all pass (new 9ze, 14 checks); `npm run test:api` 6/6 (new rivalry test). Two-user web E2E dark + light: Bob 65×5 and Alice 70×5 posted → only Alice gets "Picar" → phrase → "Pique enviado." → Bob's badge "1 nueva", card "1 pique nuevo", row "Alice te ha picado en Press de banca con barra «Nos vemos en el próximo récord.» 70 kg × 5 frente a 65 kg × 5" → mute hides it → muted list → unmute → badge gone; 0 console errors.
- **Not tested:** on a phone; hosted (migration needs the founder's approval in GitHub).
- **Hosted:** run 50528310054 succeeded (founder approved in GitHub). Checked with the Supabase MCP: last migration `20261219000002`; RLS on `rivalry_events` and `rivalry_mutes`; `social_profiles.rivalry_opt_in` present; anon cannot execute any new function; `rivalry_band` / `rivalry_best` not callable by clients.
- **Note:** one `npm run test:api` run failed right after `npm run test:db` (failure not captured); 5 reruns in a row passed. Watch for flakiness.

## Session 69 — 2026-12-20 — Report moderation
- **Context:** founder asked how reports get reviewed and chose option 1 ("Dale"): e-mail per report, admin-only moderation list in the app (Descartar / Ocultar contenido / Bloquear usuario), auto-hide at 3 reports from different people until reviewed. Apple requires acting on reports (guideline 1.2), aim < 24 h.
- **Implemented:** migration `20261220000001_moderation.sql` — `app_admins` (no client access; filled by hand with the service role), `social_suspensions` (own table so deleting the profile cannot escape it), `activity_events.hidden_at/hidden_by`; feed, support, share, friend request, rivalry respect hidden posts and suspensions (`suspended` result for the suspended person; for others a suspended person is simply not found); `social_report` auto-hides at ≥3 distinct open reporters; admin RPCs `admin_is_admin`, `admin_open_report_count`, `admin_open_reports`, `admin_moderate` (all refuse non-admins with 42501). App: `src/features/moderation` (domain/data/state), screen `/admin-reports`, "Revisar denuncias" row in Perfil (admins only, badge). Perfil's old "Amigos — planned" row now opens Amigos. E-mail alert: Edge Function `report-alert` (Database Webhook on `reports` INSERT, shared-secret header, Resend HTTP API; no names, notes or post text in the e-mail) with logic in `_shared/reportAlert.ts`; test helper `src/test/postgrestClient.ts` shared by the API tests.
- **Tested:** typecheck 0, lint 0, `npm test` all pass (new moderation + reportAlert unit tests); `npm run test:db` all pass (new 9zf); `npm run test:api` 7/7 (new moderation test). Web E2E dark + light (local PostgREST, seeded reports): admin sees "Revisar denuncias · 5 pendientes", list shows auto-hidden, "más de 24 h", note, person report; Descartar → 2 left (post visible again), Ocultar → 1, Bloquear → empty; DB end state checked (post 2 hidden by admin, 1 suspension); non-admin has no row and the direct URL shows nothing; 0 console errors.
- **Simulated / not done:** e-mail alert not deployed and never sent (no provider yet). Not tested on a phone. Hosted migration and making the founder an admin need his approval.
- **Hosted (2026-12-22):** run 50993102097 succeeded (founder approved). Checked with the Supabase MCP: last migration `20261220000001`; RLS on `app_admins` and `social_suspensions`; anon cannot execute `admin_open_reports`; clients cannot read `app_admins`. Founder's account (the only hosted account) added to `app_admins` with his approval.

## Session 70 — 2026-12-22 — Internal security review
- **Context:** founder (22/12): keep going with everything that needs no payment and no NIF; security review first, then notifications, then food.
- **Done:** review of the hosted project (advisors + SQL checks on RLS, policies, grants, definer functions, storage), Edge Functions, app secrets/session/logs, repo, npm audit. Report: `docs/SECURITY_REVIEW.md`.
- **Fixed:** migration `20261222000001_security_hardening.sql` — revoke client EXECUTE on trigger helpers; size cap on `training_preferences.equipment`. RLS test 9zg.
- **Tested:** typecheck 0, lint 0, `npm test` 704 passed / 7 skipped, `npm run test:db` all pass, `npm run test:api` 7/7.
- **Open (see report):** leaked-password protection (paid plan), server minimum password length 8 (free dashboard setting, founder), SMTP, per-user row caps, npm audit items in build tooling (wait for Expo patch), web build session storage.

## Session 71 — 2026-12-22 — Friends push notifications (prepared)
- **Context:** founder (22/12) asked to keep going with free work, notifications included. Remote push needs a real install with push credentials (Apple Developer account, paid), so the sending side is prepared and the preferences work now.
- **Implemented:** migration `20261222000002_push_notifications.sql` (`push_tokens`, `notification_settings`, RPCs `push_register` / `push_unregister`, service-role `push_plan` / `push_forget`); Edge Function `push-notify` + `_shared/push.ts` (ES/EN text with only the friend's name, Expo push batches of 100, forgets dead tokens); app feature `src/features/notifications` (availability: phone install outside Expo Go; permission shared with reminders; Expo push token with the EAS project id; register on start when already allowed; unregister on sign-out; tap opens Amigos only); "Avisos en el móvil" card in Perfil y privacidad; export includes preferences and registered devices (no token); privacy draft mentions push (LEGAL_VERSION draft-2026-12-22).
- **Tested:** typecheck 0, lint 0, `npm test` 712 passed / 8 skipped; `npm run test:db` all pass (new 9zh); `npm run test:api` 8/8 (new push test; sync export expectation updated). Web E2E dark: card shows the web note, toggles saved to the server and kept after reload (DB checked), 0 console errors.
- **Not done / simulated:** no push has ever been sent; `push-notify` not deployed; not tested on a phone. Steps in `supabase/README.md`.

## Session 72 — 2026-12-22 — Type what you ate (rule-based, no AI)
- **Context:** founder (22/12) asked to keep going with free work, food included. AI logging needs the Claude key (paid), so this is an on-device, rule-based first step that the AI version can replace or complement later.
- **Implemented:** `src/features/nutrition/domain/textLog.ts` (split by commas / "y" / "and" / new lines, quantities in digits, decimals, fractions or words, units g / kg / ml / l / pieces, plural-tolerant matching in Mis alimentos then Ciqual, own-language names preferred); screen `/text-log` (meal chips, text box, review cards with food chips, grams, include tick; "Añadir N alimentos" blocked until every included row has grams); entry points: pencil icon on each diary meal and a button on the add-food screen. Entries keep Ciqual attribution (own foods = manual values, as elsewhere).
- **Decisions:** grams are never guessed for pieces ("2 huevos" asks for grams) because typical portion weights would need a validated source; ml counted as g and said so.
- **Tested:** typecheck 0, lint 0, `npm test` 718 passed / 8 skipped (new textLog tests); web E2E dark + light: "150 g de arroz cocido, 2 huevos y un plátano, xyzzy" → 3 matched rows + 1 not found, add disabled until grams typed, 3 foods land in Comida; 0 console errors.
- **Not tested:** on a phone.

## Session 73 — 2026-12-24 — Store preparation (free parts)
- **Context:** founder (24/12): "haz todo lo que falte" without paying. Hosted check: run 51000148050 applied migrations `20261222000001` + `20261222000002` (founder approved); RLS on `push_tokens` / `notification_settings`, `push_plan` not client-callable, trigger helpers not executable by anon, equipment size check present (checked with the Supabase MCP).
- **Done:** `app.json` — iPhone only (no iPad screenshots needed), `usesNonExemptEncryption: false`, push entitlement on for builds, permission texts localised (`locales/es.json`, `locales/en.json`); `eas.json` with development / preview / production profiles; `expo-dev-client` installed (SDK 58 version). `docs/STORE_RELEASE.md`: founder steps, App Privacy answers, review notes, screenshots.
- **Checked:** `expo config --type introspect` shows ITSAppUsesNonExemptEncryption false, permission strings and `aps-environment`; web export OK; typecheck, lint, `npm test` pass.
- **Not done:** no native build (needs the Apple Developer account). `aps-environment` is `development` from the plugin default; confirm EAS sets production for store builds on the first build.

## Session 74 — 2026-12-24 — Pantry "use soon" reminder
- **Implemented:** `pantrySpecs` in `reminders/domain` (one-off notification on the day before an item's date at the chosen time, names merged per day, next 7 days, past time today skipped); `PantryReminder` setting persisted with the other reminders; DATE trigger in `reminderNotifier`; pantry items loaded only when the reminder is on; `useReminderSync` reschedules on pantry changes; "Despensa" section in Recordatorios.
- **Tested:** unit (domain + store with a fixed clock); typecheck, lint, `npm test` pass. Not tested on a phone (local notifications only fire on a device).

## Session 75 — 2026-12-24 — Swap an exercise during a workout
- **Implemented:** `workouts/domain/swap.ts` (`canSwap`: only with no completed set; `swapOptions` from `alternativesFor` with equipment / tracking / avoided flags and an "only my equipment" filter); `WorkoutRepository.replaceExercise` (refuses when a set is done; soft-deletes the planned sets, changes the exercise id, syncs as an update); `workoutStore.swapExercise` (adds one set pre-filled from last time); swap icon on `ExerciseBlock` (active workout only); screen `/workout/swap`.
- **Tested:** unit + repository tests; typecheck, lint, `npm test` pass; web E2E dark + light (free workout → bench press → swap → "Press inclinado con mancuernas" replaces it); 0 console errors. Not tested on a phone.

## Session 76 — 2026-12-24 — Take a cooked recipe from the pantry
- **Implemented:** `pantryUsage` (pantry domain): grams of each ingredient scaled to the servings logged, taken from pantry items with the same name (shopping-list name rule) measured in grams and not past their date, earliest date first; items without a quantity or in other units are left alone. `pantryStore.consume` applies it (lower amounts, remove items used up). After "Añadir a…" on the recipe log screen, a card asks "¿Lo restamos de la despensa?" with each change ("Arroz: 500 g → 350 g"); nothing changes without the tap.
- **Tested:** unit (pantryUsage); typecheck, lint, `npm test` pass; web E2E dark + light (pantry 500 g rice → recipe 2 servings with 300 g → log 1 serving → card → pantry 350 g); 0 console errors.

## Session 77 — 2026-12-24 — "Tengo poco tiempo" (shorter session)
- **Implemented:** `shortenPlan` (workouts domain, pure): fits the pending sets into the minutes left with a rough estimate (45 s per set + the exercise rest from the routine or the user's default; warm-ups 1 min, kept with the first working set). One working set of every exercise first, then more sets back in order, round by round. `workoutStore.shorten` re-checks against the current workout (a set completed meanwhile is kept) and removes exercises left with no set. New modal `/workout/shorten` (15/20/30/45/60 min chips, before → after per exercise, "Quitar estas series"); "Tengo poco tiempo" button on the active workout when there are pending sets.
- **Tested:** unit (7 cases); typecheck, lint, `npm test` (732 passed / 8 skipped); web E2E dark + light (3 exercises × 3 sets, 120 s rest → 15 min: 3→2, 3→2, 3→1; 0 console errors).
- **Not a coaching rule:** it only trims what was planned for today; no fatigue or deload logic.

## Session 78 — 2026-12-24 — Food trend ("Tendencia de comidas")
- **Implemented:** `nutritionTrend` (nutrition domain, pure) over 7 / 14 / 30 days ending yesterday: logged days, averages per logged day (empty days never count as 0), "≥" flags when a food lacks a value, macro energy split only when every food has all macros, days with complete energy within ±10 % of the user's goal. `DiaryRepository.listRange`, hook `useNutritionTrend` (reloads on focus). Screen `/nutrition-trend` (period selector, averages, goal line, per-day energy bars: dash = no data, grey = incomplete). Rows in Progreso and Nutrición. Wellbeing mode shows only the logged-days count.
- **Tested:** unit (4) + repository; typecheck, lint, `npm test`; web E2E dark + light (4 manual entries incl. one today and one without protein → "2 de 7 días", 1650 kcal, "≥ 38 g", split hidden; 30 días; 0 console errors).

## Session 79 — 2026-12-24 — Full workout history by month
- **Implemented:** the Gym tab only listed the last 20 workouts. New `calendar` domain (Monday-first month grid, month shift, local month bounds, workouts per day, month summary), `WorkoutRepository.listCompletedSessionsBetween` (shares the summary query), hook `useMonthHistory` (reloads when the history changes), screen `/workout-history` (month header with previous / next, calendar with training days filled, tap a day to see only that day, totals, list reusing `SessionHistoryList`). "Ver todo el historial" button on the Gym tab.
- **Tested:** unit (4) + repository; typecheck, lint, `npm test`; web E2E dark + light (2 workouts today → "Entrenos 2, Días 1, Series 2", day button "24 de diciembre: 2 entrenamientos", day filter, previous month empty; 0 console errors).

## Session 80 — 2026-12-24 — Plate calculator
- **Implemented:** `plates` domain (kg plates 25…1.25, lb plates 45…2.5, bars, greedy per side, missing amount, below-bar case, grouping), `platesStore` (bar + available plates per unit, persisted on the device, validated on load), screen `/plates` (total weight in the user's unit, optional `kg` param, drawing of one side, per-side list, bar and plate chips). Row "Calculadora de discos" on the Gym tab.
- **Tested:** unit (3) + store (1); typecheck, lint, `npm test`; web E2E dark + light (102,5 kg → 25 + 15 + 1,25 per side; without 1,25 → 100 kg, 2,5 kg missing; 15 kg below the bar; `?kg=60` with saved prefs; 0 console errors).

## Session 81 — 2026-12-24 — 1RM calculator
- **Implemented:** `oneRepMax` domain (Epley via the existing `estimateOneRepMax`, 1–12 reps; percentage table 100–50 % rounded to 2,5 kg or 5 lb), screen `/one-rep-max` (weight + reps, estimate, table rows open `/plates` with that weight), row on the Gym tab. Note: estimate only, no need to test a real max (warm-up + spotter if they do).
- **Tested:** unit (2); typecheck, lint, `npm test`; web E2E dark + light (100 kg × 5 → 116,7 kg; 80 % = 92,5 kg → plates 25 + 10 + 1,25; 15 reps rejected; 0 console errors).

## Session 82 — 2026-12-24 — Repeat a past workout
- **Implemented:** `repeatPlan` (workouts domain): completed sets only (type, weight, reps, time, distance, side; no RIR/RPE, not ticked), exercise order, supersets kept only when both members are repeated. `workoutStore.startFromSession` (same name and routine link, loads "previous" values and routine targets), hook `useRepeatWorkout`, button "Repetir este entreno" on the past-workout screen (busy / failed messages).
- **Tested:** unit (3); store test with SQLite (repeat → 100 kg × 5 unticked, the unfinished set is not copied, refused while active; also covers `shorten` removing an emptied exercise); typecheck, lint, `npm test`; web E2E dark + light (finish 60 kg × 5 → history → open → repeat → active workout pre-filled 60 / 5, unticked; 0 console errors).

## Session 83 — 2026-12-24 — Weekly summary reminder and reminder taps
- **Implemented:** `WeeklyReminder` (weekday 0–6 + time, normalized on load), `reminderPlan` 7th argument (one WEEKLY spec, counted in the budget comment), `REMINDER_ROUTES` + `routeForNotification` now opens the matching screen for a tapped local reminder (fixed list, own-property check so `toString` etc. are rejected). Store `weekly` / `setWeekly`, notification texts, new "Resumen semanal" section in Recordatorios (switch, weekday chips with localized names, time). Shared `ReminderTimeForm` now also used by the pantry time.
- **Tested:** unit (weekly plan, normalization, routes); typecheck, lint, `npm test`; web E2E dark + light (turn on, Sunday 20:30, survives reload; pantry time still saves). Real notifications and taps need a phone: **not tested on a device yet**.

## Session 84 — 2026-12-24 — Interval timer
- **Implemented:** `intervals` domain (presets Tabata / EMOM / custom, limits, total without rest after the last round, `intervalAt(config, elapsedMs)` → phase / round / seconds left / total left, field parsing). Screen `/interval-timer` (format selector, custom fields with ranges, big countdown with phase colour, round and total left, start / pause / resume / reset / again; stops ticking at the end; light haptic per phase change and success at the end via `useHaptics`, so it respects the setting). Row on the Gym tab. Foreground only (stated on screen); a lock-screen version belongs with the planned Live Activity work (needs a dev build).
- **Tested:** unit (4); typecheck, lint, `npm test`; web E2E dark + light (custom 5/3 × 2: prepare → pause frozen → work round 1 → rest → done + "Otra vez"; 0 console errors).

## Session 85 — 2026-12-24 — Provisional app icon
- **Implemented:** the app still had the Expo template icon (blue "A" on a grid). Replaced with a TEMPORARY icon set in the app identity (italic "F" + progress ring, black + green) for iOS, Android adaptive (foreground in the safe zone, solid background, white monochrome), favicon and splash image. Generated from the bundled Barlow Semi Condensed font (OFL). Notes in `docs/STORE_RELEASE.md`. Founder can swap in a designed logo.
- **Tested:** visual check of the generated files only (a phone home screen needs a build).

## Session 86 — 2026-12-24 — Review of today's features
- Reviewed sessions 76–85 for bugs: no FK / uniqueness issue when repeating a workout (routine link and superset ids are free text on device and server), month query bounds compare ISO strings correctly, pantry subtraction already limited to gram items (pantry has no kg unit). One fix: the interval timer announced every second to screen readers (live region on the whole card); now only the phase change is announced.
- Hosted: run 51000148050 completed successfully on 2026-12-22 (migrations `20261222000001` + `20261222000002`), rechecked via the GitHub API.
- **Tested:** typecheck, lint, `npm test`.
