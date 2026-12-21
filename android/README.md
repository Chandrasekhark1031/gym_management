# FitBro Android — version 5.0

Repository setup: this Android project lives in android/. Pushes to codex/fitbro-android-apk automatically run the APK workflow. The website source and main branch are unchanged by this installation.

A standalone **native Android Gradle project** for the FitBro website. It is an online web app container, not an Expo or React Native conversion. It builds an installable debug APK when the Android toolchain is available.

## Source and connection

- GitHub PR: https://github.com/Chandrasekhark1031/gym_management/pull/1
- Inspected branch: `codex/fitbro-ui-upgrade`
- Inspected commit: `a49435732040f21f389923b8aaa55f4f514c5c68`
- Live FitBro URL: https://fitbro-gym-management-new.chandraaa-6049.chatgpt.site/
- v5 uses the new verified production origin directly (the former FitBro URL now sends an HTTP 307 redirect here). Unknown origins still remain blocked. A blocked redirect now shows a retry screen rather than a blank WebView.
- App identity: `com.fitbro.gymmanagement.newsite`
- Version code/name: 5 / 5.0
- Minimum Android: 7.0 (API 24); compile/target SDK: 35.
- Android Gradle Plugin: 8.7.3, Gradle: 8.9, recommended JDK: 17.
- Launcher art: the exact saved FitBro icon previously used in FitBro v3, embedded in the app.

The PR's `apps/frontend/package.json` uses React/Vite and its old `app.json` still contains Expo metadata. The inspected tree has no Android project; its Expo config is not an APK build. This independent project is the Android build path: it neither modifies nor needs to run the old Expo config. The existing website build and GitHub branch are untouched.

### Why the app opens the live site

The branch's Sites build (`scripts/build-sites.mjs`) uses `VITE_SITES_MODE=true` and `VITE_API_URL=/api`. Login uses the site's secure HTTP-only first-party session cookie (`__Host-fitbro_session`), and the API rejects cross-origin writes. Loading locally bundled Vite assets from another origin could break that arrangement.

FitBro instead loads the deployed site at its actual HTTPS origin. The existing website still decides how owner registration, owner login, customer login, roles, sessions, gym data, membership and payment operations work. The app uses WebView's ordinary first-party cookie and localStorage support. It does not copy credentials, bypass sign-in, use localhost, replace the API, or carry any backend secrets.

The existing website must be deployed and reachable from the phone. Internet is required; there is no offline database or bundled frontend. Live website changes apply to the app without rebuilding as long as the origin stays the same. WebView sign-in is separate from a browser's session; users must sign in in FitBro unless its own valid session remains. The website's session expiry still applies.

## Option A — Android Studio (easiest on a computer)

