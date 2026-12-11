# ArogyaMitra AI — "Smarter Healthcare, Accessible to Everyone"

A working local pilot of the ArogyaMitra pitch deck:

| Part | Folder | Tech | Who uses it |
|---|---|---|---|
| **Local API server** | `server/` | Node 24 · Express 5 · built-in SQLite (`node:sqlite`) | Everything talks to this |
| **Website** (full feature) | `web/` | React 19 · Vite · Leaflet | Patients, clinics (portal), ops team (admin) |
| **Android app (Flutter, as in the deck)** | `flutter_app/` | Flutter · Dart · http · shared_preferences | Patients and families |
| Android app (Expo, earlier pilot) | `mobile/` | Expo SDK 58 · React Native · Expo Router | Patients and families |

Everything runs on your laptop. No cloud account is needed: every external service is optional and has a local fallback.

---

## 1. Run it

Requirements: **Node.js 22.13+** and, for the app, the **Expo Go** app on an Android phone.

**Quickest way (Windows):** double-click `start.bat`. It installs packages and builds the website if needed, starts the server, opens http://localhost:4000 and starts Expo for the phone. Use `start.bat nomobile` to skip the phone part.

```bash
npm run setup        # copies shared strings + installs server, web and mobile packages
npm run build:web    # builds the website into web/dist
npm run server       # API + website on http://localhost:4000  (prints your Wi-Fi IP)
```

Open **http://localhost:4000** for the website.

**Website in dev mode (hot reload):** keep `npm run server` running, then run `npm run web` and open http://localhost:5173. It proxies `/api` to port 4000.

### Android app — Flutter (`flutter_app/`)

Install Flutter + Android Studio once, then double-click `flutter_app\setup.bat`. Start the server, connect the phone by USB and run `flutter run` in `flutter_app`. In the app, set **Profile → Server address**. Full steps: [flutter_app/README.md](flutter_app/README.md).

### Android app — Expo (`mobile/`)

1. Connect the phone and laptop to the **same Wi-Fi**.
2. On Windows, allow port 4000 through the firewall once (PowerShell as admin):
   `New-NetFirewallRule -DisplayName "ArogyaMitra 4000" -Direction Inbound -LocalPort 4000 -Protocol TCP -Action Allow`
3. `npm run mobile`, then scan the QR code with **Expo Go**.
4. The app finds the laptop automatically from the Expo connection. If it can't, go to **Profile → Server address**, type the address `npm run server` printed (e.g. `http://192.168.1.5:4000`) and tap **Save & test**.

**Installable APK** (cloud build, free Expo account): `cd mobile && npm run build:apk` (uses the `preview` profile in `eas.json`). To keep reaching your local server, the APK allows plain-HTTP traffic (`usesCleartextTraffic`).

### Other commands

```bash
npm test                          # 38 API smoke tests on a throw-away database
npm --prefix server run reset     # wipe the database (re-seeded on next start)
cd mobile && npx expo-doctor      # Expo project health check (20/20 pass)
```

### Demo accounts (seeded)

