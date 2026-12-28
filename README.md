# Snapgram

A React + Vite messaging site with a responsive two-pane inbox, English and Hindi UI, keyboard navigation, and Supabase Google and email OTP authentication and direct messaging.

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

1. In the Supabase SQL editor, run the five files in [supabase/migrations](supabase/migrations) once in numeric order. The first creates tables, triggers, and direct-chat functions. The second adds indexes. The third restricts grants and enables [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). The fourth adds two tables to the existing [Realtime publication](https://supabase.com/docs/guides/realtime/postgres-changes). The fifth reserves Storage for later and creates no buckets. Complete the migrations before connecting clients.
2. Enable [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and [email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless). Include `{{ .Token }}` in both the Magic Link and Confirm signup email templates and set the OTP length to six digits. Add http://127.0.0.1:4173/ and your production origin to the redirect allowlist. Configure SMTP for delivery to users.
3. Copy `.env.example` to `.env.local`. Supply your project URL in `VITE_SUPABASE_URL` and its **public publishable key** in `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put database passwords, service-role keys or other secrets in a Vite variable. Vite embeds public variables at build time.
4. Restart Vite or rebuild the production site. With both values configured, continuing opens sign-in or registration. A saved valid session opens the inbox. Missing configuration blocks sign-in. A failed connected request shows an error.
5. Use two separate browser profiles with real test users you control. Sign up, complete confirmation if prompted, and sign in. In **Profile**, copy the Snapgram ID. Share it privately and use **New chat** in the other session to enter the ID. Check both directions without refreshing, then reload to check history. Check that repeating New chat for the same pair reopens the existing thread. Test sign-out and reconnect.

### Email OTP setup

For an existing project, use the [Supabase dashboard](https://supabase.com/dashboard) or run the local setup script with a short-lived scoped personal access token. Grant only **Auth config** and **Project settings** with **Read and write** on the selected project. Keep SUPABASE_ACCESS_TOKEN in the local process environment or the ignored .env.local file. Never prefix it with VITE_ or add it to deployment settings.

Run `node scripts/configure-email-otp.mjs` to inspect which fields differ. Adding `--apply` enables email sign-in, requires email confirmation, sets six digits, and replaces both confirmation and magic-link templates and subjects. This affects all clients of that project. It does not configure SMTP, send mail or change Google settings. Remove and revoke the token after setup.

### Data model and operational limits

- Profiles are visible to their owners and direct chat peers. No public user directory is exposed. Anyone signed in who knows another user's ID can initiate a direct chat. The server derives the caller from the session. The pair is unique, and only database functions can create memberships.
- Message reads and inserts require membership. Clients can supply only the chat ID and body. The database assigns sender, message ID and timestamp. Inbox rows are scoped to their owner. Each send updates the two inbox entries. The read marker checks the latest message ID before clearing unread state.
- The UI pages through 40 chats or 60 messages at a time using indexed cursors. It subscribes to changes for the user's inbox and inserts for the open chat. Search covers loaded pages. Supabase stores message bodies as text. There is **no end-to-end encryption**.
- Calls, group chats, media sharing, stickers, GIFs, phone login and delivery receipts are unavailable. Sticker and GIF preferences are stored only. Single emoji effects honor the emoji toggle and reduced motion.
- Support creates a local ZIP containing the description and up to three screenshots. Set the optional public `VITE_SUPPORT_EMAIL` to offer an email draft. The user attaches files and sends from their own email app. There is no ticket service.
- Before public rollout, review the preview terms and privacy text, access policies, abuse controls, rate limits, deletion and backup workflows. Benchmark database and Realtime load against expected concurrency. The free tiers and this implementation have not been load-tested for large deployments.

## Render

For a [Render web service](https://render.com/docs/web-services), select Node, use the repository root and choose a free instance if available. Set the Node version to 24. Set build command `npm ci --include=dev && npm run build` and start command `npm start`. Supply the public Vite variables before building, leave HOST unset, and use `/` for the health check. Render supplies PORT. Add the final site origin to Supabase Auth before testing sign-up.

For a static host, use the same build command and publish `dist/`. No server-side key or custom API server is required. Rebuild after changing public configuration.

## Verification

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

With Chrome already installed, you can skip the Chromium download and set `$env:BROWSER_CHANNEL='chrome'` in PowerShell before running the browser suite.

The database test executes the migrations in an ephemeral PGlite database with simulated Supabase roles, auth schema and publication. It checks member and outsider access, sender spoofing, duplicate chats, unread state and profile visibility. Unit tests cover merging and attachment limits. Playwright runs a separate local preview server on port 4187 with empty settings, uses isolated chat fixtures and checks sign-in and runs axe on the welcome and chat views. These tests do not exercise hosted Google OAuth or WebSocket delivery.
