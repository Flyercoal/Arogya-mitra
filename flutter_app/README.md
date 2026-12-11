# ArogyaMitra — Flutter Android app

The patient & family app from the pitch deck, written in **Flutter**. It uses the same
local server as the website (`../server`), so start that first.

## One-time setup (Windows)

1. Install Flutter: https://docs.flutter.dev/get-started/install/windows/mobile
   (Flutter SDK + Android Studio for the Android SDK). Run `flutter doctor` until the
   Android line is green.
2. Double-click `setup.bat` in this folder. It creates the Android project files,
   allows plain HTTP to the laptop on the local Wi-Fi, downloads packages, then runs
   `flutter analyze` and `flutter test`.

## Run on a phone

1. Start the server: double-click `..\start.bat` (or `npm run server` in the project root).
   It prints a **Network** address such as `http://192.168.1.5:4000`.
2. Phone: enable *Developer options → USB debugging*, connect by USB.
3. In this folder: `flutter run`
4. In the app: **Profile → Server address**, enter the Network address, tap **Save & test**.
   (Android emulator: `http://10.0.2.2:4000`.)

Installable APK: `flutter build apk --release` → `build/app/outputs/flutter-apk/app-release.apk`.

## What's in it

| Screen | File |
|---|---|
| Find verified clinics (search, city, specialty, video) | `lib/screens/find.dart` |
| Clinic page, 14-day slot picker, booking (in person / video) | `lib/screens/clinic.dart` |
| My bookings: cancel, directions, call, join video, rate | `lib/screens/bookings.dart` |
| Medicine reminders: today's doses, taken/snooze/skip, 7-day adherence | `lib/screens/reminders.dart` |
| Vitals tracker: BP, sugar, weight, pulse, SpO2, trend chart, flags | `lib/screens/vitals.dart` |
| Health articles in 6 languages | `lib/screens/health.dart` |
| AI helper (consent, emergency → 112, suggested specialty + clinics) | `lib/screens/ai.dart` |
| Family members, caregiver sharing, caregiver overview | `lib/screens/family.dart` |
| Premium: family calendar + health records (mock payment) | `lib/screens/premium.dart` |
| Profile, language, large text, privacy toggles, NPS, server address | `lib/screens/profile.dart`, `lib/screens/server.dart` |
| Messages (SMS / WhatsApp outbox) | `lib/screens/notifications.dart` |

UI text comes from `../shared/i18n.js`; after editing it run `npm run sync` in the
project root, which regenerates `lib/i18n_strings.dart`.

**Not yet in the Flutter app** (still in the Expo app in `../mobile`): phone alarms for
medicines that ring offline, "use my location" (pick a city instead), and read-aloud for
articles. These need the `flutter_local_notifications`, `geolocator` and `flutter_tts`
packages.