1. Install [Android Studio](https://developer.android.com/studio).
2. Extract this ZIP. Open the **FitBro-Android** directory in Android Studio, not the `app` subdirectory.
3. Install Android SDK Platform 35 and SDK Build-Tools 34.0.0 through Tools → SDK Manager. Install Android SDK Platform-Tools for device installation.
4. In Settings → Build, Execution, Deployment → Build Tools → Gradle, use JDK 17 (or a compatible JDK supported by Android Gradle Plugin 8.7 and Gradle 8.9). Set the SDK location if prompted; Android Studio writes `local.properties`.
5. Let Gradle sync and download the required dependencies. The verified official wrapper is included, along with its distribution checksum. No globally installed Gradle or npm packages are needed.
6. In Android Studio, run the Gradle task **:app:assembleDebug** or use Build → Generate App Bundles / APKs → Generate APKs (menu wording varies).
7. After a **successful** build, the file is at:

   `app/build/outputs/apk/debug/app-debug.apk`

On a PC with SDK/JDK configured, the command-line equivalent is:

```bash
# macOS/Linux from FitBro-Android
chmod +x gradlew
./gradlew testDebugUnitTest lintDebug assembleDebug
```

```powershell
# Windows PowerShell from FitBro-Android
.\gradlew.bat testDebugUnitTest lintDebug assembleDebug
```

To run the independent JavaScript CSV integration test (Node.js 18+):

```bash
node tests/csv-download.test.cjs
```

Android Studio handles licenses and SDK installations. For a headless build, install the official Android command-line tools and JDK 17, set `JAVA_HOME`/ `ANDROID_HOME`, and run:

```bash
sdkmanager --licenses
sdkmanager "platforms;android-35" "build-tools;34.0.0" "platform-tools"
./gradlew --no-daemon testDebugUnitTest lintDebug assembleDebug
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --verbose app/build/outputs/apk/debug/app-debug.apk
```

## Option B — GitHub Actions, no Android Studio required

A workflow is included at `.github/workflows/fitbro-android.yml`.

**For a separate GitHub repository:** extract the ZIP and commit all files *inside* FitBro-Android to the repository root, including the hidden `.github` directory and Gradle wrapper JAR. Do not upload only the ZIP; GitHub will not unpack it.

**For your existing gym_management repository:** copy the contents of FitBro-Android into a new `android/` directory in your repository, including the Gradle wrapper and tests. Move/copy `android/.github/workflows/fitbro-android.yml` to the repository root's **`.github/workflows/fitbro-android.yml`** (remove its duplicate under android). Commit these changes on a branch and merge/review as you normally do. The workflow detects `android/`, `apps/android/`, `FitBro-Android/`, or a standalone root project. No existing frontend/backend files need to be changed.

The workflow must exist on your repository's default branch for manual dispatch. After adding it:

1. Open your repository on GitHub → **Actions**.
2. Choose **FitBro Android APK**.
3. Select **Run workflow**, choose the branch that contains the project, then Run workflow.
4. Wait for the job to succeed. It runs tests, Android lint, APK compilation and signature verification before uploading the artifact.
5. Open the successful run → **Artifacts** → **FitBro-v5-debug**.
6. Download the artifact ZIP and extract `FitBro-v5-debug.apk` onto the Android phone.

If the workflow fails, open its job log; there will be no claimed working APK from this workflow until the build and signature check succeed. GitHub Actions is subject to your repo's Actions settings and usage limits.

## Install and test on your phone

1. Copy the debug APK to your device; open it in Files and allow installation from that source if Android asks. Keep Google Play Protect enabled.
2. If the older FitBro app uses the same package ID but a different signing certificate, Android will reject a direct update. Install using the original signing key if you have it; otherwise uninstall the old app first (this clears its local session) and then install the new APK. The hosted account data remains on the server.
3. Start FitBro. Confirm the home page, icon, and keyboard layout.
4. Sign in with a real **owner** account and check your dashboard, plans, and member records.
5. Close and reopen the app; the valid session should restore. Log out; verify you cannot see private routes.
6. Sign in as a customer using the credentials created by the owner, and verify only that customer's information appears.
7. Test a photo upload through the system image picker, payment reporting, and owner's Payments → Export CSV. The app's export helper uses Save As and a current Android System WebView; update WebView if necessary.
8. Disconnect the network, reload, and verify that the retry screen is shown. Reconnect and retry. Check Android back behavior and rotation.

**No test credentials are included and no live account data has been changed by project creation.**

## Signing for a real release

The debug APK is intended for your device testing, not Play Store distribution. For release, use Android Studio → Build → Generate Signed App Bundle / APK and your own protected signing key. Never share or commit a keystore, its passwords, or other secrets. Reuse the same signing identity/version code progression for future app updates. Current Play Store target SDK, signing and other publication requirements must be checked before submitting an AAB.

## Update the website URL / icon

- Site URL and trusted origin: `app/src/main/java/com/fitbro/gymmanagement/app/UrlPolicy.java` and the origin in `tests/csv-download.test.cjs`. Use the actual production HTTPS origin (without a trailing slash). Do not allow arbitrary websites. Rebuild after changes.
- Launcher icon: `app/src/main/res/drawable-nodpi/fitbro_icon.png`. Replace it with a square PNG (432×432 or larger) while keeping the same filename. Both icon references in the manifest use this resource. A launcher may scale/mask the icon according to device style.
- Version and app ID: `app/build.gradle`. Changing the app ID installs a separate application and changes the Java namespace requirements if you change the namespace too.

## Android-specific safeguards and support

- HTTPS-only main navigation to the exact FitBro origin, HTTP/mixed content blocked, certificate errors canceled.
- No app-side credential storage or auth changes. Android backups are disabled. WebView debugging is disabled.
- Non-FitBro user-clicked standard links open outside of the authenticated WebView; arbitrary deep links, intent schemes and non-user-initiated external navigation are blocked.
- Android back navigation, system-bar/keyboard insets and main-page error/retry screen.
- Image file selection uses Android's system picker, explicit URI grants and image MIME checks; no broad storage permission or camera capture is requested.
- The website's JavaScript creates a detached CSV blob anchor, clicks it and immediately revokes its URL. The origin-scoped AndroidX WebKit message listener and document-start script handle this case, with an 8 MB limit and a user-selected save location. No cookie is passed to native code. This export support depends on WebView feature availability and must be verified on a real phone.
- Other browser-only integrations, camera-only upload and unsupported download types may need separate native implementation. Payment reporting works as a website feature, not a payment-transfer integration.

## Reference

- Android Gradle Plugin 8.7 compatibility: https://developer.android.com/build/releases/agp-8-7-0-release-notes
- Android WebView cookie behavior: https://developer.android.com/reference/android/webkit/CookieManager
- WebView image picker API: https://developer.android.com/reference/android/webkit/WebChromeClient.FileChooserParams
- AndroidX WebKit API: https://developer.android.com/reference/androidx/webkit/WebViewCompat

See **BUILD-STATUS.md** for the validation actually performed in the preparation environment.

This build uses the new FitBro website and independent package identifier; it can coexist with the original FitBro app.
