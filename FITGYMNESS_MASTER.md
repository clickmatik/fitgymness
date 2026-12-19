# FITGYMNESS — Master Product Specification

> **Status:** living document · permanent source of truth for the product vision.
> **Owner:** Founder / Product Owner. **Maintainer:** lead engineering (Claude).
> Planned features stay here even when not implemented yet. Implementation status lives in `ROADMAP.md`; the session log lives in `PROGRESS.md`.

---

## 1. Vision and philosophy

**Temporary name:** Fitgymness · **Core slogan:** *WIN YOURSELF.*

Fitgymness is a complete fitness, nutrition, healthy-lifestyle and personal-improvement ecosystem for iOS and Android. It combines the strengths of best-in-class workout trackers, nutrition trackers and personalized-training products in one coherent, original experience — without copying any competitor's code, branding, assets or content.

Brand pillars:

- Personal improvement and personal victory — you compete with who you were yesterday.
- Discipline and consistency over intensity spikes.
- Healthy living; physical and mental strength; the strength of the human spirit.
- **Progress rather than perfection.**
- Friendly, voluntary competition — never unhealthy pressure.
- Respect for recovery, health and individual circumstances.

Product principles:

1. **Answer "what do I do next?"** on every screen.
2. **Honesty by default.** Estimates are labelled as estimates. Nothing simulated is presented as real. No fabricated data, prices, actions or API results.
3. **No guilt, no shame.** No punitive streaks, no food morality, no punishment for rest.
4. **User in control.** AI and coach changes are proposals the user accepts, edits or rejects.
5. **Privacy first.** Health-adjacent data is sensitive; collect the minimum.
6. **Offline first for training.** A workout must never be lost.

---

## 2. Target users

- Adults (18+) at the initial commercial release.
- Beginners to advanced gym-goers, home trainers, calisthenics practitioners, endurance athletes, and people focused on general health and wellbeing.
- People who want nutrition support on a real-world budget (Spain first, then EU / global).

---

## 3. Information architecture

### 3.1 Main navigation (exactly five tabs)

| Tab | Purpose |
|---|---|
| **Home** | Today: status, next action, progress at a glance. |
| **Gym** | Workout logging, routines, exercise library, adaptive training. |
| **Nutrition** | Diary, AI/photo/text/barcode logging, calculator, Kitchen (recipes), meal plans, shopping list. |
| **Coach** | Contextual personal assistant; weekly reports; proposals. |
| **Progress** | Charts, records, Power Level, Victory (achievements), habits/recovery trends, body data. |

- **Profile and Settings** live in the upper-right header area of every tab (avatar button).
- **Social** is reached contextually (profile, friends, activity screen, Support / Rivalry buttons on events) — never as a permanent sixth tab.

### 3.2 Screen hierarchy (target)

```
Root
├─ (auth) Welcome · Sign in · Sign up · Onboarding (multi-step)
├─ (tabs)
│  ├─ Home ─ dashboard (customizable cards)
│  ├─ Gym
│  │   ├─ Active workout (modal, resumable)
│  │   ├─ Exercise picker / Exercise library ─ Exercise detail (alternatives, history)
│  │   ├─ Routines ─ Routine editor ─ Templates
│  │   ├─ Workout calendar
│  │   └─ Workout history ─ Workout summary
│  ├─ Nutrition
│  │   ├─ Diary (day) ─ Meal ─ Food detail
│  │   ├─ Log food: Search · Barcode · Photo (AI) · Text/Voice (AI) · Label photo · Recent/Favorites/Saved meals
│  │   ├─ Calculator & goals
│  │   ├─ Kitchen: Recipes ─ Recipe detail · Cook with what you have · Custom recipe editor
│  │   ├─ Meal plan (week) ─ Meal slot editor
│  │   ├─ Shopping list (+ budget) · Pantry
│  ├─ Coach ─ Conversation · Proposals inbox · Weekly report
│  └─ Progress
│      ├─ Strength / volume / frequency charts · Muscle heatmap
│      ├─ Personal records
│      ├─ Power Level (ledger, level history)
│      ├─ Victory (achievements, timeline, challenges)
│      ├─ Body (optional weight, measurements, private photos)
│      └─ Habits & recovery (hydration, sleep, mood, journal, breathing)
├─ Profile ─ Edit profile · Friends · Activity · Public profile preview
├─ Settings ─ Preferences · Units · Language · Theme · Notifications · Privacy & consents · Wellbeing mode · Subscription · Data export · Delete account
└─ Social ─ Friends · Requests · Activity feed · Groups · Challenges · Reports/blocks
```