| Role | Mobile | Password | Where |
|---|---|---|---|
| Patient (Riya, Premium, has family + reminders) | 9000000002 | patient123 | app + website |
| Caregiver (Aman, sees Riya's doses) | 9000000004 | care123 | app + website |
| Clinic owner (Sushrut Clinic, Basic plan) | 9000000003 | clinic123 | website → Clinic portal |
| Clinic owner, awaiting verification | 9000000005 | clinic123 | website → Clinic portal |
| Ops team / admin | 9000000001 | admin123 | website → Admin |

All clinics, doctors, people and articles in the seed data are **fictional demo content**. Articles are marked "pending clinical sign-off".

---

## 2. APIs used — and which kind each one is

| # | API / service | Type | Used for | Needed? | Without it |
|---|---|---|---|---|---|
| 1 | **ArogyaMitra REST API** (`server/`, `/api/*`) | **LOCAL — our own** | Clinics, slots, bookings, reminders, family, articles, premium, admin, AI routing | **Yes (core)** | — |
| 2 | **Anthropic Claude API** (`claude-opus-5-5`, via `@anthropic-ai/sdk`) | **OPTIONAL EXTERNAL** (paid, needs credentials) | AI helper: symptom → *specialty* (never a diagnosis), grounded on our reviewed articles | No | Built-in offline rule engine (Hindi + English + regional keywords) answers instead. The same engine also handles Claude errors and refusals. |
| 3 | **Twilio SMS + WhatsApp** (REST) | **OPTIONAL EXTERNAL** (paid, needs keys) | Booking confirmations, visit reminders, SMS medicine reminders for basic phones | No | Messages are stored in a local **outbox** (shown on the Messages screen and the Admin → Outbox page) |
| 4 | **OpenStreetMap tiles** | **EXTERNAL — free, no key** | Map on the website (find clinics, pick clinic location) | No | The list still works; only the map tiles are blank offline |
| 5 | **Jitsi Meet** public rooms (`meet.jit.si`) | **EXTERNAL — free, no key** | Video-consult link created for video bookings | Only for video calls | In-person bookings are unaffected |
| 6 | Google Maps directions URL (web), Android `geo:` intent (app), `tel:` links | **LINK-OUT only** | "Directions", "Call clinic", "Call 112" | No | — (they just open another app) |
| 7 | Browser Geolocation / `expo-location` | **ON-DEVICE** | "Use my location" for distance sorting | No | Pick a city instead |
| 8 | Web Speech API / `expo-speech` | **ON-DEVICE** (phone/browser TTS) | Audio "Listen" mode for articles | No | — |
| 9 | Web Notifications / `expo-notifications` (local) | **ON-DEVICE** | Medicine alarms with Taken / Snooze actions; work offline | No | In-app reminder list |
| 10 | AsyncStorage / localStorage | **ON-DEVICE** | Login token, language, server address | — | — |
| 11 | Payments (clinic plans, ₹149 Premium) | **MOCK** | Records a mock payment with a `MOCK-…` reference | — | Razorpay / UPI would plug in at `server/src/routes/patient.js` and `clinic.js` |

The website footer and the app's **Profile → Server address → Save & test** screen show which engines are live (`/api/health`).

### Turning on the optional external APIs

Copy `server/.env.example` to `server/.env` and fill in only what you want:

- **Claude:** `ant auth login` (browser sign-in) and set `CLAUDE_USE_PROFILE=true`, **or** set `ANTHROPIC_API_KEY=`. Set `AI_ENABLED=false` to force the rule engine.
- **Twilio:** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, plus `TWILIO_SMS_FROM` and/or `TWILIO_WHATSAPP_FROM`. The patient turns on WhatsApp updates / SMS reminders in Profile.

Restart `npm run server` after editing `.env`.

---

## 3. Deck feature → where it is

| Deck promise | Website | Android app | Server |
|---|---|---|---|
| Verified clinic discovery: geo + specialty + language + insurance, verified badge, **no ads, no pay-to-rank** | Find (list + map) | Find tab | `GET /clinics`: verified only, sorted by distance, never by plan |
| Slot booking, one shared calendar, SMS/WhatsApp confirmation | Clinic page → slots | Clinic screen → 14-day strip → slots | Slots locked by a unique DB index (double booking → 409) |
| Video consult where supported | Booking modal | Booking sheet → "Join video" | Jitsi link |
| Medicine reminders: time + meal context, looping nudges, snooze | Reminders + browser alerts | Reminders tab + **phone alarms** with Taken/Snooze buttons | Scheduler re-sends snoozed / SMS doses every minute |
| Adherence | 7-day chart | 7-day chart | `/reminders/adherence` |
| **Vitals tracker** (new): BP, blood sugar (fasting / after meal / random), weight, pulse, SpO2; trend chart; out-of-range flags; caregiver alerts | Vitals | Profile → Health vitals (also linked from Reminders) | `/vitals`: readings classified against general adult ranges (`server/src/vitals.js`); high/low/urgent readings send an in-app alert to caregivers; latest vitals appear in the caregiver view |
| Hindi, English + 4 regional (bn, ta, te, mr), large text, audio articles | Header language + AA, Listen | Language chips, Large text, Listen | Articles in multiple languages |
| Trusted articles reviewed by advisors | Health info | Health tab | Admin can publish / remove |
| Optional AI routing: consent, disclaimer, booking link, emergency → 112 | AI helper | AI helper | Emergency check runs locally *before* any AI call |
| Family profiles + caregiver-shared access | Family | Profile → Family | Caregiver sees doses + visits only |
| Clinic SaaS ₹999–2,499 / mo, booking fee ₹10–25 | Clinic portal → Billing | (website) | Free ₹25/booking · Basic ₹999 + ₹15 · Pro ₹2,499 + ₹10 |
| Premium ₹149/yr (family records + calendar) | Premium | Profile → Premium | `/records`, `/calendar` (402 if not premium) |
| Referrals unlock Premium trials | Profile | Profile → Share invite | Both sides get 30 days |
| NPS | Profile | Profile | Admin → Impact |
| Admin verification by ops team | Admin → Queue | — | Editing a clinic's identity sends it back for re-verification |
| Impact metrics: kept appointments, adherence lift, clinic retention | Admin → Impact | — | `/admin/stats` |
| Privacy (DPDP): minimisation, consent log, export / delete | Profile | Profile (Share JSON, Delete) | `/me/export`, `DELETE /me` |
| Emergency banner on every screen | ✓ | ✓ (tap → dials 112) | — |

---

## 4. Deliberate differences from the deck

- **Mobile: Flutter, as in the deck** (`flutter_app/`). An earlier Expo (React Native) version is kept in `mobile/` because it runs in Expo Go without installing the Android SDK, and it still has offline medicine alarms, which the Flutter app doesn't have yet.
- **Database: SQLite instead of PostgreSQL + Redis.** For a single-laptop pilot, the built-in SQLite gives the same relational model. The Redis slot lock is replaced by a partial unique index on `(clinic, date, time)`.
- **Payments are mocked**, and SMS/WhatsApp go to a local outbox until Twilio keys are added.

## 5. Project layout

```
shared/i18n.js         UI strings (6 languages) → copied to web/src and mobile/src by `npm run sync`
server/src/            index.js · db.js · seed.js · ai.js (Claude + rules) · notify.js (Twilio/outbox) · scheduler.js · routes/
web/src/               App.jsx · pages/ (Find, ClinicDetail, Reminders, Health, AiHelper, Family, Premium, ClinicPortal, Admin, …)
mobile/src/app/        Expo Router screens: (tabs)/ Find · Bookings · Reminders · Health · Profile, plus clinic/[id], article/[slug], ai, login, family, premium, notifications, server
mobile/src/lib/        api client · store · on-device notifications · UI kit
```
