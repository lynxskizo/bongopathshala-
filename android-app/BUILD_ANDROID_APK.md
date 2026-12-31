# Building the Real Android APK (No Play Store Needed)

This project includes a real **Capacitor + Kotlin Android native scaffold** under `/android-app/`:

- `android-app/capacitor.config.json` — wraps the production web build (`dist/`) into `com.bongopathshala.app`
- `android-app/AndroidManifest.xml` — declares OS permissions for local VPN blocking, call screening, and exact closed-app alarms
- `android-app/native/FocusVpnService.kt` — real Android `VpnService` that blocks selected distraction apps at the OS level until the timer expires
- `android-app/native/StudyCallScreeningService.kt` — real Android `CallScreeningService` that blocks incoming calls during focus sessions while allowing **repeated callers (2× within 3 minutes)** for emergencies
- `android-app/native/AlarmReceiver.kt` — exact closed-app `AlarmManager` notification/alarm receiver
- `.github/workflows/build-apk.yml` — one-click cloud build that outputs a sideloadable `app-debug.apk` directly from GitHub Actions!

## Easiest Method (Free Cloud APK Build — No Android Studio Needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build Bongo Pathshala Android APK** → click **Run workflow**.
3. When it finishes (~3 minutes), download **`bongo-pathshala-debug-apk`** (`app-debug.apk`).
4. Transfer `app-debug.apk` to your Android phone, tap it, allow *Install unknown apps*, and install!

## Local Build Method (If You Have Android Studio)
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
cp android-app/capacitor.config.json capacitor.config.json
npx cap add android
npx cap sync android
mkdir -p android/app/src/main/java/com/bongopathshala/app/native
cp android-app/native/*.kt android/app/src/main/java/com/bongopathshala/app/native/
cp android-app/AndroidManifest.xml android/app/src/main/AndroidManifest.xml
npx cap open android
```
Then click **Build → Build Bundle(s) / APK(s) → Build APK(s)** inside Android Studio.

> **Important Honesty Note:** This web preview container does not include Android SDK/Gradle, so the final binary `.apk` must be compiled via the included GitHub Actions workflow or Android Studio above. Once installed on Android, grant **VPN Permission**, **Caller ID / Spam role**, and **Exact Alarm** permission in system settings.