### 3.3 Feature grouping rules

- Calorie tracking + meal photography + AI food logging → Nutrition › Diary / Log food.
- Recipes + meal planning + shopping list → Nutrition › Kitchen / Plan / Shopping.
- Budget-based planning is wired to the shopping list (one budget, one source of truth).
- Workout logging + exercise alternatives + progression → Gym.
- Achievements + Power Level + personal records → Progress.
- Friendly rivalry ↔ friends + comparable records.
- No duplicate screens; at most one extra tap to any primary action from Home.

---

## 4. Design system

### 4.1 Brand tokens (provisional)

Visual direction (redesign 2026-12-18): deep layered blacks, one disciplined green accent reserved for primary actions, progress and live data; white/greys for hierarchy. Support hues (blue, amber) only inside charts and legends (carbs/water, fat/habits).

| Token | Dark | Light |
|---|---|---|
| `background` | `#060706` | `#F2F4F0` |
| `surface` | `#121512` (+ 7 % white hairline) | `#FFFFFF` (+ soft shadow) |
| `surfaceElevated` / `surfaceHighlight` | `#202420` / `#2A2F2A` | `#EAEEE7` / `#DEE3DA` |
| `accent` (fills) | `#A3F05B` | `#A3F05B` |
| `accentText` | `#A3F05B` | `#3B7A12` |
| `progress` (rings, bars) | `#A3F05B` | `#4C9A1C` |
| `textPrimary` / `textSecondary` / `textTertiary` | `#F4F6F2` / `#949C90` / `#6E776A` | `#0C0E0C` / `#566052` / `#7D8679` |

Typography: **Barlow Semi Condensed** (display titles, numbers) + **Inter** (running text), loaded with `expo-font`. Radii: controls 14, cards 20, pills full. Elevation through `boxShadow` tokens (`card`, `raised`, `glow`).

All colors, spacing, radii, typography and motion values live in `src/theme/tokens.ts`. Components never hard-code colors.

### 4.2 Rules

- Premium sports aesthetic: dark-first, strong condensed/heavy display type, tabular numbers for data.
- Clear hierarchy, consistent 4-pt spacing scale, generous whitespace.
- Rounded components used intentionally (cards 20, controls 14, pills full).
- **Avoid:** gradients everywhere, card-in-card, heavy borders, cluttered dashboards, emojis as icons.
- Single icon library: Ionicons via `@expo/vector-icons`.
- Light and dark modes, system default, user override.
- Accessibility: WCAG AA contrast, min touch target 44×44 pt, `accessibilityRole`/`accessibilityLabel` on all interactive elements, dynamic type tolerant, reduced-motion respected, safe areas everywhere.
- Motion: subtle (150–300 ms), disabled or simplified under reduced motion. Haptics optional (user setting).
- **Copy is content, not code:** slogans, motivational phrases, achievement names, rivalry and support phrases live in localization/content files and are marked *TEMPORARY* until the founder approves final text.

---

## 5. Functional requirements by module

### 5.1 Onboarding & profile

Short, visual, editable onboarding. Every answer editable later in Settings.

- Auth: email, Google, Apple (Supabase Auth). No fake auth: until configured, the app runs in an explicit *local guest* mode.
- Name, avatar, language (ES/EN), date of birth for **adult eligibility** (18+ at launch), optional height/weight.
- Goals: fitness, strength, muscle development, endurance, general health/wellbeing.
- Training experience, weekly availability, session duration, location (gym/home/outdoor), gym equipment, home equipment, preferred exercises, exercises to avoid, user-declared physical limitations (free text + tags; never diagnosed).
- Daily activity, dietary preferences, allergies/intolerances, food budget, cooking time, number of people eating, meal schedule, training schedule, sleep preferences.
- Measurement units (kg/lb, cm/in, kcal/kJ), privacy preferences.
- **Wellbeing mode:** optional calorie-free and weight-free mode that hides calories, weight and related numbers app-wide.
- Minimal sensitive data; each optional field explains why it is asked.

