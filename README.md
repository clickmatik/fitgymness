# Fitgymness — WIN YOURSELF.

Fitness, nutrition, healthy-lifestyle and personal-improvement app for iOS and Android.
Product spec: [`FITGYMNESS_MASTER.md`](FITGYMNESS_MASTER.md) · Status: [`ROADMAP.md`](ROADMAP.md) · Log: [`PROGRESS.md`](PROGRESS.md) · Dev rules: [`CLAUDE.md`](CLAUDE.md)

## Tech stack

| Area | Choice |
|---|---|
| App | React Native 0.88 + Expo SDK 58, TypeScript (strict) |
| Navigation | Expo Router (`src/app`) |
| Local data / offline | `expo-sqlite` (workouts), `expo-sqlite/kv-store` (settings) |
| State | Zustand (client); TanStack Query planned for server state |
| i18n | i18next + react-i18next + expo-localization (ES / EN) |
| Icons / haptics / ids | `@expo/vector-icons` (Ionicons), `expo-haptics`, `expo-crypto` UUIDs |
| Tests / lint | Jest (`jest-expo`), ESLint (`eslint-config-expo`) |
| Backend | Supabase (Postgres + RLS, Auth) — schema in `supabase/`; Storage, Edge Functions, RevenueCat, Sentry planned |

## Requirements

- Node.js 20+ (developed on Node 22) and npm.
- Phone: the **Expo Go** app (App Store / Google Play) for quick testing, or a development build later.

## Install & run

```bash
npm install
```

```bash
npx expo start
```

Then scan the QR code (see below). Other commands:

| Command | What it does |
|---|---|
| `npm start` | Expo dev server (QR for phone) |
| `npm run android` / `npm run ios` | Dev server and open on an emulator/simulator if installed (iOS simulator needs macOS) |
| `npm run web:preview` | Export the web build and serve it at http://localhost:8082 with the headers SQLite needs (QA preview only) |
| `npm run typecheck` | TypeScript strict check |
| `npm run lint` | ESLint |
| `npm test` | Jest unit + repository tests (uses Node's built-in SQLite) |
| `npm run check` | typecheck + lint + tests |
| `npm run test:db` | RLS / database tests (needs a local PostgreSQL 15+ server) |
| `npm run test:api` | Sync code against real PostgREST + PostgreSQL (needs `POSTGREST_BIN`, see `supabase/README.md`) |

## Run it on your phone

1. Install **Expo Go** on your phone.
2. On your computer, in the project folder: `npm install`, then `npx expo start`.
3. Phone and computer on the **same Wi-Fi**:
   - iPhone: open the Camera app and scan the QR code shown in the terminal.
   - Android: open Expo Go → *Scan QR code*.
4. If your network blocks local connections, run `npx expo start --tunnel` instead.

> Expo Go must support SDK 58. If it reports an incompatible SDK, update Expo Go; if a later feature needs a native module Expo Go doesn't include, we'll switch to a development build (`npx expo run:android` / `eas build --profile development`).

## Environment variables

Copy `.env.example` to `.env.local` (never committed). Only `EXPO_PUBLIC_*` variables reach the app bundle, so **never put secrets in them**. Secrets (AI keys, RevenueCat secret, etc.) will live in Supabase Edge Function secrets.

| Variable | Used | Phase |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL. Without it the app runs in local mode. | 1 |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Public anon / publishable key (protected by RLS). Never the service-role key. | 1 |

Backend setup and migrations: [`supabase/README.md`](supabase/README.md).

## Project structure

```
src/
  app/            routes (tabs, profile, settings, workout/*)
  components/ui/  design-system primitives
  features/       workouts, exercises, settings (domain / data / state / components)
  db/             SQLite client + migrations
  i18n/           ES/EN strings
  content/        TEMPORARY founder copy (slogans, phrases)
  config/         provisional product config (pricing…)
  theme/          design tokens + theme provider
  lib/            ids, units, time, haptics, dialogs
scripts/serve-web.js  web preview server with isolation headers
```

## What works today

Onboarding with 18+ gate, offline workout logging with automatic saving and crash recovery, exercise search, kg/lb, rest timer, personal-record detection, workout history and basic progress totals, ES/EN, dark/light. With a Supabase project configured: email accounts, cloud backup (push sync) and account deletion. Everything else is visibly marked as planned — see `ROADMAP.md`.
