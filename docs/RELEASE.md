# Releasing Tolofy

Android first, then iOS. Tolofy Home stays off (`EXPO_PUBLIC_FEATURE_HOME=false` and `feature_flags.home = false`) until you decide to launch it.

## 1. Supabase (once per environment)

1. Create a project in the **Mumbai (ap-south-1)** region, so data stays in India.
2. Link it and apply the schema:
   ```bash
   supabase link --project-ref <ref>
   ```
   ```bash
   supabase db push
   ```
   ```bash
   psql "$DATABASE_URL" -f supabase/seed.sql
   ```
3. **Auth → Phone:** turn on, connect an SMS provider (e.g. MSG91 or Twilio with an Indian DLT-registered template). Turn email sign-up off.
4. **Vault:** add a secret named `field_encryption_key` (32+ random bytes). Phone numbers and addresses are encrypted with it. Do not lose it.
5. **Storage:** the migrations create private buckets `verification-docs`, `org-media` and `collector-photos`. Leave them private.
6. Set `plans.razorpay_plan_id` for `trader` and `trader_plus` once the plans exist in Razorpay.

## 2. Backend (FastAPI, `backend/`)

Any container host in India (e.g. AWS ap-south-1, Render Singapore + Supabase Mumbai). Environment:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | JWT verification via JWKS |
| `DATABASE_URL` | service-level Postgres connection (billing and notification queue only) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Trader billing (SaaS fees only) |
| `CRON_SECRET` | protects `/v1/notifications/dispatch` |
| `EXPO_ACCESS_TOKEN` | optional, Expo push security |
| `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | optional; WhatsApp is sent only to users who consented |

```bash
cd backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- Razorpay dashboard → Webhooks → `https://<api>/v1/billing/webhook` with events `payment_link.paid`, `subscription.charged`, `subscription.halted`, `subscription.cancelled`.
- A scheduler (cron, Cloud Scheduler, GitHub Actions schedule) calls `POST /v1/notifications/dispatch` with header `X-Cron-Secret` every 5 minutes.
- WhatsApp: create approved templates named `tolofy_<kind>` (`tolofy_pool_invitation`, `tolofy_dispute_raised`, …) in Hindi (`hi`) and English (`en`). The wording and placeholder order are in `backend/app/notify/templates.py` (`TEMPLATES`, `WHATSAPP_PARAMS`). For Tolofy Home, submit these (category *Utility*):

  | Template | {{1}} | {{2}} | {{3}} |
  |---|---|---|---|
  | `tolofy_pickup_assigned` | collector | date | window |
  | `tolofy_pickup_reminder` | collector | window | |
  | `tolofy_pickup_reassigned` | collector | date | window |
  | `tolofy_pickup_no_show` | | | |
  | `tolofy_waitlist_slot_open` | date | window | |
  | `tolofy_pickup_update` | state | | |

  Until a template is approved, that message goes by push and in-app only. The same 5-minute dispatch call also runs the assignment sweep (unconfirmed replacements, automatic no-shows, reminders, waitlist).

### Tolofy staff tools (in the app)

Staff manage everything below from the app: **Settings → Tolofy staff tools** (shown only to staff). It has ID checks (photos, a checklist, approve or reject with a reason), areas and pickup times (create and edit areas, add times on several weekdays at once, switch times or areas off), **Why no pickup times?** (enter a pincode; it lists every missing condition in plain words: no area, no times, no collector serving it, ID not approved, household pickups switched off, all full) and the staff list (add by mobile number, remove).

Add the first staff member once with SQL (the number must have signed in to Tolofy once); after that, add others in the app:

```sql
insert into public.staff_members (user_id, note) select id, 'founder' from public.users where phone = '+91XXXXXXXXXX';
```

Every staff function checks `public.staff_members` on the server, so hiding the button is not the protection. Staff sign in with their own mobile number and OTP like everyone else. A staff member with no business or home account goes straight to the staff tools after signing in (and when reopening the app); the staff menu has *Set up my business or home account* if they want one, and *Settings and sign out*.

### Tolofy Home: zones, slots and collectors (SQL alternative)

```sql
insert into public.service_zones (name, city, pincodes) values ('Shahdara', 'Delhi', array['110032','110092','110093']) returning id;
-- weekday is ISO (1 = Monday … 7 = Sunday); times are IST
insert into public.slots (zone_id, weekday, start_time, end_time, capacity)
select '<zone id>', d, t.s, t.e, 20 from generate_series(1, 7) d, (values ('10:00'::time, '12:00'::time), ('16:00', '18:00')) t(s, e);
-- tune assignment without a deploy
update public.assignment_settings set value = 0.35 where key = 'weight_route';
```

Collectors are assigned only after their ID is approved. They send it from **Trust card → Verify your ID** (masked Aadhaar, PAN, voter ID or driving licence; front photo, optional back). To review:

```sql
select * from private.pending_verifications;                          -- waiting, oldest first
select private.review_verification('<id>', true, null);                -- approve
select private.review_verification('<id>', false, 'Photo is blurred'); -- reject; the reason is shown to them
```

