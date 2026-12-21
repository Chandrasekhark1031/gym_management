# FitBro email setup (hosted Sites backend)

This change targets the existing Cloudflare Worker/D1 Sites backend (apps/sites-api),
not the legacy local Express server. The Android WebView uses the same hosted website
and does not need a new APK for these website features.

## Activate
1. In Brevo, create an API key and verify/authenticate a sender and sending domain.
   Disable click tracking for password-reset links (or disable it globally for
   transactional emails). Do not put API keys in GitHub, Vite vars or APK files.
2. In the **original FitBro Site owner/editor workspace**, configure runtime secrets:
   - BREVO_API_KEY: Brevo transactional API key.
   - BREVO_SENDER_EMAIL: verified sender email address.
   - FITBRO_EMAIL_JOB_SECRET: independently generated high-entropy random secret.
   Use the native Sites secret-configuration mechanism. Do not send keys via chat.
3. Build and publish the source to the same existing Site and D1 binding, after
   verifying the current live source matches the exported version and applying
   migration 0003 only. The migration adds two tables; existing data is not modified.
4. Send a test with a dedicated test gym, a controlled recipient and a test payment.
   Confirm inbox, PDF receipt and reset flow. Brevo "accepted" is **not delivered**.
5. Configure the hosted task/scheduler to POST to the same site's
   /api/internal/email-reminders using Authorization: Bearer <job secret> and JSON
   body {}. Run at least daily at 09:00 Asia/Kolkata (03:30 UTC), repeating bounded
   batches (40 maximum) until result.selected is 0. Store the job secret in a supported
   scheduler secret mechanism, not in the schedule prompt or repository.
   Only configure once source, publication, runtime secrets, and unattended access
   are verified. Until then the owner can use Email history > Run due reminders.
   A repeated call does not re-send an already claimed event; ambiguous timeouts
   require operator review in Brevo before manually retrying a message.

## Behavior
- Welcome email after new customer creation, never includes a password.
- Expiry reminder exactly 7, 3 and 1 days before the end of the latest active
  membership; excludes inactive or renewed-away memberships.
- Payment receipt email with PDF after first PAID transition, not for pending reports.
- Both login types have role-specific password-reset requests; account existence is
  not disclosed, link expires after 30 minutes, token hash is stored server-side,
  used once, and sessions for the reset account are revoked.
- Owner Email history shows latest 100 tenant-scoped events, provider acceptance
  and errors, never full message content or tokens. Brevo delivery/bounce webhooks
  are not implemented. No automatic re-send or historical backfill.
- Without credentials, normal account/payment saves continue; emails are skipped
  and reset is unavailable. No existing customers are emailed merely by deploying.

## Verify
```sh
npm ci
npm run test:sites
npm run build:sites
```
The email tests use a simulated Brevo API; no real emails are sent.
