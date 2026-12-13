# Fitgymness — Roadmap

Statuses: **Planned** · **In progress** · **Implemented** (code exists, not fully covered by tests) · **Tested** (automated tests executed and passing) · **Blocked** (waiting on a decision/credential).
Priority: P0 (must, current phase) · P1 (next) · P2 (later).
Full feature definitions: `FITGYMNESS_MASTER.md`. Session log: `PROGRESS.md`.

_Last updated: 2026-12-13 (session 1)._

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
| Supabase project + schema + RLS | Blocked (founder approval / account) | P0 | — | RLS tests prove isolation. |
| Authentication (email, Google, Apple) | Blocked (Supabase, Apple/Google dev accounts) | P0 | Supabase | Real sign-in on device; no fake auth. |
| Onboarding (MASTER §5.1) | Planned | P0 | auth (can start local-first) | ≤3 min, editable, 18+ gate. |
| User profile & preferences sync | In progress (local settings store) | P0 | auth | Settings persist; sync once auth exists. |
| Home dashboard v1 (real cards, reorder/hide) | In progress | P1 | diary, workouts | No fabricated data. |
| Exercise library v1 (filters, detail, favorites, custom) | In progress (search + muscle filter, 30 seed exercises) | P0 | — | Licensed media only; unverified content labelled. |
| Workout logging — core sets/reps/weight/kg-lb/warm-up/drop/failure | Tested | P0 | — | See Phase 0. |
| Workout logging — RIR/RPE inputs, supersets, unilateral UI, notes per exercise | Planned (schema columns for RIR/RPE exist) | P0 | — | Editable per set. |
| Rest timer (auto + manual, background notification) | In progress (auto in-app timer, +15 s, skip) | P0 | notifications | Fires when app backgrounded. |
| Personal records (detection) | Tested | P0 | — | Domain tests pass. |
| Personal records (stored table + PR history screen) | Planned | P1 | — | Recomputed on edit/delete. |
| Routine creation & templates | Planned | P0 | library | Start workout from routine. |
| Basic nutrition diary (manual, search) | Planned | P0 | food data source | Raw/cooked explicit; offline recent foods. |
| Nutritional calculator (BMR/TDEE/macros, safety floors) | Planned | P0 | profile | Reference-value tests. |
| Basic statistics | In progress (totals + history list) | P1 | — | — |
| Secure sync (outbox, idempotent upserts) | Planned (schema ready: UUIDs, timestamps, soft delete, sync_status) | P0 | Supabase | No duplicates after retries; conflict tests. |
| Data export & account deletion | Planned | P0 | auth | GDPR flows work end-to-end. |
| Sentry (privacy-scrubbed) | Planned | P1 | founder approval | No PII in events. |

## Phase 2 — Intelligence

| Feature | Status | Pri | Depends on |
|---|---|---|---|
| Server-side AI layer (provider-agnostic, quotas, usage ledger) | Planned | P0 | Supabase Edge Functions, AI provider key |
| AI meal photo (estimate → review → confirm) | Planned | P0 | AI layer, food DB |
| AI text logging | Planned | P0 | AI layer, food DB |
| Voice logging | Planned | P2 | text logging |
| Nutrition label recognition | Planned | P1 | AI layer |
| Barcode scanning (Open Food Facts) | Planned | P1 | camera |
| Validated food data (FDC/OFF) | Planned | P0 | licensing review |
| Adaptive training & substitutions | Planned | P1 | library metadata, rules review |
| Personalized coach (proposals, tool permissions) | Planned | P1 | AI layer |

## Phase 3 — Nutrition ecosystem

Recipe library · ingredient search · custom recipes · weekly meal planning · smart shopping list · budget-aware planning · pantry · substitutions · batch cooking · cook with what you have — **all Planned** (P1–P2). Depends on food DB, diary and pricing policy (estimates only).

## Phase 4 — Progress & personal victory

Advanced statistics · muscle heatmap · **Power Level / Power XP ledger** · PR animations · Victory achievements · habits · hydration · recovery · weekly reports · shareable cards — **all Planned**. Power XP depends on stored PRs + founder approval of thresholds/names.

## Phase 5 — Social & commercial release

Friends · activity feed · Support button · Friendly Rivalry · notifications · privacy controls · moderation · RevenueCat · subscription management · professional (medical/nutrition) review · security review · beta · store preparation · release — **all Planned**. RevenueCat **Blocked** on founder approval (paid/external account).

## Phase 6 — Expansion

Health integrations (Apple Health, Health Connect) · smartwatch apps · advanced community · groups & challenges · supermarket integrations · family plans · trainer accounts · gym licences — **all Planned**.
