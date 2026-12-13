# Fitgymness — Progress Log

## Current phase
**Phase 0 — Foundations: complete.** Next: Phase 1 (core application).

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
