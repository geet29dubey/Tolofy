# Tolofy

**Value in everything.** · *Turning waste into worth.*

Tolofy is neutral software for India's independent scrap trade. Aggregators use it to make more profit on every load. Independent collectors get free tools and stay in control. Tolofy never buys material, holds stock, holds trade money or guarantees prices. A Rooklyn venture.

Bilingual (Hindi + English), offline-first, built for low-end Android.

## Stack

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native 0.88, TypeScript (strict), Expo Router |
| State | TanStack Query (server), Zustand (UI, persisted to AsyncStorage) |
| Offline | expo-sqlite on the phone + an outbox queue with idempotency keys; syncs on reconnect and app focus |
| Backend | Supabase (Postgres, phone OTP, Storage, RLS, atomic RPCs) + FastAPI (`backend/`) for transactional APIs |
| i18n | i18next + react-i18next, `src/i18n/{hi,en}.ts`, typed keys |
| Forms | react-hook-form + zod |
| Tests | Jest + React Native Testing Library; SQL RLS tests on a throwaway Postgres |

## Layout

```
app/                    routes (Expo Router)
  index.tsx             splash + onboarding gate
  onboarding/           language → phone → otp → privacy → roles → profile → intro
  (tabs)/               Home · Hisaab · Stock · Market · Profile (+ Pools · Reconcile · Dues · Reports for Trader)
  ledger/               new entry (buy/sell/correct), voice entry, entry detail + receipt + payments
  storefront.tsx        QR storefront editor; s/[slug].tsx is the public page
  export.tsx            ledger CSV / PDF and full JSON data download
  market/               make offer / share stock, post requirement, ranked offers for a requirement
  trader/               new pool, pool builder, dispatch manifest, load (reconciliation + profit)
  subscription.tsx      plans, Razorpay checkout, payments; team.tsx and join/[token].tsx for Trader Plus
  disputes.tsx          owner side of disputes; trust-card.tsx (consented reputation card)
  w/[token].tsx         public weight confirmation; rep/[token].tsx shared trust card
  household/            Tolofy Home for households (behind EXPO_PUBLIC_FEATURE_HOME)
  home-pickups/         collector side of household pickups
  dues.tsx, customers/  dues ageing, private customer list
  r/[token].tsx         public receipt page for the counterparty (confirm / raise an issue)
  settings.tsx, about.tsx
src/
  theme/                colour tokens (colors.ts), light/dark palettes, type scale
  i18n/                 hi + en resources (Hindi marked // i18n-review)
  components/ui/        UI kit (Button, Card, AmountText, WeightText, StatusChip, BilingualLabel,
                        MaterialPicker, NumberPad, EmptyState, OfflineBanner, SyncBadge, …)
  features/             access, auth, catalogue, onboarding, ledger, stock, dues, receipts, voice, storefront, export, market, trader, billing, trust, home
  db/                   on-device SQLite schema, repository, outbox sync engine, sample data
  api/                  Supabase client and RPC wrappers
  stores/               Zustand stores
  lib/                  Indian number/date formatting, config
backend/                FastAPI service: JWT auth, idempotency, state machines, Razorpay billing (pytest)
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

Press `a` for Android or `w` for web. On web, the on-device database (expo-sqlite) needs cross-origin isolation; `metro.config.js` sets the headers for the dev server, and `npm run serve:web` serves an exported build (`npm run export:web`) with them. Native modules (e.g. voice entry in Phase 3) will need a development build: `npx expo run:android` or `npx eas-cli@latest build --profile development`.

## Database

With the Supabase CLI and Docker:

```bash
supabase start
```

```bash
supabase db reset
```

`db reset` applies `supabase/migrations/*` and then `supabase/seed.sql`. For a hosted project, link it and run `supabase db push`, then turn on **Phone** auth with an SMS provider in the Supabase dashboard.

Customer and counterparty phone numbers are encrypted in the database. Create a Vault secret named `field_encryption_key` (Supabase dashboard → Vault) before the first entry syncs.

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

```bash
cd backend && .venv/bin/pytest
```

```bash
npm run test:pg
```

```bash
npm run export:web:e2e && npm run e2e
```

```bash
npm run e2e:home
```

`e2e` runs Playwright against the web build: the collector loop (₹424 receipt, correction, stock, dues), voice confirmation, a receipt dispute, the trader flow (plan → pool → dispatch → two-sided weight → settlement), and an **accessibility pass**: axe WCAG 2.1 A/AA and a 44 px touch-target check on Home, Hisaab, Stock, Market, Profile, Dues and Settings. `e2e:home` builds with Tolofy Home on and checks the household booking. Native Android flows for a real phone are in `maestro/`.

CI (`.github/workflows/ci.yml`) runs all of the above on every push and pull request. Releases: see **docs/RELEASE.md**.

`test:pg` runs the billing and notification repositories against a throwaway database with every migration applied.

`test:rls` starts a throwaway Postgres (needs `initdb`/`pg_ctl`/`psql` 15+, no Docker), applies a small stand-in for Supabase's `auth` schema, then all migrations and the seed, and runs `supabase/tests/rls_*.sql`. They check that one business can never read or change another's organisation, customers, ledger, rates, stock, dues, payments or receipts; that the ledger is written only through the RPCs; that replays and corrections behave; that phone numbers are encrypted; and that the public receipt link exposes only what is printed on the receipt.

The Jest suite runs the on-device repository and sync engine against real SQLite (`node:sqlite`), including offline backoff, permanent failures and replay with the same idempotency key.

## Brand rules in code

- Colours come only from `src/theme/colors.ts`. Components read semantic roles from `palette.ts`.
- `src/__tests__/contrast.test.ts` fails the build if any text pair drops below WCAG AA. Copper (`taamba`) is only 2.98:1 on `raat`, so in dark mode copper is a non-text accent and figures use `ret`.
- Every screen follows the language the person chose (the हिं / EN toggle in the header switches it). Only the first language-choice screen shows both. `BilingualLabel` now renders the selected language only.
- `StatusChip` always pairs a colour with an icon and a word.
- Body text is at least 16 sp; weight and amount figures use Outfit 700 at 18–40 sp.
- Copy tests block "vendor", "guaranteed best price", "save the planet" and EPR claims.

## Voice entry

Hold the mic and say the entry the way you would to a helper: *"Ramesh se 38 kilo gatta 9 rupaye"*, *"रमेश से साढ़े अड़तीस किलो गत्ता नौ रुपये"*, *"Verma ko do quintal akhbaar 16 rupaye kilo udhaar"*.

- Speech-to-text sits behind `SpeechProvider` (`src/features/voice/speech.ts`). Today it uses `expo-speech-recognition` with `hi-IN` (the Android/iOS recogniser, or the Web Speech API on web); a server STT endpoint can replace it without touching screens.
- `parseVoiceEntry` (`src/features/voice/parse.ts`) turns the sentence into a draft: *se* = bought from, *ko* = sold to; kilo/quintal/ton; Hindi number words including *saadhe*, *sava*, *paune*, *dedh*, *dhai*, *sau*; Devanagari digits; material and payment words. It never guesses: anything it did not hear is listed as missing.
- The draft is shown on an editable confirmation card. Nothing is saved until the user taps **Yes, save**, and Save stays disabled while a field is missing. "Type instead" works when there is no mic or permission.
- Voice needs a development build (`npx expo run:android`); it is not in Expo Go.

## Signing in again

After the OTP, `restoreAccount()` (`src/api/onboarding.ts`) calls `public.my_account()` and brings back what that number already set up: business name, pincode, area, roles, materials, plan modules, consents, and whether it has a household account. A returning person goes straight to their home screen; someone with both a business and a household account still picks one. Anything already filled in on the device is kept. Then, once per sign-in, the sync step calls `public.my_ledger_download()` and adds the business's customers, hisaab entries (every corrected version), payments and storefront that the device does not have (`LedgerRepo.importDownload`); local rows and unsent changes always win. Settings has *Download my records from Tolofy* to run it again. Customers are removed in the app (*Remove customer* on the customer screen; `public.remove_customer`, a soft delete); the download also hides customers removed on another phone or deleted on the server. Don't delete rows in the Supabase table editor: the phone keeps its own copy until the next download. Only records that reached the server come back: anything still *Queued* when signing out is lost, which is why sign-out warns first.

## Web: one tab at a time

On the web the hisaab lives in SQLite inside the browser's private file storage, which only one tab can hold. `src/db/tabLock.ts` uses a Web Lock: the first tab owns the records; any other tab shows *Tolofy is open in another tab* with *Use Tolofy here*, which takes over (the old tab reloads and shows the notice). Public pages such as receipt links never open the database, so they work in any tab.

## How offline sync works

1. Every write (customer, ledger entry, payment) goes into on-device SQLite **and** an `outbox` row in the same transaction. The entry's own UUID is its idempotency key.
2. The sync engine drains the outbox in order when the app opens, comes to the foreground, saves something, or the network returns. Network errors back off (5 s doubling to 30 min); data errors mark the record **Sync failed** with a retry button.
3. On the server each RPC (`sync_ledger_entry`, `record_payment`, `upsert_customer`) is idempotent and atomic: entry, deductions, stock movement, dues obligation and receipt are written together or not at all.
4. Corrections never overwrite. A correction is a new version that supersedes the old one; stock reverses the old movement; payments stay attached; the receipt goes back to *Private record* until the other side confirms again.

## QR storefront

A public page at `/s/<slug>` with the business name and, only if the owner switches them on, materials, service areas, pickup days, rates and phone number. Rates are off by default and turning them off deletes them from the server. Unpublishing hides the page. Visitors can save the collector as "My Kabadiwala" on their phone; no account or fee.

## Market

Market data belongs to several businesses, so it is online-only and never stored in the offline ledger. Every cross-business read is a Postgres function that returns market fields only.

- **Buyer requirements** (buyers, recyclers, traders, aggregators): material, lot range, target, optional *indicative* rate, acceptance terms, moisture, freight terms, payment days. They close on their own 7 days after posting or the last reconfirmation; the card shows a countdown that turns amber under a day.
- **Who sees a requirement:** businesses that handle a compatible material (same grade or pooling group), within the same postal region (first two pincode digits), while it is open and unexpired.
- **Offers and listings:** an offer answers a requirement; a listing shares stock as available to nearby buyers. Neither is a sale and both can be withdrawn. Restricted materials are rejected.
- **Matching** (`match_offers`): filter by material → eligibility (the seller's capability) → location → capacity (≤ max lot) → minimum lot (optionally include smaller lots for pooling) → availability (open, unexpired, collectable before the requirement closes). Rank by net rate, then distance, then receipts confirmed by both sides in the last 180 days (self-reported entries never count).
- **Current location for addresses:** household setup, business profile and posting a requirement have "Use my current location" (`src/features/location`). It fills the address, pincode and area once, on tap; the person can edit everything, and typing by hand always works. Foreground permission only; coordinates are not stored. Phones use the device geocoder; the web build uses OpenStreetMap.
- **Material pictures:** every material and grade has an original illustration (`assets/materials/`, drawn by `scripts/illustrations/materials.py` and rendered with `node scripts/illustrations/render.js`). The material picker shows picture tiles everywhere it is used; requirement cards and storefronts show thumbnails. The text name is always shown too.
- **Household rate list** (`household_rate_list`, Tolofy Home): the household's Kabadiwala's published storefront rates, plus what collectors in the same region (first two pincode digits) actually paid over the last three completed months, shown only with at least 10 entries from 5 businesses. Always labelled indicative; the rate is agreed at the door. Tests: `supabase/tests/rls_11_household_rates.sql`.
- **Accepting an offer** (`accept_offer`, `decline_offer`): only the requirement's buyer (owner or manager) can accept or decline. Accepting shares each side's phone number with the other, and only then, so they can fix collection; the seller is notified. It is still not a sale: they weigh together, agree the final rate and pay each other directly. Traders and aggregators can also invite an accepted seller into a load. Tests: `supabase/tests/rls_10_offer_accept.sql`.
- **Pool invitations:** an organiser can invite only a business that listed or offered that material to them. The invitation shows offered rate, freight share, expected deduction, net to you, and how that compares with your own last sale (computed on the phone from your private ledger). Accepting shares exactly the committed kg with the organiser; leaving revokes it. No exclusivity, fee or penalty, until the organiser locks the load.
- Without a backend, the app uses a development stand-in with the same rules and clearly labelled sample data.

## Tolofy Trader (paid)

Plans live in the `plans` table: ₹299 one-time 30-day pilot (once per business), Trader ₹1,499/month, Plus ₹2,999/month (10 users, 5 warehouses). Every Trader function checks the paid module **on the server**; hiding tabs is never the control. When a plan lapses, Trader stops; the free collector tools never do.

- **Pool builder:** start from a buyer requirement (or set buyer, rate and load size yourself) → reserve compatible lots from your own stock (average cost from your last 90 days of purchases) or from suppliers' accepted commitments → live progress ("6.8 t of 10.0 t", amber while filling) with projected margin and break-even → lock for the consolidation day. Reservations can't exceed stock, the commitment, or the load target; they freeze at lock.
- **Dispatch:** a manifest (vehicle, driver, lots) only after you confirm you reconfirmed the buyer's demand today; a linked market requirement must still be open.
- **Reconciliation stepper:** Supplier receipt → Warehouse intake → Dispatch → Buyer received → Accepted, kg at each step and the difference from the previous one. Each difference is classified (warehouse / transit / quality deduction / other) with evidence and any amount recovered. A second reading is always a correction that creates a new version; nothing is overwritten. Workers can record weights; only owners/managers change costs.
- **Profit per load:** buyer proceeds − supplier payments − pickup − freight − sorting − weighment (− other) = contribution, plus ₹/kg and break-even sale rate, projected vs actual.
- **Dues ageing:** buckets as for collectors, with disputed amounts kept out of the buckets and shown separately.
- **Monthly value report:** baseline (previous 3 months) vs current net margin per kg; deductions recovered **with evidence**; overdue dues collected, labelled cash-flow, not profit. Each rupee counts in one line only.
- **Team (Plus):** the owner invites by phone and role; the invite works only for that phone number; seats follow the plan.
- **Billing:** the app asks the billing service for a checkout link (Razorpay payment link for the pilot, Razorpay subscription for monthly plans with `plans.razorpay_plan_id` set). Only Razorpay's signed webhook activates a plan, de-duplicated by event id and payment id, and only when the paid amount equals the plan price. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and `DATABASE_URL` (service-level connection) on the billing service, and point the Razorpay webhook to `POST /v1/billing/webhook`.

## Trust layer

- **Two-sided weights:** every weight is an observation tied to the load, party, source (weighbridge/scale/manual), ticket and time. Share a reading by WhatsApp; the other side opens `/w/<token>` and confirms it, or disputes it with their own reading. The stepper shows *Confirmed by the other side*, *Other side says 990.0 kg*, *Waiting for the other side*, or *Recorded by one side only*. A corrected reading needs a new confirmation.
- **Disputes:** raise → evidence → answer → resolve (or withdraw), enforced in the database (`private.dispute_can`, mirrored in `backend/app/state_machines.py`). Every step is an append-only event. Counterparties act from the receipt or weight link without logging in; the owner answers and resolves (accepted / rejected / corrected) in **Disputes**. Evidence photos are shrunk to ~200 KB and stored in a private bucket, read only through 5-minute signed URLs.
- **Settlements (record only):** closing a load creates the buyer's receivable (accepted kg × buyer rate − buyer deduction, due after the buyer's payment days) and each supplier's payable. Partial payments with references; states paid / part paid / pending / overdue / disputed; disputed amounts kept separate. Tolofy never holds or moves this money and gives no payment guarantee.
- **Trust card:** confirmed receipts and weights (counterparty-confirmed only), on-time supplier payments, disputes resolved, loads, average weight difference, and self-reported entries shown separately. Nothing is shared unless an owner/manager ticks consent; the shared card is frozen at that moment, expires (7/30/90 days) and can be revoked.
- **Market rates:** read-only history by grade, postal region (first two pincode digits) and completed month: median and the 10th–90th percentile range with sample size. A cell needs at least 10 observations from at least 5 businesses; otherwise even its counts are hidden. No current-month data, no sample data, no individual business.

## Tolofy Home (Chapter II, switched off)

Off by default in two places: the app (`EXPO_PUBLIC_FEATURE_HOME=false`) and the server (`feature_flags.home = false`; every household and pickup function refuses while it is off). To try it, set both: `EXPO_PUBLIC_FEATURE_HOME=true` and `update public.feature_flags set enabled = true where key = 'home';`.

- **Household:** after the privacy notice, choose *For my home* → name and address (encrypted; an optional location pin rounded to about 100 m) and the materials they usually have → book: allowed dry recyclables with estimated kg (batteries, e-waste, hazardous and medical waste are refused) → pick a **slot** (Tolofy staff set up zones and slots, see `docs/RELEASE.md`) or a society drive. Households never browse or choose collectors.
- **Assignment (all in SQL, `supabase/migrations/20261211000200_assignment_rpcs.sql`):** eligible collectors take household pickups, have an approved verification, serve the pincode or its zone, can handle every item, are not avoided by the household, and have fewer than `max_stops_per_slot` stops in that window. They are ranked by a weighted score: **route fit** (distance to their nearest stop in the window, or same locality/pincode), **reliability** (1 − no-shows and disputes over recent jobs), **fairness** (newer collectors get more), **preference** (the household's kept or invited collector, only if route fit is good enough). Ties: fewer stops, then least recently assigned, then org id. Every assignment writes all candidates and scores to `assignment_log`. Nobody eligible → **waitlist**; a sweep every 5 minutes places waitlisted requests or tells the household a slot opened.
- **Configuration:** every weight and limit is a row in `public.assignment_settings` (change with SQL, no deploy). Status transitions are rows in `public.pickup_transitions`; `src/features/home/pickupTransitions.json` and `backend/app/state_machines.py` are copies, kept equal by `backend/tests/test_pickup_pg.py`.
- **States:** `requested → assigned → confirmed → en_route → weighed → completed`, plus `no_show`, `cancelled`, `disputed`. The collector accepts (confirmed) or declines (reassigned and flagged); unconfirmed assignments are replaced before the window; a collector no-show (household report after the window starts, or automatic after the grace period) flags them and reassigns. "Household not home" is a cancellation that does not count against the collector.
- **Phone numbers** are masked (`+91 ••••• •••42`) and are revealed only by a separate call while the pickup is confirmed or en route and within 30 minutes before to 60 minutes after the window. The collector sees the exact address only after confirming.
- **Household controls:** *Keep this collector* after 2 completed pickups together; *Request a different collector* with a reason (that collector is avoided for 30 days); *Collector did not come*.
- **Household profile** (`/household/profile`, header icon): name, mobile number (read-only), up to 5 addresses (add, edit, remove; an address with a pickup in progress is locked), materials, how they like to be paid (cash, UPI or either) with an optional UPI ID, money received from completed pickups, language, and a link to Settings (messages, data export, delete, sign out). Bookings let a household with several addresses pick one.
- **Invites:** a collector shares a one-time link (`/join/c/<token>`, 30 days) on WhatsApp; the household who opens it gets them as preferred collector (a bonus, never a guarantee).
- **Visit:** 4-digit code (5 tries) once on the way → weigh each item → collector records cash/UPI payment → the household confirms, which completes the pickup and issues a receipt. Then rating, repeat reminder, incident reporting.
- The collector adds a completed pickup to their offline hisaab with one tap.
- **Staff tools** (`/admin`, Settings → *Tolofy staff tools*, staff only, needs the server): ID review, areas and pickup times, a per-pincode *Why no pickup times?* check, and the staff list. First staff member: see `docs/RELEASE.md`.

## Notifications

Events enqueue rows in `notifications` (pool invitation, buyer requirement closing within a day, dispute raised, weekly overdue-dues summary, home pickup updates, plan ending soon); dedupe keys stop repeats. The backend dispatcher (`POST /v1/notifications/dispatch`, run every 5 minutes with `X-Cron-Secret`) delivers:

- **Push** (Expo) if the user allows it and the phone registered a token.
- **WhatsApp** only if the user consented to WhatsApp updates.
- **Quiet hours** (default 9 pm – 8 am IST, set in Settings) hold everything until morning except live pickup updates.
- Everything also appears in the in-app **Notifications** inbox. Household repeat reminders are local notifications on the phone.

## Logo

`assets/brand/tolofy-logo.png` and the app icons are **placeholders** drawn to the brief (scale, green arrows, copper pans). Replace `assets/brand/tolofy-logo.png` with the real file and regenerate `assets/icon.png`, `assets/android-icon-*.png`, `assets/splash-icon.png` and `assets/favicon.png` from it on a cream (`#FBF7F0`) background.

## Phases

| Phase | Status |
|---|---|
| 1. Foundation: project, theme, fonts, i18n, UI kit, navigation, migrations + RLS, OTP auth, consents, roles | **Done** |
| 2. Collector core: ledger, stock, dues, receipts, customers, offline sync, FastAPI service | **Done** |
| 3. Voice entry, QR storefront, export | **Done** |
| 4. Market: requirements, offers, matching, pool invitations | **Done** |
| 5. Trader: pools, dispatch, reconciliation, profit per load, reports, team, Razorpay | **Done** |
| 6. Trust: weighments, confirmations, disputes, settlements, reputation, market rates | **Done** |
| 7. Home (households) behind `EXPO_PUBLIC_FEATURE_HOME=false` | **Done** (off by default) |
| 8. Hardening: E2E, low-end device perf, accessibility pass, notifications, EAS builds | **Done** (device testing: see docs/RELEASE.md) |

## Product rules (non-negotiable)

- Small collectors and households are never charged and never locked in.
- Tolofy never takes title to material, holds stock, gives credit, holds trade funds or guarantees prices or settlement.
- No public raw transactions or real-time private rates.
- No environmental, recycled-tonnage or EPR claims.
- All demo prices are labelled "(sample)".