**Acceptance:** completes in ≤ 3 minutes; skippable optional steps; resumable; all values persisted and editable; under-18 users blocked from account creation with a respectful message.

### 5.2 Home dashboard

Answers: *How am I doing today? What is my next action? How am I progressing?*

Cards: greeting + motivational message, calories & macros (if enabled), quick actions (photo meal, AI text log, manual log), today's workout + start, next planned meal, hydration, steps, sleep summary, daily habits, weekly consistency, recent achievements, Power Level, coach suggestion, optional friend-activity indicator.

- Cards can be reordered, hidden and personalised. Defaults show at most ~6 cards.
- **Acceptance:** primary action reachable in one tap; no card renders fabricated data — unconfigured sources show a clear "connect/enable" state.

### 5.3 Gym

**Workout logging:** sets, reps, weight (kg/lb), previous values, RIR, RPE, warm-up / working / drop / failure sets, supersets, unilateral, time-based, distance-based and cardio exercises, automatic + manual rest timer, workout duration, volume, exercise & workout notes, PR detection, reordering, adding exercises mid-workout, completion summary, auto-save, offline, recovery after app kill, duplicate-safe sync.

**Exercise library:** search; filters by muscle, equipment, difficulty, movement type; instructions, primary/secondary muscles, technique, common mistakes, safety notes; images/videos only with verified licenses; alternatives; favorites; custom exercises. Start small and verified; grow progressively. Unverified instructions are never presented as professionally validated.

**Routines:** manual creation, templates (PPL, Upper/Lower, Full Body, muscle-specific, home, bodyweight, calisthenics, cardio, mobility, warm-up, cool-down), weekly calendar, duplicate, share, import/export.

**Adaptive training (Pro):** occupied-machine alternatives, equipment-aware substitutions, shorter sessions, home alternatives, rescheduling, fatigue-aware suggestions, progressive overload, volume management, muscle balance, plateau detection, deload suggestions — each with an explanation; important changes require confirmation; rules professionally reviewed; never encourage training through pain or unsafe jumps.

**Acceptance (logging):** a set is persisted locally within one render cycle of input; killing the app mid-workout and reopening offers resume with zero data loss; finishing produces a summary with duration, volume, sets and PRs; no duplicate sessions after sync retries.

### 5.4 Nutrition

**Dashboard:** calories, protein, carbs, fat, fiber, sugar, saturated fat, sodium, micronutrients where reliable; meal categories; daily/weekly summaries; editable goals; wellbeing mode.

**AI food photo (Pro):** capture/gallery → probable ingredients → portion estimates → kcal/macros **estimate** → user reviews, corrects, adds oils/sauces → confirms → saved. Always labelled *estimate*. Structured, schema-validated AI output; nutrition computed deterministically from food-composition data; never silently saved.

**AI text / voice logging (Pro):** natural language → parse ingredients, quantities, units; raw vs cooked; match to reliable data; ask clarifying questions; compute; edit; confirm; save. Voice in a later phase.

**Other logging:** barcode (Open Food Facts), nutrition-label photo, manual search, custom foods, favorites, recents, saved meals, custom recipes, copy meal/day, restaurant data when available; estimated values always marked.

**Calculator:** BMR (Mifflin-St Jeor as default, method shown), TDEE via activity factors, macro targets, editable, transparent. Safety floors: no extreme deficits; no automated plans for users flagged as unsuitable (minors, self-declared eating-disorder history, pregnancy, medical conditions → wellbeing mode suggested + professional referral copy). No food guilt or moralising.

**Acceptance:** calculations unit-tested against reference values; raw/cooked conversions explicit; any AI-derived row carries `source = 'ai_estimate'` until user-confirmed.

### 5.5 Fitgymness Kitchen