Open the photos in Supabase → Storage → `verification-docs` at the paths the queue lists. Rejecting an approved row later withdraws the approval. Never accept a full (unmasked) Aadhaar photo: reject it and ask for masked Aadhaar. All weights and limits with notes: `select * from public.assignment_settings;`. Every assignment and its scores: `public.assignment_log`.

## 3. App builds (EAS)

```bash
npx eas-cli@latest login
```
```bash
npx eas-cli@latest init
```
`init` writes `extra.eas.projectId` into `app.json`; push notifications need it.

Public build variables (never secrets) per environment:
```bash
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --environment production --visibility plaintext
```
Repeat for `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_BASE_URL` and `EXPO_PUBLIC_WEB_BASE_URL`.

| Profile | Output | Use |
|---|---|---|
| `development` | APK with dev client | daily work: `npx expo start` + this build (voice, camera and push need it) |
| `preview` | APK | install on test phones, run Maestro |
| `production` | AAB, auto-incremented version | Play Store |

```bash
npx eas-cli@latest build --platform android --profile preview
```
```bash
npx eas-cli@latest build --platform android --profile production
```
```bash
npx eas-cli@latest submit --platform android --profile production
```

The production build shrinks code and resources, targets Android 9+ (API 28), and blocks location, contacts, SMS and phone-state permissions; it asks only for camera (evidence photos), microphone (voice entry) and notifications.

## 4. Before each release: low-end device checklist

On a 2–3 GB RAM Android 9–11 phone (e.g. Redmi 9A / Samsung M01 class), `preview` build, Hindi:

- [ ] `maestro test maestro/` passes (onboarding, credit purchase with deduction = ₹424, offline entry, voice confirm).
- [ ] Cold start to Home under 4 s; Hisaab with sample data scrolls without stutter (Settings → Load sample data in a dev build).
- [ ] Airplane mode: add entries, reopen app, entries still there with "Waiting to sync"; reconnect, they turn "Synced".
- [ ] Network throttled to slow 3G (Developer options or a hotspot): Home and Hisaab never wait on the network.
- [ ] TalkBack on: Home, Hisaab, new entry, receipt are readable in Hindi and English; every button says what it does.
- [ ] System font size at largest: no clipped amounts or buttons on Home, entry, receipt.
- [ ] Voice entry with Hindi speech in a noisy shop: the confirmation card catches mistakes; nothing saves without "Yes, save".
- [ ] Receipt share to WhatsApp opens the right chat with the link; the link opens the receipt in a browser.

Automated on every push (`.github/workflows/ci.yml`): typecheck, lint, 125+ unit tests (including a 5,000-entry ledger performance budget), all SQL migrations with RLS and cross-tenant tests, schema hardening checks, backend tests and Postgres integration, and web end-to-end tests with an axe WCAG 2.1 A/AA scan and 44 px touch-target check on key screens.

## 5. Play Console: Data safety (summary)

- **Collected:** phone number (account; in Tolofy Home it is never shown to the other side, only revealed near the pickup window), name and business details, ledger records you enter, approximate area/pincode, photos you attach as evidence, voice is converted to text on the device's recogniser and not stored by Tolofy.
- **Location (precise, optional):** read once, in the foreground, only when the person taps "Use my current location" on an address form. It is turned into an address on the device (Android/iOS geocoder) and only the resulting text fields the person reviews are saved. For business addresses coordinates are not stored. For Tolofy Home household addresses, a pin rounded to 3 decimals (about 100 m) is stored to send a nearby collector; it is used inside the database for route fit, and the assigned collector sees it with the address only after confirming the pickup. Background location is blocked in `app.json`. On the web build the coordinates are sent once to OpenStreetMap Nominatim to look up the address. Declare it as "Location: approximate and precise, app functionality, optional, not shared".
- **Government ID (collectors, optional):** photos of an ID the business chooses to send, stored privately for Tolofy staff to verify them; never shown to households (they see only a "Verified" badge). Aadhaar only in masked form. Declare it under "Personal info: other info" (or "Government ID" if offered), collected, not shared, optional, for fraud prevention and security.
- **Financial info (UPI ID, optional, Tolofy Home):** a household may save their UPI ID so the collector can pay them. Encrypted at rest; shown only to the collector assigned to that pickup, only once they are on the way. Declare it as "Financial info: other financial info, optional, app functionality, shared only with the collector for that pickup".
- **Shared:** only what you choose to share: receipts and weights by link, published storefront fields, market offers/listings, trust card by consent. No advertising, no sale of data.
- **Security:** encrypted in transit; phone numbers and addresses encrypted at rest; row-level security per business.
- **Deletion:** Settings → Delete my account (confirmed by SMS); data export in Settings → Download my data.
- **Not a financial service:** Tolofy records trades; it does not hold, move or guarantee trade money. Only Trader subscription fees are paid to Tolofy, via Razorpay.

## 6. iOS (after Android is stable)

```bash
npx eas-cli@latest build --platform ios --profile production
```
Needs an Apple Developer account. Camera, photo and microphone usage strings are in `app.json` (Hindi + English). Speech recognition uses the on-device recogniser where available.
