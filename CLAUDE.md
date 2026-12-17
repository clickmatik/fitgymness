# CLAUDE.md — Fitgymness project instructions

Expo-specific guidance (SDK changes, commands, EAS): @AGENTS.md

## Before any work
1. Read `FITGYMNESS_MASTER.md` (product truth), `ROADMAP.md` (status), `PROGRESS.md` (last session, known bugs, next action).
2. Inspect the code you will touch. Identify regressions risk before editing.
3. Implement one manageable vertical slice; run checks; update docs.

## Current plan (founder decisions, 2026-12-17)
- Goal: publish on the App Store around June 2027. Ship a minimum publishable version first (what exists today + subscriptions), then add the rest gradually.
- Order: (1) environment ready → (2) test on the founder's iPhone (Expo Go first, development build once there is an Apple Developer account) → (3) minimum publishable version: Free/Pro split, RevenueCat, legal/privacy texts, auth email, store listing, TestFlight beta → (4) after launch: AI coach, achievements / Power Level, social.
- Freemium (see MASTER §pricing): free app, some features gated behind Pro.
- Founder promotes the app on social media before launch; the TestFlight beta is what gets shown.
- The founder has an iPhone (no Android yet) and no Apple / Google developer accounts yet.
- Claude does nearly all the implementation; the founder does not code.

## Communication
- Talk to the founder **in Spanish**. Code, identifiers, commits and internal docs in **English**.
- Explain important technical decisions plainly. Push back on decisions that hurt security, scalability, usability or cost.
- Always report: what is **implemented**, what is **simulated/sample data**, what is **planned**. Never call something tested unless the test ran and passed.

## Architecture rules
- Routes in `src/app/` stay thin. Feature code in `src/features/<feature>/{domain,data,state,components}`.
- `domain/` = pure TS (no React, no Expo, no SQL). All maths lives here, deterministic and unit-tested.
- `data/` = the only place with SQL / network. Routes never import `data/` directly; go through `state/` hooks/stores.
- Local DB changes only via new numbered migrations in `src/db/migrations.ts`. Server changes only via new files in `supabase/migrations/` with RLS + tests in `supabase/tests/rls.test.sql`. Never edit a shipped migration; keep SQLite and server schemas in step.
- Every persisted record: client-generated UUID, `created_at`, `updated_at`; soft delete where sync applies.
- Idempotency for anything that can be duplicated (sync, XP, support events, entitlements).
- Path alias `@/` → `src/`.

## Design system rules
- Use tokens from `src/theme/tokens.ts` and primitives from `src/components/ui`. No hard-coded colors/sizes in screens.
- Icons: Ionicons via `@expo/vector-icons` only. No emojis as icons.
- All user-facing text through i18n (`src/i18n/locales/{es,en}.ts`). Founder copy (slogans, phrases, achievement names) in `src/content/` and marked TEMPORARY.
- Every interactive element: `accessibilityRole` + `accessibilityLabel`, ≥44pt target. Respect reduced motion and safe areas. Support light + dark.

## Security
- Never put secrets in the app. Only non-secret `EXPO_PUBLIC_*` vars in the client. Secrets live in Supabase Edge Function secrets.
- RLS on every user table. Never log health/nutrition data or PII.
- AI calls only server-side, schema-validated, quota-limited. No fake AI, payments, auth or integrations presented as real; dev mocks must be visibly labelled.
- No paid services, deployments or external accounts without founder approval. Code changes: founder approved pushing straight to `main` (no PRs) once the quality gates pass (2026-12-17).

## Dependencies
- Install with `npx expo install <pkg>` (offline fallback in this sandbox: `EXPO_OFFLINE=1 npx expo install <pkg>`).
- Add a dependency only when it clearly earns its place; prefer Expo modules. Verify versions in `node_modules/expo/bundledNativeModules.json`. Never invent versions or APIs — read the installed package types.

## Quality gates (run before declaring done)
```
npm run typecheck && npm run lint && npm test
npm run test:db   # when supabase/ changes (needs local PostgreSQL)
npm run test:api  # when sync or supabase/ changes (needs PostgreSQL + POSTGREST_BIN)
```
- Add unit tests for every domain function you add or change. Fix failures; never skip or hide them.
- Preserve existing features. Don't rewrite large areas without reason. Small, focused commits.

## Docs upkeep
- Update `ROADMAP.md` statuses (Planned / In progress / Implemented / Tested / Blocked) and append a dated entry to `PROGRESS.md` after every significant session.
- Never delete planned features from `FITGYMNESS_MASTER.md`.
