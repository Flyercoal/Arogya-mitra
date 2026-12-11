# ArogyaMitra AI: what it uses and how it is made

**Live website:** https://arogyamitra-aus4.onrender.com · **Android app:** `ArogyaMitra.apk` · **Code:** github.com/Flyercoal/Arogya-mitra

## 1. Parts of the project

| Part | Folder | Made with |
|---|---|---|
| Server (API) | `server/` | Node.js 22 + Express 5 |
| Website | `web/` | React 18 + Vite, React Router |
| Android app | `flutter_app/` | Flutter (Dart) |
| Expo app (extra) | `mobile/` | React Native + Expo |
| Shared text (English + Hindi + 4 more languages) | `shared/i18n.js` | Copied to all apps by `npm run sync` |

## 2. Main features and how they work

| Feature | How it works |
|---|---|
| Find clinics | Search by symptom, specialty, language and distance. Only verified clinics are shown. Map from OpenStreetMap (Leaflet). |
| Book a slot | The server works out free slots from clinic hours and stops double booking. |
| Medicine reminders | Reminders at set times, with Taken / Snooze / Skip and a dose history. |
| Vitals tracker | Blood pressure, sugar, weight and more, with normal ranges and trends. |
| AI helper | Suggests which kind of doctor to see. Uses offline rules, so it needs no internet. |
| **AI Doctor** | Talking doctor: listens, asks questions, gives home remedies and warning signs, and shows nearby clinics. English and Hindi. |
| Face check | One camera photo, checked by AI for visible signs. The photo is never saved. |
| Signup with email OTP | A 6-digit code is emailed. Stored only as a hash; valid 10 minutes, 5 tries. |
| Family, Premium, Clinic portal, Admin | Family profiles, mock payments, clinic dashboard, and admin clinic verification. |
| Safety | Emergency words such as chest pain are checked first, and the patient is told to call 112. No medicines are ever suggested. |

## 3. Outside services (APIs)

| Service | Used for | Cost |
|---|---|---|
| **Render** | Hosts the server and website (auto-deploys from GitHub) | Free |
| **Turso** (libSQL) | Cloud database | Free |
| **Groq**: `gpt-oss-120b` | AI Doctor conversation | Free tier |
| **Groq**: `qwen3.8-27b` | Face check (vision) | Free tier |
| **Groq**: `whisper-large-v3` | Speech to text (English + Hindi) | Free tier |
| **Microsoft Edge neural voices** (`msedge-tts`) | Natural doctor voice (Neerja / Swara, Prabhat / Madhur) | Free |
| **Simli** | Photo-real doctor face, lip-synced live over WebRTC | Free minutes |
| **TalkingHead** (three.js) | 3D doctor face, used when Simli is not available | Free, open source (MIT) |
| **Brevo** | Sends OTP emails | Free, 300 a day |
| **OpenStreetMap** | Clinic maps | Free |
| **Jitsi Meet** | Video consult links | Free |
| **Twilio** | SMS (optional; trial accounts are limited) | Trial |

API keys are kept only in Render's Environment settings and in `server/.env`. They are never stored in the code.

## 4. How the AI Doctor works

```
Patient speaks ──► Whisper (speech to text) ──► Groq LLM (doctor reply as JSON)
                                                     │
          nearby verified clinics ◄── server ◄───────┘
                                                     ▼
Edge neural voice (audio + word timings) ──► Simli real face (or 3D TalkingHead) moves lips
```

1. **Listen:** the browser records until the patient stops talking.
2. **Understand:** Whisper turns the speech into text.
3. **Answer:** the server first checks for emergency words. If there are none, Groq replies, asking up to 3 short questions and then giving advice.
4. **Advice:** possible causes, home remedies, warning signs, when to see a doctor, and clinics sorted by the patient's location.
5. **Speak:** the Edge voice makes the audio, and Simli (or TalkingHead) moves the face's lips in time with it.

## 5. Important files

| File | What it does |
|---|---|
| `server/src/index.js` | Starts the server and serves the website |
| `server/src/db.js` | Database tables (Turso or local SQLite) |
| `server/src/consult.js` | AI Doctor: Groq chat, face check, Whisper, voices, Simli token |
| `server/src/routes/consult.js` | AI Doctor API: `/api/consult/chat`, `/tts`, `/transcribe`, `/face`, `/simli-token` |
| `server/src/routes/patient.js` | Signup / OTP, bookings, reminders, vitals, family |
| `server/src/routes/clinic.js`, `admin.js`, `public.js` | Clinic portal, admin, public search |
| `server/src/email.js` | Brevo email sender |
| `web/src/pages/Consult.jsx` | AI Doctor page |
| `web/src/consult/avatar.js`, `simli.js`, `recorder.js` | 3D face, real face, and microphone |
| `flutter_app/lib/` | Android app screens |
| `render.yaml` | Render deploy settings |

## 6. How to run and test

- **Online:** nothing to start. Open the website, or install the APK.
- **On a laptop:** run `start.bat`, or run `npm start` in `server/` and open http://localhost:4000.
- **Tests:** run `npm test` in `server/`. The tests use a temporary database, make no real SMS, email or AI calls, and all pass.
- **Rebuild the APK:** run `flutter build apk --release` in the Flutter app folder.
