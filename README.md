# Snapgram

A React + Vite messaging site with a responsive three-pane inbox, English and Hindi UI, keyboard navigation, Supabase Google and email OTP authentication, direct messaging and native app builds.

## Run locally

Use Node 24 and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Sign-in requires Supabase configuration. To check the production build locally run

```sh
npm run build
npm start
```

The Express server serves only `dist/` and listens on `PORT` (default 4173). Set `HOST=127.0.0.1` to restrict the preview to your computer. The default bind address is `0.0.0.0`.

## Connect Supabase

Use a separate, empty Supabase project for staging. This schema is independent of earlier applications in the repository history.

1. For a fresh project, run all twenty files in [supabase/migrations](supabase/migrations) in numeric order. They set up chat tables, indexes, [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), Realtime, usernames and calls. For upgrades from numeric IDs, apply 0008, deploy the username client, then apply 0009 to retire numeric signup and enable case-insensitive lookup. Existing users choose a username next time they open the app. Their account UUIDs and chat history stay intact. The final format constraint applies to new writes. Once all old numeric IDs have been replaced, run `alter table public.profiles validate constraint snapgram_id_format;`. Apply 0010 before deploying the calling client and 0011 before deploying conversation controls. Apply 0012–0020 before deploying the current messaging bundle. 0013 uses pg_net and 0016 needs pg_cron and pg_trgm. Then run `node scripts/deploy-notifications.mjs` and `node scripts/deploy-media.mjs`, then `node scripts/deploy-web-workers.mjs` with the project's management token in .env.local. The media cleanup worker uses the notification hook.
2. Follow the email OTP setup below. Configure [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) separately if needed.
3. Copy `.env.example` to `.env.local`. Supply your project URL in `VITE_SUPABASE_URL` and its **public publishable key** in `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put database passwords, service-role keys or other secrets in a Vite variable. Vite embeds public variables at build time.
4. Restart Vite or rebuild the production site. With both values configured, continuing opens sign-in or registration. A saved valid session opens the inbox. Missing configuration blocks sign-in. A failed connected request shows an error.
5. Use two separate browser profiles with test users you control. After first sign-in, enter a display name and a unique username of 8–32 characters. Start with an English letter and use only English letters, digits and underscores. The spelling is preserved, and capitalization does not affect uniqueness or search. Copy the username from **Profile**. In the other session, enter it with or without `@` in **New chat** or the chat search box, choose **Search by username**, verify the name and choose **Start chat**. Check that both directions work, that history persists on reload and that starting the same chat twice reopens the thread.

### Email OTP setup

Snapgram uses Supabase Auth for both new accounts and returning users. Supabase sends mail through the SMTP provider saved in the dashboard. Keep the Gmail app password and SMTP settings there.

1. In **Authentication → Sign In / Providers**, enable Email, new user signups and email confirmation. Set the OTP length to 6 and expiration to 600 seconds.
2. In **Authentication → Emails → Templates**, open **Confirm signup** for new or unconfirmed users. Set the subject to "Your Snapgram verification code". Save the HTML below. Ensure **Magic Link** also contains the token for returning users. Keep an existing working code template. See [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless).

   ```html
   <h2>Snapgram</h2>
   <p>Your sign-in code is <strong>{{ .Token }}</strong>.</p>
   <p>It expires in 10 minutes. Never share this code.</p>
   ```

3. In **Authentication → URL Configuration**, set Site URL to `https://snapgram-7n74.onrender.com`. Add these exact entries under **Redirect URLs**:
   - `https://snapgram-7n74.onrender.com`
   - `http://localhost:5173` (Vite's default local development origin)

   The app sends its current `window.location.origin` as the OAuth `redirectTo`, so local and production sign-ins return to the site that started them. Supabase uses Site URL as a fallback if the requested redirect is not on the allowlist; a Site URL of `http://localhost:3000` can therefore send production users back to localhost. If you use another local host or port, add that exact origin too. Do not use wildcards for these entries.
4. After deployment, test a new address and a confirmed address you control. Verify the code, reload to check session persistence and sign out. Check the configured SMTP quota and Auth rate limits before scaling up.

For an optional read-only check, an authorized administrator with `SUPABASE_ACCESS_TOKEN` set locally can run `node scripts/configure-email-otp.mjs`. It lists pending field names and exits nonzero if settings differ. Only `--apply` writes changes. It enables email sign-in and confirmation, configures six digits and ten minutes, and updates the template and subject for each missing token. It leaves working token templates, SMTP and Google settings intact. Never put a management token in a VITE_ variable or Render.

### Voice and video calls

Both people must have Snapgram open over HTTPS or localhost. Open a direct chat and press the phone or video button. The recipient can accept from anywhere in the inbox. Microphone and camera access require starting or accepting a call. Supported browsers can receive push invitations when enabled under Alerts.

WebRTC carries media between peers. Snapgram does not record it. Direct calls can disclose network addresses to the other participant. The database checks membership and derives the caller and recipient. A private [Supabase Realtime broadcast](https://supabase.com/docs/guides/realtime/broadcast) carries signaling data, including connection descriptions, via Realtime's message storage. Keep client publish permissions disabled for private call topics. Each signed-in inbox subscribes to one call topic regardless of chat count.

The default uses Cloudflare STUN. For restrictive networks, provide a coturn server with REST authentication. Set `TURN_URLS` (comma-separated TURN and TURN-over-TLS URLs) and `TURN_SECRET` only in the Express host environment and restart it. The authenticated POST route `/api/calls/ice` issues time-limited credentials. Vite development and static hosting use direct connections only. Test relay capacity, cross-network connectivity and call abuse limits before broad rollout.

### Downloads and native apps

[`/downloads`](https://snapgram-7n74.onrender.com/downloads) and `/download` list the latest stable [GitHub release](https://github.com/HRJ2008/SNAPGRAM/releases/latest). The universal Android APK supports Android 8 and later. Installer links activate only for uploaded assets with the expected Snapgram filename. iPhone users open Snapgram in Safari and choose **Share → Add to Home Screen**.

The Capacitor app ID is `com.hrj2008.snapgram`. Android uses Credential Manager and Supabase ID token sign-in. Register an Android OAuth client in the Google Cloud project for the web client used by Supabase. Use the app ID and the SHA-1 fingerprint of the release certificate. The public web client ID in `SnapgramAndroidPlugin.java` must match Supabase. If Google sign-in is unavailable, users can enter an email code in the APK. Android has no browser fallback or URL callback.

iOS Google sign-in uses the native browser and returns through `com.hrj2008.snapgram://login-callback`. Add that exact URI under Supabase **Authentication → URL Configuration → Redirect URLs** for iOS. `npm run build:android` and `npm run build:ios` build the web bundle and sync it into the native projects. Open `ios/App/App.xcodeproj` in Xcode on macOS to run or archive the iOS app. Tags beginning with `android-v` build only the signed APK as a workflow artifact for separate publication.

The Windows and macOS Electron installers wrap the existing HTTPS website, so they preserve its Supabase origin and require an internet connection. Releases are built when a `v*` tag is pushed:

```sh
git tag v1.0.0
git push origin v1.0.0
```

Set these GitHub repository **Actions variables** so Capacitor builds include the existing Supabase project:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

For a signed, upgradeable Android APK, create one permanent release keystore and store its Base64 contents and credentials as GitHub **Actions secrets** named `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` and `ANDROID_STORE_PASSWORD`. Never commit the keystore or put it in Actions variables. Without these secrets, the workflow skips the Android APK but still publishes available desktop installers. Keep the keystore backed up; future APK updates must use the same key.

The workflow also compiles an iOS Simulator build on macOS. An installable iOS/App Store package needs Apple signing credentials and paid Apple Developer distribution; until then, the iPhone download uses the PWA. The Windows executable and macOS disk images are unsigned and may show operating-system security warnings.

### Data model and operational limits

- Full profiles are visible to their owners and direct chat peers. Users with completed profiles can look up a full username to see a name and username, then initiate a direct chat. The server derives the caller from the session. The pair is unique, and only database functions can create memberships. Before a large rollout, rate-limit username lookups to reduce automated guessing.
- Message reads and inserts require membership. Clients can supply only the chat ID and body. The database assigns sender, message ID and timestamp. Inbox rows are scoped to their owner. Each send updates the two inbox entries. The read marker checks the latest message ID before clearing unread state.
- The UI pages through 40 chats or 60 messages at a time using indexed cursors. It subscribes to changes for the user's inbox and updates for the open chat. Inbox search covers loaded pages. Standard messages are stored as text. The optional Encrypted text mode stores ciphertext. Private broadcast carries row IDs, and each client fetches authorized rows in batches.
- Groups support 3–32 members from existing direct chats. The contacts view lists group members’ names. Members can leave from the chat menu. Calls and blocking apply to direct chats. Muting suppresses the unread indicator and incoming call invitations. Reports are stored in `private.chat_reports` for operator review. Deleting a chat hides it and clears history for the requesting member only. New messages can bring it back.
- App lock is a local screen lock. It uses a six-digit PIN on this browser, locks after one minute in the background outside a call, and resets on logout. It does not encrypt browser storage. Recent message pages stay in memory for up to eight conversations per signed-in inbox and are discarded on lock or logout. Older messages load on request.
- Use the paperclip in a connected chat to share photos, videos, documents, GIF files, stickers, a Snapgram contact or current coordinates. Camera capture and voice recording require permission. The private chat-media bucket accepts up to 25 MiB per file. Voice recordings stop at five minutes. Files need connectivity.
- View once supports photos, video and voice. The first authorized request consumes the recipient's access even if the transfer fails. Closing or hiding the viewer discards the preview. It cannot prevent screenshots, recording or recipient copies. The sender cannot reopen it. Deleted and expired files are collected hourly after a one-hour grace period.
- Chat options include per-user archive, wallpaper, transcript export, scheduled texts and a disappearing timer. Message actions can pin one non-expiring message for yourself per conversation. Search uses paged database results across visible chat history. Exports include text and attachment labels and omit deleted, expiring and view-once content.
- Disappearing mode applies to new sends for the current open chat. It resets on closing the conversation. Database policy enforces expiry and a minute worker redacts old rows. The worker delivers up to 200 scheduled texts per minute. Review and cancel pending sends under Schedule message. Check cron.job_run_details for failures and monitor queue lag as traffic grows.
- Phone login is unavailable. Single emoji effects honor the emoji toggle and reduced motion.
- **Contact support** on the welcome screen and in Settings shows `harshrajjha2008@gmail.com` by default. Set `VITE_SUPPORT_EMAIL` at build time to override this public address. The web app can open an email draft. The Android app displays the address for manual use. Users can download a local ZIP with the description and up to three screenshots, then attach it and send it from their email app.
- Before public rollout, review the preview terms and privacy text, access policies, abuse controls, rate limits, deletion and backup workflows. Benchmark database and Realtime load against expected concurrency. The free tiers and this implementation have not been load-tested for large deployments.

## Web security and operations

- Under Devices and account, register each browser for encrypted text. Under Chat options → Encrypted text, compare every public key with its owner over a separate trusted channel. Enable it separately for each sending browser and conversation. It covers new text sent from that browser. Earlier messages, standard sends, attachments, calls, scheduled sends, metadata and reactions are outside this mode. Device keys stay in IndexedDB. Clearing site data discards them. A changed device list prevents new encrypted delivery until reverified. This mode has no key escrow or forward secrecy. Encrypted texts are excluded from server-side plaintext search.
- The outbox migrates previous pending rows to IndexedDB. Temporary errors back off and reuse the client ID. Signing out clears the local queue. Devices and account shows sessions and can invalidate all or all others. Account deletion requires a session under five minutes old, typed confirmation and an authenticated server check.
- Only grant moderation to independently verified staff by adding their profile UUID to `private.operators` as a database administrator. The report queue appears under Devices and account. It shows submitted reasons and offers review or a 24-hour direct-contact sending restriction. No staff role is assigned by default.
- Use `/healthz` to check the web process. The web service logs one-minute request, latency and error counters. The notification worker retries transient results by device. Check `private.push_jobs` and `cron.job_run_details` for backlog and failures. Hashed bundles use immutable caching. Edge caching and replica scaling depend on hosting configuration.
- On Windows, `powershell.exe -NoProfile -File scripts/backup-web.ps1` writes a DPAPI-protected logical app data snapshot under `%LOCALAPPDATA%\\Snapgram\\Backups`. It verifies recovery in isolated PGlite, then retains 14 days. The scheduled task requires this Windows account, checkout, dependencies, network and management credential. For isolated recovery run the same command with `-Archive <file> -RestoreTo <new-private-folder>`. Each restored table holds its original rows in the JSONB column `record`. Protect the recovery folder. Auth records, expiring bodies, browser secrets and object bytes require separate recovery arrangements. Enable provider backups before relying on point-in-time recovery or reaching the management API response limit.

## Render

1. In [Render](https://dashboard.render.com), open the Snapgram service on branch `main`. Go to **Environment → Environment Variables**. Set `VITE_SUPABASE_URL` to the project's HTTPS origin and `VITE_SUPABASE_PUBLISHABLE_KEY` to the publishable browser key from the same project. Use the exact names, without quotes or trailing paths. Keep local .env files out of Git.
2. Under **Settings → Build & Deploy**, use Node 24 and build command `npm ci --include=dev && npm run build`. For a web service, start with `npm start` and leave HOST and PORT to Render. For a static site, publish `dist`.
3. Choose **Save, rebuild, and deploy** when changing environment variables. [Vite embeds public settings at build time](https://vite.dev/guide/env-and-mode). Restarting an existing build keeps its old settings. Check the deployed commit in Render Events.

The "Email sign-in isn’t configured" message means the browser has no Supabase client. No OTP request has been made at that point. Check public build settings first. If Supabase accepts the request but sends a link, check both templates.

## Verification

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

With Chrome already installed, you can skip the Chromium download and set `$env:BROWSER_CHANNEL='chrome'` in PowerShell before running the browser suite.

The database test executes the migrations in an ephemeral PGlite database with simulated Supabase roles, auth schema and publication. It checks member and outsider access, sender spoofing, duplicate chats, unread state and profile visibility. Unit tests cover merging and attachment limits. Playwright runs a separate local preview server on port 4187 with empty settings, uses isolated chat fixtures and checks the real Auth SDK against simulated endpoints and runs axe on the welcome and chat views. These tests do not exercise hosted Google OAuth or WebSocket delivery.