Original or licensed recipes and photography; ingredients with quantities; steps; prep/cook time; nutrition per serving; adjustable servings; estimated cost & cost per serving; favorites; custom recipes; categories (breakfast, lunch, dinner, snack, dessert, high-protein, quick, budget, vegetarian, vegan); allergy/diet filters; batch cooking; substitutions; log directly to diary; add to meal plan; add ingredients to shopping list.

**Cook with what you have:** multi-select ingredients → ranked recipes by fewest missing ingredients, respecting diet, allergies, nutrition preferences, time and budget. Pantry inventory with user-entered expiry dates and food-waste suggestions (later phase).

### 5.6 Meal planning & shopping

**Weekly plans** generated from preferences, allergies, available ingredients, budget, people, cooking time, meal frequency, user-selected goals, batch cooking. Replace a single meal, move between days, repeat, change servings, save, reuse, regenerate selected meals only.

**Smart shopping list:** generated from the plan; aggregated quantities; unit normalisation; categories; manual add/remove; purchased checkboxes; pantry subtraction; shared lists; estimated & editable prices; actual spend; remaining budget; affordable substitutions.

**Budget-aware:** weekly budget drives plan + list. If insufficient, explain and propose realistic alternatives. **Never fabricate supermarket prices** — show labelled estimates until licensed data exists. Future integrations (Mercadona, Lidl, Carrefour, Aldi) subject to permission and licensing.

### 5.7 Fitgymness Coach (Pro)

Contextual assistant with permission-scoped access to goals, workouts, preferences, equipment, nutrition, plans, availability, habits, recovery, PRs, trends. Capabilities: conversation (voice later), routine generation, workout adaptation, explanations, substitutions, progress analysis, meal-plan help, habit organisation, recovery suggestions, goal planning, weekly reports, education.

- Important changes are **proposals** (accept / edit / reject).
- No unrestricted DB writes: only validated, permission-controlled tools executed server-side.
- Prompt-injection resistant: user content, food labels and external data never override system rules.
- Never diagnoses or replaces healthcare professionals.

### 5.8 Progress & analytics

Strength progression, PRs, volume, frequency, consistency, muscle distribution and heatmap, estimated 1RM (Epley/Brzycki, only for rep ranges ≤ 12), cardio progression, optional bodyweight & measurements, **private-by-default** progress photos, comparisons, nutrition/hydration/sleep trends, weekly & monthly reports, data export, shareable achievement cards. No attractiveness scores; no photo-only body-fat estimates.

### 5.9 Power Level & Power XP

Central gamification. A cumulative, personal progression score.

**XP sources:** comparable PR improvements (more reps at same weight, more weight at comparable reps), training objectives, consistency milestones, personal goals, following planned recovery.

**PR celebration:** previous record → new record → positive delta (+5 kg / +2 reps) → XP earned → animated level bar → subtle animation → optional haptic → share.

**Algorithm requirements:** deterministic, versioned (`algorithmVersion`), unit-tested. Not based on absolute kilograms. Accounts for individual baseline, comparable variations, rep ranges, equipment, units, bodyweight exercises, meaningful improvement, edited/duplicate records, anti-farming caps (per exercise/day/week). Never rewards unsafe jumps, excessive volume, repeated max attempts, calorie restriction, weight loss or under-eating. Never punishes rest, deloads or missed sessions.

**Ledger:** append-only `power_xp_events` with idempotency key `(user_id, source_type, source_id, algorithm_version)`; corrections and deletions emit compensating events. Thresholds, rewards, ranks, names, animations configurable (`src/config/powerLevel.ts`), provisional until founder approval.

### 5.10 Fitgymness Victory

Personal victories; badges; consistency/strength milestones; first workout / week / month; PRs; returning after a break; recovery achievements; custom goals; weekly/monthly challenges; journey timeline; shareable cards; configurable messages. No shame-based streaks. **Day streak (founder decisions 2026-12-19):** counts days in a row and rest days are part of it: resting as many days in a row as the user's weekly training goal leaves free never breaks it; saved rest days (earned by training) cover longer breaks; today never breaks it; a reset is never shown as a failure. Final names/phrases approved by the founder.

### 5.11 Healthy habits & recovery

