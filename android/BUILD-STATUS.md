# Build and verification report

Preparation date: 20 December 2026.

**Status: Android source/build project prepared; APK compilation NOT completed or verified.** The ZIP is not an installable APK. No APK, debug certificate, signing key, or credentials are included. Use the included GitHub Actions workflow or Android Studio to build and verify the binary.

## Verified

| Check | Actual result |
|---|---|
| GitHub source | Read PR #1, head branch codex/fitbro-ui-upgrade, commit a49435732040f21f389923b8aaa55f4f514c5c68; React/Vite dependencies, legacy Expo app.json, no Android project in the inspected tree. |
| Authentication design | Inspected the Sites build, Axios API config, session store, cookie issuance, and cross-origin guard. Confirmed Sites builds relative /api endpoints and uses secure first-party HTTP-only cookie. |
| Existing live deployment | Unauthenticated GET /, /login, /customer/login and /owner/register returned HTTP 200 and FitBro's HTML shell. /api/sites/session returned HTTP 401 with "Please log in to continue." That is expected with no session. No registration or login was attempted; no live data changed. |
| Original v3 Android identity | Read the existing APK manifest: com.fitbro.gymmanagement.app, version code 3, version name 3.0, minSdk 24; preserved the ID and min SDK, incremented version. Signing key compatibility has not been established. |
| FitBro icon | Original saved 432×432 PNG; byte-identical with the earlier APK launcher art and the included resource. |
| URL policy smoke | Compiled and ran the Android-independent Java origin policy with 17 positive/negative URL checks. Passed. |
| Java source syntax | All three Java files parsed by the JDK compiler parser. Full Android API type checking not performed. |
| CSV integration helper | Ran the included Node test (detached click, ordinary links, same-origin check, exact CSV bytes, size cap and MIME rejection). Passed. |
| Android resources | Manifest and both values XML files parsed. |
| Gradle wrapper | Official Gradle 8.9 wrapper scripts/JAR; wrapper JAR SHA-256 matched official checksum; distribution SHA-256 pinned in wrapper properties. |
| CI workflow | Workflow YAML parsed and Gradle shell script syntax checked. Workflow has not been executed on GitHub. |

## Why no APK was compiled here

The preparation environment initially contained a Java 21 runtime but lacked a complete JDK installation (no javac executable or ct.sym), Gradle executable, Android SDK platforms, build-tools and adb. An official Gradle wrapper was successfully retrieved and verified, and Android command-line tools version 12.0 were installed in scratch. The full Gradle 8.9 distribution and JDK 17 downloads exceeded the download time limits on the initial attempts. The SDK manager reported "Failed to download any source lists" and "IO exception while downloading manifest"; no Android platform or build-tools installation was available at validation.

Thus full Gradle dependency resolution, Android compilation, lint, Android-specific tests, APK installation, signing, login on a phone, WebView rendering, actual image selection/CSV save and session persistence on a device remain unverified. The static/unit-like checks above are not a substitute for assembling and testing a real APK.

## Next step

Build with JDK 17, Gradle 8.9, Android Gradle Plugin 8.7.3, SDK platform 35 and build-tools 34.0.0 using README.md. Verify the APK signature and complete the phone test checklist before distributing it. The workflow uploads an APK artifact only after tests, lint, assembly and signature verification succeed.
