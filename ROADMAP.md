# Fitgymness — Roadmap

Statuses: **Planned** · **In progress** · **Implemented** (code exists, not fully covered by tests) · **Tested** (automated tests executed and passing) · **Blocked** (waiting on a decision/credential).
Priority: P0 (must, current phase) · P1 (next) · P2 (later).
Full feature definitions: `FITGYMNESS_MASTER.md`. Session log: `PROGRESS.md`.

_Last updated: 2026-12-16 (session 37)._

---

## Phase 0 — Foundations

| Feature | Status | Pri | Depends on | Acceptance criteria |
|---|---|---|---|---|
| Environment inspection | Implemented | P0 | — | Node, npm, Git, Expo SDK verified (see PROGRESS). |
| Permanent docs (MASTER, CLAUDE, ROADMAP, PROGRESS, README) | Implemented | P0 | — | Files exist and are consistent. |
| Git repository (local) | Implemented | P0 | — | Commits on `main`; no remote push without approval. |
| Expo app (SDK 58, RN 0.88, React 19.3) | Implemented | P0 | — | Bundles for web export; typecheck clean. |
| Strict TypeScript (+ `noUncheckedIndexedAccess`) | Tested | P0 | — | `npm run typecheck` passes. |
| Lint (eslint-config-expo) | Tested | P0 | — | `npm run lint` passes with 0 warnings. |
| Architecture & folders | Implemented | P0 | — | Layering per MASTER §7.2. |
| Design tokens (dark/light) | Implemented | P0 | — | No hard-coded colors in screens; both schemes verified visually (web). |
| Reusable UI components | Implemented | P0 | tokens | Text, Button, IconButton, Card, Chip, Segmented, Stat, StatusBadge, FeatureRow, Screen. |
| Localization ES/EN | Tested | P0 | — | Key parity test passes; language switch in Settings. |
| Five-tab navigation + profile/settings top-right | Implemented | P0 | router | Verified in web E2E run. |
| Initial screens (Home, Gym, Nutrition, Coach, Progress, Profile, Settings) | Implemented | P0 | nav | Placeholders labelled with phase/status badges. |
| Local persistence (SQLite + migrations) | Tested | P0 | — | Migration idempotency test passes. |
| Workout logging vertical slice | Tested | P0 | SQLite | Repository tests + web E2E (log, reload-recover, finish, PR). |

## Phase 1 — Core application