Water + reminders, sleep duration and perceived quality, steps, mobility, active recovery, optional mood / energy / stress, private journal, guided breathing, custom habits, reminders, planned rest days, **pause mode**, weekly wellbeing summary. Complements — never complicates — training and nutrition.

### 5.12 Social & friendly rivalry

Public/private profiles, friend requests, friends list, follow where appropriate, activity feed, shared workouts/routines/recipes/achievements, reactions, comments, private groups, group challenges, notifications, reporting, blocking, moderation, privacy controls.

**Support button:** one-tap encouragement on workouts, PRs, achievements, milestones, comebacks, victories. Optional animation, counter, recipient notification, notification preferences, duplicate prevention (one support per user per event), configurable phrases.

**Friendly Rivalry button:** shown when the user surpasses a friend's **comparable** record (same exercise variation, compatible rep range, normalised units/equipment). Voluntary teasing notification with configurable phrases; sender and recipient opt-in; rate limits; mute; block/report; privacy. Never compares incompatible variations; never on bodyweight, appearance, calories or weight loss; never encourages dangerous attempts.

### 5.13 External integrations (planned)

Apple Health, Android Health Connect, Apple Watch, Wear OS, Garmin, Strava, Open Food Facts, USDA FoodData Central, device calendars, Siri/shortcuts, widgets, push notifications. Each requires permissions, privacy controls, compatibility and licensing verification. **No integration is claimed until implemented and tested.**

---

## 6. Monetization

Freemium. Prices configurable (`src/config/pricing.ts`), provisional: **Free €0 · Pro monthly €7.99 · Pro annual €49.99.**

| Free | Pro |
|---|---|
| Unlimited basic workout logging, manual routines, basic library, rest timers, PRs | AI meal photo, AI text & voice logging |
| Manual food logging, calculator, barcode (when built) | Personalised AI coach |
| Basic recipes, basic stats | Adaptive workout planning, advanced progression |
| Hydration, basic habits | Personalised weekly meal plans, budget-aware shopping |
| Achievements, Power Level | Advanced recipes, pantry |
| Essential social | Advanced analytics, personalised reports, extra customisation |

- No intrusive advertising.
- Limited free AI trials subject to cost analysis.
- Server-verified entitlements (RevenueCat webhooks → Supabase), restore purchases, clear subscription management.
- No unlimited expensive AI usage without quotas.
- Future: family plans, trainer accounts, gym licences, professional plans, transparent partnerships/affiliates.

---

## 7. Technical architecture

### 7.1 Stack

React Native + Expo (SDK 58) · TypeScript strict · Expo Router · Supabase (Postgres, Auth, Storage, RLS, Edge Functions) · SQLite (`expo-sqlite`) for local/offline · Zustand (client state) · TanStack Query (server state, Phase 1+) · RevenueCat · Sentry (privacy-scrubbed) · provider-independent AI layer (server-side) · Open Food Facts / FoodData Central · i18next (ES/EN).

### 7.2 Layering

```
src/
  app/            Routes only (Expo Router). Thin: compose feature components.
  components/ui/  Design-system primitives (no business logic).
  features/<x>/
     domain/      Pure types + pure functions (calculations, rules). 100% unit-testable.
     data/        Repositories (SQLite now; Supabase sync later). Only place with SQL.
     state/       Zustand stores / hooks orchestrating domain + data.
     components/  Feature UI.
  db/             SQLite client, migrations runner, migrations.
  i18n/           i18next setup + locales (es, en).
  content/        Configurable, TEMPORARY founder copy (phrases, achievement names).
  config/         Product configuration (pricing, Power Level, feature flags).
  theme/          Tokens + theme provider.
  lib/            Small cross-cutting utilities (ids, dates, units).
supabase/         (Phase 1) migrations, RLS policies, edge functions.
```

Rules: UI → state → domain/data. Domain has no React/Expo imports. Data never imported directly by routes.

### 7.3 Offline & sync

- SQLite is the on-device source of truth for workouts (and later diary).
- Client-generated UUIDs for every record (stable across retries).
- Every mutable row has `created_at`, `updated_at`, `deleted_at` (soft delete), `sync_status`.
- Pending sync queue (outbox) → Supabase upsert by id (idempotent). Conflict policy: last-writer-wins per row with `updated_at`, except append-only ledgers (XP, support events) which are insert-only with unique idempotency keys.
- Clear sync status indicator. AI features show an explicit offline state.

