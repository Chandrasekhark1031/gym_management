# Build and verification report — v5.0

## v5 URL migration (20 December 2026)

FitBro v4 compiled, passed unit tests and lint, and its debug APK signature was
verified in GitHub Actions run 50646879251. The user then reported a blank
screen with the external-navigation warning on Android.

The former production host `https://fitbro-github-upgrade.chandra2001ks.chatgpt.site/` now responds with HTTP 307
and redirects to `https://fitbro-gym-management.chandra2001ks.chatgpt.site/`. The new URL serves the FitBro HTML
shell with HTTP 200 using desktop, Android Chrome and Android WebView
user-agent strings. An unauthenticated request to the new
`/api/sites/session` returns the expected HTTP 401. Direct GET login routes
redirect to the homepage on the same host; use the site's own login navigation.

The native WebView now starts directly at the new canonical HTTPS origin;
the retired origin and arbitrary origins are not granted access to the
authenticated WebView or the CSV bridge. A blocked top-level navigation
displays a native recovery screen with Retry, Home and a browser option
instead of leaving an empty screen. Version code 5 / name 5.0 preserves
the existing application ID and icon.

The v5 GitHub Actions build runs the CSV check, Android unit tests, lint,
assembleDebug and apksigner verification. Consult the corresponding workflow
run for build results. On-device login and session behavior remain to be
verified by the user. Debug signatures from separate runners may differ;
if Android refuses the update, uninstall the older debug build first, then
install v5 and sign in again. The remote gym records are not stored in the APK.
