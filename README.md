# Tolofy

**Value in everything.** · *Turning waste into worth.*

Tolofy is neutral software for India's independent scrap trade. Aggregators use it to make more profit on every load. Independent collectors get free tools and stay in control. Tolofy never buys material, holds stock, holds trade money or guarantees prices. A Rooklyn venture.

Bilingual (Hindi + English), offline-first, built for low-end Android.

## Stack

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native 0.88, TypeScript (strict), Expo Router |
| State | TanStack Query (server), Zustand (UI, persisted to AsyncStorage) |
| Backend | Supabase (Postgres, phone OTP, Storage, RLS). FastAPI for transactional APIs arrives in Phase 2 |
| i18n | i18next + react-i18next, `src/i18n/{hi,en}.ts`, typed keys |
| Forms | react-hook-form + zod |
| Tests | Jest + React Native Testing Library; SQL RLS tests on a throwaway Postgres |

## Layout

```
app/                    routes (Expo Router)
  index.tsx             splash + onboarding gate
  onboarding/           language → phone → otp → privacy → roles → profile → intro
  (tabs)/               Home · Hisaab · Stock · Market · Profile (+ Pools · Reconcile · Dues · Reports for Trader)
  settings.tsx, about.tsx
src/
  theme/                colour tokens (colors.ts), light/dark palettes, type scale
  i18n/                 hi + en resources (Hindi marked // i18n-review)
  components/ui/        UI kit (Button, Card, AmountText, WeightText, StatusChip, BilingualLabel,
                        MaterialPicker, NumberPad, EmptyState, OfflineBanner, SyncBadge, …)
  features/             access rules, auth, catalogue, onboarding
  api/                  Supabase client and RPC wrappers
  stores/               Zustand stores
  lib/                  Indian number/date formatting, config
supabase/
  migrations/           schema + RLS + RPCs
  seed.sql              catalogue v1 and plans (prices live here, not in code)
  tests/                cross-tenant RLS tests + local runner
```

## Setup

Needs Node 20+.

```bash
npm install
```

```bash
cp .env.example .env
```

With `EXPO_PUBLIC_DEV_AUTH=true` and no Supabase URL, the app runs fully offline in development and accepts OTP `123456`. That path is disabled once Supabase is configured, and is never available in a release build unless `EXPO_PUBLIC_DEV_AUTH` is set.

## Run

```bash
npx expo start
```

Press `a` for Android or `w` for web. Native modules (e.g. voice entry in Phase 3) will need a development build: `npx expo run:android` or `npx eas-cli@latest build --profile development`.

## Database

With the Supabase CLI and Docker:

```bash
supabase start
```

```bash
supabase db reset
```

`db reset` applies `supabase/migrations/*` and then `supabase/seed.sql`. For a hosted project, link it and run `supabase db push`, then turn on **Phone** auth with an SMS provider in the Supabase dashboard.

## Tests

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:rls
```

`test:rls` starts a throwaway Postgres (needs `initdb`/`pg_ctl`/`psql` 15+, no Docker), applies a small stand-in for Supabase's `auth` schema, then all migrations and the seed, and runs `supabase/tests/rls_cross_tenant.sql`. It checks that user A can never read or change B's organisation, roles, capabilities, consents or entitlements, that workers cannot edit the org, that anon gets nothing, and that every public table has RLS on.

## Brand rules in code

- Colours come only from `src/theme/colors.ts`. Components read semantic roles from `palette.ts`.
- `src/__tests__/contrast.test.ts` fails the build if any text pair drops below WCAG AA. Copper (`taamba`) is only 2.98:1 on `raat`, so in dark mode copper is a non-text accent and figures use `ret`.
- `BilingualLabel` shows Hindi and English together; Hindi is never smaller than the English beside it.
- `StatusChip` always pairs a colour with an icon and a word.
- Body text is at least 16 sp; weight and amount figures use Outfit 700 at 18–40 sp.
- Copy tests block "vendor", "guaranteed best price", "save the planet" and EPR claims.

## Logo

`assets/brand/tolofy-logo.png` and the app icons are **placeholders** drawn to the brief (scale, green arrows, copper pans). Replace `assets/brand/tolofy-logo.png` with the real file and regenerate `assets/icon.png`, `assets/android-icon-*.png`, `assets/splash-icon.png` and `assets/favicon.png` from it on a cream (`#FBF7F0`) background.

## Phases

| Phase | Status |
|---|---|
| 1. Foundation: project, theme, fonts, i18n, UI kit, navigation, migrations + RLS, OTP auth, consents, roles | **Done** |
| 2. Collector core: ledger, stock, dues, receipts, customers, offline sync, FastAPI service | Next |
| 3. Voice entry, QR storefront, export | |
| 4. Market: requirements, offers, matching, pool invitations | |
| 5. Trader: pools, dispatch, reconciliation, profit per load, reports, team, Razorpay | |
| 6. Trust: weighments, confirmations, disputes, settlements, reputation, market rates | |
| 7. Home (households) behind `EXPO_PUBLIC_FEATURE_HOME=false` | |
| 8. Hardening: E2E, low-end device perf, accessibility pass, EAS builds | |

## Product rules (non-negotiable)

- Small collectors and households are never charged and never locked in.
- Tolofy never takes title to material, holds stock, gives credit, holds trade funds or guarantees prices or settlement.
- No public raw transactions or real-time private rates.
- No environmental, recycled-tonnage or EPR claims.
- All demo prices are labelled "(sample)".