### 7.4 AI service layer (server-side)

`AIProvider` interface (Edge Function) with adapters per vendor; structured output + schema validation (zod); timeouts, bounded retries, per-user rate limits, plan quotas, usage ledger (`ai_usage_records`), cost budgets, privacy-conscious logging (no raw images/text retained by default), image compression on device, private storage with short retention. Deterministic code for all maths. Missing credentials → clearly labelled development mocks, never presented as real.

### 7.5 Data model (planned; implemented progressively via migrations)

Users/profiles, preferences, consents, fitness goals, nutrition goals, equipment profiles, exercises, exercise variations, muscle groups, routines, routine exercises, workout sessions, workout exercises, workout sets, personal records, foods, nutrient values, diary entries, meals, recipes, recipe ingredients, meal plans, meal plan items, shopping lists, shopping list items, pantry items, food price estimates, habits, habit logs, recovery logs, measurements, progress photos (private bucket), achievements, user achievements, power XP events, power level snapshots, friendships, social posts, support events, rivalry events, notifications, reports, blocks, subscription entitlements, AI usage records.

Conventions: UUID PKs, `user_id` ownership column, timestamps, FK constraints, indexes on `(user_id, created_at)`, unique idempotency keys where duplicates corrupt data (XP, support, rivalry, entitlements, sync). RLS: `user_id = auth.uid()` on every user-owned table; social reads through security-definer views honouring privacy + blocks.

---

## 8. Privacy, security & safety

- Treat fitness, nutrition and health-adjacent data as sensitive (GDPR special-category-adjacent). Design for GDPR and App Store / Play requirements. **Compliance is not claimed until verified by qualified review.**
- Supabase Auth, RLS on every table, server-side authorization, private storage buckets, encryption in transit/at rest, secure session storage, consent management, export, account & data deletion, retention controls, backups, rate limiting, input validation, safe error messages, minimal collection.
- No secrets in the client. Only `EXPO_PUBLIC_*` non-secret values ship in the bundle.
- No sensitive data in logs; Sentry with PII scrubbing.
- No user data to AI providers without legal basis, disclosure and consent.
- Safety: nutrition floors, exercise safety copy, pain/injury stop guidance, professional referral messaging. Medical and nutritional personalisation professionally reviewed before commercial release.

---

## 9. Quality

Typecheck, lint, unit, integration, E2E where valuable, DB security (RLS) tests, offline/sync tests, accessibility checks, error states, performance. Critical test targets: workout persistence, nutrition maths, raw/cooked, unit conversion, PR detection, XP maths & dedupe, friend record comparisons, entitlements, data isolation, AI response validation. **Nothing is marked "Tested" without a passing executed test.**

---

## 10. Future expansion

Health platform integrations, smartwatch apps, advanced community, private groups & challenges, supermarket integrations, family plans, trainer accounts, gym licences, professional plans, widgets, shortcuts, voice-first coach.

---

## 11. Acceptance criteria — major features (summary)

| Feature | Accepted when |
|---|---|
| Navigation shell | 5 tabs, profile/settings top-right, ES/EN, light/dark, safe areas, a11y labels. |
| Workout logging | Offline, auto-saved per set, resumable after kill, summary with duration/volume/PRs, kg/lb. |
| PR detection | Weight PR, reps-at-weight PR and e1RM PR detected deterministically; tests cover edge cases (warm-ups excluded, incomplete sets excluded, unit mix). |
| Nutrition calculator | Matches reference BMR/TDEE values; safety floors enforced; method shown. |
| AI food logging | Schema-validated; labelled estimate; requires confirmation; quota enforced server-side. |
| Power XP | Deterministic, versioned, idempotent ledger; no farming; corrections handled. |
| Social rivalry | Only comparable records; opt-in both sides; rate-limited; mutable/blockable. |
| Subscriptions | Server-verified entitlements; restore; Pro gates enforced server-side. |
| Privacy | RLS tests prove isolation; export & deletion work end-to-end. |
