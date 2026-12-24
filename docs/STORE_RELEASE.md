# Store release preparation (iOS first)

Prepared 2026-12-24 (session 73). What is ready in the repo, what the founder must do, and the
answers for App Store Connect. Re-check every answer against the code right before submitting.

## Ready in the repo
- `app.json`: bundle id `com.fitgymness.app`; iPhone only (`supportsTablet: false`, so no iPad
  screenshots are required); `ITSAppUsesNonExemptEncryption = false` (only standard HTTPS, so no
  export-compliance question per build); push entitlement on (`enableRemoteNotifications: true`);
  permission texts in English with Spanish translations in `locales/es.json` (`locales/en.json`).
- `eas.json`: `development` (dev client, internal), `preview` (internal) and `production`
  (build number auto-incremented by EAS, `appVersionSource: remote`) profiles. `expo-dev-client` installed.
- Privacy manifests: the Expo modules in use ship their own `PrivacyInfo.xcprivacy`; the app adds
  no tracking and no required-reason API of its own. Re-check the build's generated manifest.
- Account deletion inside the app (Ajustes › Cuenta › Eliminar cuenta): required by Apple 5.1.1(v).
- Report + block + moderation for user content (Friends): required by Apple 1.2.
- Data export (JSON) and draft privacy policy / terms inside the app.

## Founder steps (paid / identity, in order)
1. Apple Developer Program (99 €/year) — as a person or, after registering as autónomo, still as
   a person (an organisation needs a D-U-N-S number).
2. `npx eas-cli@latest build --profile development --platform ios` → install on the iPhone (first
   real test of notifications, camera barcode, Keychain session, push).
3. App Store Connect: create the app (name, primary language Spanish, bundle id above, SKU).
4. Privacy policy URL (public web page with the text of `src/content/legal.ts`, final version with
   NIF/legal review) and support URL/e-mail.
5. `npx eas-cli@latest build --profile production --platform ios` then
   `npx eas-cli@latest submit --platform ios` → TestFlight (internal testers need no review;
   external testers need a short beta review).
6. Before public release: RevenueCat + in-app purchases (if Pro is sold), custom SMTP, Claude key
   (or keep the coach clearly labelled as test mode / hidden), professional nutrition review,
   leaked-password protection (paid Supabase plan), final legal texts.

## App Privacy answers (App Store Connect › App Privacy)
Tracking: **No** (no ads, no analytics SDKs, no data shared with data brokers, no IDFA).

Data collected (all "linked to the user", none "used for tracking"; purpose "App Functionality"):
| Apple category | What | When |
|---|---|---|
| Contact Info › Email Address | account e-mail | when creating an account |
| Health & Fitness › Health | body weight, sleep, water, limitations/allergies, wellbeing settings | synced when signed in |
| Health & Fitness › Fitness | workouts, sets, routines, preferences | synced when signed in |
| Other Data › Other (nutrition) | food diary, nutrition goals, recipes, pantry, shopping list | synced when signed in |
| User Content › Other User Content | Friends posts, reports (with optional note), coach messages sent for a reply (not stored on our servers) | when using Friends / Coach |
| Identifiers › User ID | account id; push token (device) | account; Friends notifications |
| Purchases › Purchase History | subscription status (RevenueCat) | only once purchases are enabled |
| Other Data › Other | date of birth (adult check), consents with dates | onboarding / settings |

Not collected by us: progress photos and journal (stay on the device), location, contacts,
browsing history, diagnostics (no crash reporting yet — if Sentry is added, declare "Crash Data").
Third parties that process data for us: Supabase (database, EU region), Anthropic (coach replies,
only when the user consents and sends a message), Expo / Apple push services (notification text),
Open Food Facts (barcode lookups send the barcode only), RevenueCat (later).

## Review notes to give Apple
- Demo account (e-mail + password) with sample data, because most features need sign-in for sync
  and Friends. Create it on the hosted project right before submitting.
- Explain that the coach replies are labelled as test replies until the AI key is configured (or
  hide the Coach tab in that build).
- Health disclaimer: the app gives general fitness and nutrition information, not medical advice
  (already in the terms draft).

## Screenshots (6.9" iPhone, required)
Suggested set: Hoy (rings), workout in progress, routine list, nutrition diary, progress/victory,
Friends feed. Use the TestFlight build on the iPhone (Pro Max size required: 1320 × 2868).

## App icon (TEMPORARY)
- Session 85 replaced the Expo default icon with a **provisional** one in the app's identity (black `#060706`, green `#A3F05B`, italic "F" from Barlow Semi Condensed inside a progress ring): `assets/icon.png` (1024, opaque), Android adaptive foreground/background/monochrome, favicon, `splash-icon.png`.
- The founder may replace it with a designed logo before the store listing. Keep the same file names and sizes (iOS icon 1024 × 1024 without transparency; Android foreground inside the central 66 %).
- Splash screen: not configured yet (needs the `expo-splash-screen` config plugin; to set up with the first EAS build).
