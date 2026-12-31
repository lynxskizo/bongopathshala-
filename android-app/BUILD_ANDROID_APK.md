# Building the Real Android APK (No Play Store Needed)

This project includes a real **Capacitor + Java Android native scaffold** under `/android-app/`:

- `android-app/capacitor.config.json` — wraps the production web build (`dist/`) into `com.bongopathshala.app`
- `android-app/focusshield/FocusVpnService.java` — real Android `VpnService` that blocks selected distraction apps at the OS level until the timer expires
- `android-app/focusshield/StudyCallScreeningService.java` — real Android `CallScreeningService` that blocks incoming calls during focus sessions while allowing **repeated callers (2× within 3 minutes)** for emergencies
- `android-app/focusshield/AlarmReceiver.java` — exact closed-app `AlarmManager` notification/alarm receiver
- `android-app/merge_manifest.py` — safely merges permissions and services into Capacitor's generated `AndroidManifest.xml` while keeping `MainActivity`, icons, and launcher intent filters intact
- `.github/workflows/build-apk.yml` — one-click cloud build (Node 24 + Java 21) that outputs a sideloadable `app-debug.apk` directly from GitHub Actions!

## Easiest Method (Free Cloud APK Build — No Android Studio Needed)
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build Bongo Pathshala Android APK** → click **Run workflow**.
3. When it finishes (~3–4 minutes), download **`bongo-pathshala-debug-apk`** (`app-debug.apk`).
4. Transfer `app-debug.apk` to your Android phone, tap it, allow *Install unknown apps*, and install!

## Local Build Method (If You Have Android Studio)
```bash
npm install --legacy-peer-deps
npm run build
npm install --legacy-peer-deps @capacitor/core@9 @capacitor/cli@9 @capacitor/android@9
cp android-app/capacitor.config.json capacitor.config.json
npx cap add android
npx cap sync android
mkdir -p android/app/src/main/java/com/bongopathshala/app/focusshield
cp android-app/focusshield/*.java android/app/src/main/java/com/bongopathshala/app/focusshield/
python3 android-app/merge_manifest.py android/app/src/main/AndroidManifest.xml
npx cap open android
```
Then click **Build → Build Bundle(s) / APK(s) → Build APK(s)** inside Android Studio.