| Feature | Status | Pri | Depends on | Acceptance criteria |
|---|---|---|---|---|
| Supabase schema + RLS (profiles, preferences, consents, workouts, account deletion) | Tested (21 RLS/integrity checks on PostgreSQL 16) | P0 | — | RLS tests prove isolation. |
| Supabase hosted project | Implemented (project created, schema verified by `Supabase check`, migration history recorded; sign-up not yet run on device) | P0 | — | Migration applied; sign-up works on device. |
| Authentication — email + password | Implemented (UI + validation tested; not yet run against a real Supabase project) | P0 | hosted project | Real sign-in on device; no fake auth. |
| Authentication — Google / Apple | Blocked (Apple Developer + Google Cloud OAuth accounts) | P1 | dev accounts | Native sign-in on device. |
| Onboarding v1 — name, birth date (18+ gate), goals, experience, days, minutes, location, limitations | Tested (domain tests + web E2E) | P0 | — | ≤3 min, editable, 18+ gate. |
| Onboarding v2 — equipment lists, preferred/avoided exercises, diet, allergies, budget, schedules, sleep | Implemented | P1 | nutrition module | Equipment list Implemented + Tested (web E2E, Session 29): onboarding/preferences step, synced via existing `training_preferences.equipment`, library chip "Con mi equipo". Preferred (= favorites) / avoided exercises Implemented + Tested (web E2E, Session 30); server migration `20261216000002_avoided_exercises.sql` applied (run 49825830857). Diet + allergies Implemented + Tested (web E2E, Session 31): onboarding "Food" step, OFF allergen/trace/vegan warnings in search and diary entry; server migration `20261216000003_diet_allergens.sql` applied (run 49832400432). Budget, cooking time, household, meals/day, training time and sleep schedule Implemented + Tested (web E2E, Session 32) as the optional "Tu día" step — stored and synced only; meal plans / reminders that will use them are still Planned. Server migration `20261216000004_daily_routine.sql` applied (run 49835200708). Daily activity: already covered by the nutrition calculator. Editable later. |
| User profile & preferences sync (push) | Implemented (not yet run against real Supabase) | P0 | hosted project | Local changes reach `profiles`/`training_preferences`. |
| Home dashboard v1 (real cards, reorder/hide) | **Tested** (unit + web E2E): today's workout (start free / latest routines / resume), today's nutrition (real totals, wellbeing count only), quick log (manual, basic foods, barcode), week, last workout; reorder/hide per device. Water card: Tested (web E2E, Session 35). Habits card: Tested (web E2E, Session 36). Sleep card: Tested (web E2E, Session 37). Steps, achievements, Power Level and coach cards: Planned (need their data sources first). | P1 | diary, workouts | No fabricated data. |
| Exercise library v1 (filters, detail, favorites, custom) | In progress — search + filters (muscle, equipment, level, movement, favorites), detail with alternatives, synced favorites: **Tested** (unit, RLS, API, web E2E; server migration `20261215000005` applied to the hosted project). Custom exercises (create, edit, soft delete, usable in workouts and routines, synced): **Tested** (unit, RLS, API, web E2E; server migration `20261215000006` applied to the hosted project). Technique guides/media: Blocked on written + professionally reviewed content. | P0 | — | Licensed media only; unverified content labelled. |
| Workout logging — core sets/reps/weight/kg-lb/warm-up/drop/failure | Tested | P0 | — | See Phase 0. |
| Workout logging — RIR/RPE per set (user picks scale in Settings) | Tested (domain tests + web E2E) | P0 | — | Editable per set. |
| Past workouts — detail screen, edit (name, notes, sets, add/remove/reorder exercises), delete (soft delete synced to all devices) | Tested (repository + store tests, web E2E; not tested on a phone) | P0 | — | Stats and records recompute automatically. Editing date, start time and duration: Tested (domain + repository tests, web E2E). |
| Workout logging — supersets (workouts + routines; rest only after the last exercise of the superset) and notes per exercise | Tested locally (domain, repository, store, RLS, PostgREST API, web E2E; not tested on a phone). Server migration `20261215000007` applied to the hosted project | P1 | — | Editable per set. |
| Workout logging — unilateral UI (left/right per set, alternating, per-side balance; custom exercises can be unilateral) | Tested locally (domain, repository, RLS, PostgREST API, web E2E; not tested on a phone). Server migration `20261215000008` applied to the hosted project | P1 | — | Editable per set. |
| Rest timer (auto + manual, background notification) | Implemented (in-app timer, +15 s, skip, survives closing the workout screen and app restarts; local notification via expo-notifications with a Settings toggle — domain/store tests + web E2E; **notification not yet verified on a real phone**) | P0 | notifications | Fires when app backgrounded. |
| Personal records (detection) | Tested | P0 | — | Domain tests pass. |
| Personal records (bests + PR history screen + recent records) | Tested | P1 | — | Derived from completed sets (not stored): always consistent after edit/delete/sync, no migration. Domain + repository tests and web E2E pass; not tested on a phone. Power XP ledger stays separate. |
| Routines — create/edit/delete, target sets/reps/rest, start from routine (pre-filled from last time), save workout as routine, sync push | Tested (domain + repository + sync tests, RLS tests, web E2E) | P0 | library | Start workout from routine. |
| Routines — weekly calendar (planned weekdays per routine, "Esta semana" in Gym, "Hoy toca" on Home, done marks, no failure marks) | Tested (domain + repository + sync tests, RLS tests, API test, web E2E); server migration applied 2026-12-16 | P1 | routines | Synced with the routine row. |
| Routines — folders (group, collapse, rename, merge, remove folder) | Tested (domain + repository + sync tests, RLS tests, API test, web E2E); server migration applied 2026-12-16 | P1 | routines | Folder = name on each routine, synced with it; no separate table. |
| Routines — sharing, program templates | Implemented | P1 | routines | — |
| Basic nutrition diary — manual entries (per serving or per 100 g from the label, 4 meals, day navigation, totals, recent foods, edit/delete, wellbeing mode hides numbers, offline + sync) | Tested (domain + repository + sync tests, RLS suite, PostgREST API test, web E2E) | P0 | — | Unknown values stay unknown; no fabricated data. |
| Nutrition diary — product search on Open Food Facts (text search, Spain market, per-100 g prefill, label serving, consistency flag, ODbL attribution, entry origin synced) | Implemented (domain/client/store/migration tests, RLS + PostgREST API tests, web E2E against live OFF with native headers; not yet run on a device; server migration `20261215000003` applied to the hosted project) | P0 | — | Search on submit only, ≤8/min per device; OFF outage shows a manual-entry fallback. |
| Nutrition diary — verified basic foods (raw/cooked) | Implemented (161 foods from the official Anses-Ciqual 2025 table, Open Licence; generator pinned to the file's sha256; domain/dataset/migration tests, RLS + PostgREST API tests, web E2E; server migration `20261215000004` applied to the hosted project; Spanish names are our translations, not yet reviewed by a nutrition professional) | P0 | — | Raw/cooked explicit. Searched on the device, nothing sent. |
| Nutritional calculator (BMR/TDEE/macros, safety floors) | Tested (reference-value domain tests + web E2E; inputs/targets local-only; **professional nutrition review pending before release**) | P0 | profile | Reference-value tests. |
| Daily targets in the diary (progress bars, remaining, manual adjustment) | Tested (web E2E) | P0 | calculator | — |
| Calculator inputs/targets sync (server table + explicit health-data consent) | Implemented (migration applied 2026-12-16; consent text pending legal review) | P1 | legal review | Same values on every device. |
| Basic statistics (period 4 weeks / 12 weeks / all: workouts, sets, volume, total and average time, weeks trained; weekly bars for workouts or volume; sets per primary muscle) | Tested (domain + repository tests, web E2E; not tested on a phone) | P1 | — | Real totals over all completed workouts; no streaks; no fabricated values. |
| Per-exercise progress (e1RM / top weight / volume / reps / duration per session, bar chart, change since first session) | Tested (domain + repository tests, web E2E) | P1 | workouts | Local data only; no fabricated values. |
| Secure sync — push (outbox, idempotent upserts, account ownership guard) | Tested (engine tests, RLS suite, API integration test on PostgREST) | P0 | hosted project | No duplicates after retries; conflict tests. |
| Secure sync — pull / restore on a new device (workouts, routines; LWW, keyset paging, overlap window) | Tested (engine tests + API integration test on PostgREST/PostgreSQL with RLS; not yet on hosted Supabase) | P0 | push | Data appears on second device. |
| Profile / preferences pull on a new device (skip onboarding via "Ya tengo cuenta") | Tested (domain tests + web E2E with simulated Supabase) | P0 | pull sync | Returning user not asked to onboard again. |
| Email code confirmation on sign-up + password reset by email code | Tested (web E2E with simulated Supabase; needs email templates with `{{ .Token }}`) | P0 | Supabase templates | Works in Expo Go and store builds. |
| Custom SMTP for auth emails | Blocked (founder decision: provider) | P1 | — | No rate limits in production. |
| Account deletion (server data) | Implemented (RPC tested in RLS suite; UI not run against real project) | P0 | auth | GDPR erasure end-to-end. |
| Data export (device → JSON file, plus CSV tables for workout sets and the nutrition diary: share sheet on mobile, download on web) | Implemented (domain + repository unit tests, web E2E for JSON and both CSVs; not yet run on a device). The JSON includes the server consent history when signed in, with an explicit "unavailable" status when the server cannot be reached (PostgREST API test, web E2E signed out). | P0 | auth | Download of all personal data. |
| Consent management (cloud storage consent recorded) | Implemented (final legal texts pending) | P0 | legal review | Versioned, auditable. |
| Session storage hardening (encrypted at rest) | Implemented — logic unit-tested (real AES-GCM in Node); on-device check pending (iPhone) | P1 | — | Tokens not stored in plaintext. AES-256-GCM (expo-crypto), key in Keychain/Keystore (expo-secure-store, this device only). Web keeps plain localStorage (no secure key store). |
| Sentry (privacy-scrubbed) | Planned | P1 | founder approval | No PII in events. |

## Phase 2 — Intelligence

| Feature | Status | Pri | Depends on |
|---|---|---|---|
| Server-side AI layer (provider-agnostic, quotas, usage ledger) | Planned | P0 | Supabase Edge Functions, AI provider key |
| AI meal photo (estimate → review → confirm) | Planned | P0 | AI layer, food DB |
| AI text logging | Planned | P0 | AI layer, food DB |
| Voice logging | Planned | P2 | text logging |
| Nutrition label recognition | Planned | P1 | AI layer |
| Barcode scanning (Open Food Facts) | Implemented (barcode validation, v3 lookup, store and E2E with typed codes against live OFF; **camera scanning not yet run on a device**) | P1 | camera |
| Validated food data (FDC/OFF) | Planned | P0 | licensing review |
| Adaptive training & substitutions | Planned | P1 | library metadata, rules review |
| Personalized coach (proposals, tool permissions) | Planned | P1 | AI layer |

## Phase 3 — Nutrition ecosystem

| Feature | Status | Pri | Depends on | Acceptance criteria |
|---|---|---|---|---|
| Saved meals — save the foods of a diary meal under a name (copies with their source and values), log a saved meal into any meal of the shown day in one go, delete; Nutrition tab row + "Guardar como comida" in each meal with foods; synced; in the JSON export | Tested locally (domain, repository, sync push/pull, RLS 9t, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261216000009_saved_meals.sql` applied 2026-12-16 (run 49900338242). | P1 | diary | Unknown values stay unknown; Open Food Facts / Ciqual attribution kept; editing the diary never changes a saved meal. |
| Copy a meal from another day — from each diary meal: pick a source day and meal, untick foods, copy them (same values and source) into the meal of the day shown | Tested locally (domain test, web E2E; not tested on a phone). No migration: copies are ordinary diary entries. | P1 | diary | Unknown values stay unknown; nothing is copied without an explicit tap; copying into the same meal is allowed but explained. |
| Custom foods ("Mis alimentos") — the user's own foods (name, optional brand, values per 100 g, usual serving), search ignoring case/accents, edit/delete; choosing one opens the entry form per 100 g with the usual grams (manual entry; values kept in wellbeing mode); synced; in the JSON export | Tested locally (domain, repository, sync push/pull, RLS 9u, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261216000010_custom_foods.sql` applied 2026-12-17 (run 50001177256). | P1 | diary | Values are the user's own and labelled as unverified; blanks are unknown, never 0; per-100 g sanity limits (kcal ≤ 900, macros ≤ 100 g in total). |
| Custom recipes ("Mis recetas") — name, servings (1–50), up to 40 ingredients by raw weight with values per 100 g (from Alimentos básicos / Ciqual, Mis alimentos, Open Food Facts search or barcode, or typed); per-serving totals that stay unknown when any ingredient lacks a value (and name it); log 0,1–20 servings into any meal as one diary entry ("Lentejas · 1,5 raciones"); edit/delete; wellbeing mode hides numbers; synced; in the JSON export | Tested locally (domain, repository, sync push/pull, RLS 9w, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261217000002_recipes.sql` applied 2026-12-17 (run 50018493020). | P1 | diary, food DB | Unknown values stay unknown; Ciqual / Open Food Facts attribution kept while the values are the published ones; editing a recipe never changes logged entries. |
| Shopping list (first slice) — quick add by name; items with optional quantity (g/kg, ml/l, pieces) and aisle (9 fixed categories); same product in the same unit merges into one pending line (a quantity never joins a line without one); a re-added product keeps its previous aisle; bought checkboxes (bought section, "Quitar lo comprado"); add a recipe's ingredients scaled to the servings to shop for, unticking what you have; edit/delete; synced; in the JSON export. No prices (estimates later, labelled). | Tested locally (domain, repository, sync push/pull, RLS 9x, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261217000003_shopping_items.sql` **not yet applied** to the hosted project (needs founder approval). | P1 | recipes | Quantities are never summed across unit kinds; no invented prices; bought items are never reused for new additions. |

Recipe library · ingredient search · weekly meal planning · smart shopping list from a meal plan (pantry subtraction, shared lists, price estimates, spend, budget) · budget-aware planning · pantry · substitutions · batch cooking · cook with what you have — **all Planned** (P1–P2). Depends on food DB, diary and pricing policy (estimates only).

## Phase 4 — Progress & personal victory

| Feature | Status | Pri | Depends on | Acceptance criteria |
|---|---|---|---|---|
| Hydration — water log (quick add 250/330/500 ml, custom amount, undo, per-day list, delete, optional daily goal, last 7 days; Home card + Nutrition tab card; synced; in the JSON export) | Tested locally (domain, repository, sync push/pull, RLS 9q, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261216000006_water_logs.sql` applied 2026-12-16 (run 49847236607). EFSA reference text pending professional review. Reminders: Planned. | P1 | — | Real logs only; no goal unless the user sets one; days without logs never shown as failures. |
| Habits — custom habits (name or suggestion, icon, planned weekdays, pause, order, delete), day checklist with "X de Y esta semana", no streaks and no missed marks; Home card + Progress entry; synced; in the JSON export | Tested locally (domain, repository, sync push/pull, RLS 9r, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261216000007_habits.sql` applied 2026-12-16 (run 49855373339). Suggestions are TEMPORARY founder copy. Reminders: Planned. | P1 | — | Only real checks; a day without a check is never shown as a failure. |
| Sleep log — one night per wake-up date (bedtime, wake time, optional feeling 1–5), prefilled from "Tu día", 7-night list with averages of logged nights only, edit/delete; Home card + Progress entry; synced; in the JSON export | Tested locally (domain, repository, sync push/pull, RLS 9s, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261216000008_sleep_logs.sql` applied 2026-12-16 (run 49877937003). AASM/SRS reference text pending professional review. Time in bed as reported, not measured sleep. | P1 | — | No scores or judgement; unlogged nights are not counted. |
| Weight and measurements — optional bodyweight (kg/lb per setting) and waist, hips, chest, arm, thigh (cm or inches per setting; stored in cm), one entry per day; line chart per value over the period (tap a point for its value); changes between first and latest entry over 30 days / 90 days / all; last 20 entries; Progress entry; in the JSON export; **synced only with its own separate consent** (`body_log_sync`, off by default; withdrawing deletes the server copy) | Tested locally (domain, repository, consent gate in push/pull, RLS 9v, PostgREST API, schema check, web E2E; not tested on a phone). Server migration `20261217000001_body_logs.sql` applied 2026-12-17 (run 50006908634). Consent text is a draft pending legal review. Chart and inches: Tested (unit + web E2E, Session 44); not tested on a phone. | P1 | — | No targets, no BMI, no colours that judge a change; unmeasured values are never shown as zero. |
| Weekly wellbeing summary — one Monday–Sunday week in one place: workouts (count, counted sets, minutes), days with meals logged, water (days, average, days at goal), habits (ticked of due days so far, plus extra days), sleep (nights, average time in bed); week switcher capped at the current week; rows open each section; Progress entry + link on the Home week card | Tested locally (domain + repository tests, web E2E; not tested on a phone). Built from local data only; no migration. | P1 | hydration, habits, sleep, diary, workouts | Only reports what was logged: no score, no comparison between weeks, nothing counted as missed; future days of the current week are not counted as due. |
| Water, workout and habit reminders — local repeating notifications: water every 1–4 h within a chosen window (max 16 a day), one workout reminder at a chosen time on each weekday some routine is planned for (title "Hoy toca: <rutinas>", rescheduled when routines change; Session 46), one reminder per habit at its own time on its planned days (paused habits none); budget of 60 scheduled reminders (iOS limit 64) with "does not fit" shown; permission asked only when turning one on; denied/web states explained; device-only, not synced | Tested locally (domain + store tests, web E2E of settings UI; **scheduling only runs on a phone and has not been tested on one**). No migration. | P1 | habits, hydration, routine week plan | Neutral wording only ("¿Un poco de agua?", "Tu recordatorio de hoy"); never mentions missed days; no push server, nothing leaves the device. |

Muscle map ("Músculos por semana": counted sets per muscle × week over 4 / 8 / 12 weeks, optional secondary muscles at ½ set, last time each muscle was trained, per-week detail; no targets) — **Tested** (unit + web E2E, Session 45; not tested on a phone). Advanced statistics · **Power Level / Power XP ledger** · PR animations · Victory achievements · recovery · shareable weekly reports · shareable cards — **all Planned**. Power XP depends on stored PRs + founder approval of thresholds/names.

## Phase 5 — Social & commercial release

Friends · activity feed · Support button · Friendly Rivalry · notifications · privacy controls · moderation · RevenueCat · subscription management · professional (medical/nutrition) review · security review · beta · store preparation · release — **all Planned**. RevenueCat **Blocked** on founder approval (paid/external account).

## Phase 6 — Expansion

Health integrations (Apple Health, Health Connect) · smartwatch apps · advanced community · groups & challenges · supermarket integrations · family plans · trainer accounts · gym licences — **all Planned**.
