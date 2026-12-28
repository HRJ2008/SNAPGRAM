# Snapgram

A React + Vite messaging site with a responsive two-pane inbox, English and Hindi UI, keyboard navigation, and optional Supabase email authentication and direct messaging.

## Run locally

Use Node 24 and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. No configuration is needed for the demo. To check the production build locally run

```sh
npm run build
npm start
```

The Express server serves only `dist/` and listens on `PORT` (default 4173). Set `HOST=127.0.0.1` to restrict the preview to your computer. The default bind address is `0.0.0.0`.

## Review the demo

1. Use the welcome page to try Hindi, contrast, animation preferences and Help. Press Escape to go back from a dialog.
2. Choose **Agree and continue**. Sample conversations illustrate the layout. New chat creates a local thread. Enter saves a message and Shift + Enter adds a line.
3. Search the loaded list by title or last message, or search the loaded history in a chat. Try the unread filter and change the profile.
4. **Settings → Exit demo** returns to the welcome page. **Settings → Reset local demo** replaces demo messages and the profile with fresh samples. Clearing browser site data removes all local settings, sessions and demo data.

The demo uses browser local storage. Anyone using the same browser profile can view it. No accounts are created and messages never reach another person. Storage is limited, and draft text only lasts until refresh. Demo content never migrates to Supabase. Sample text retains the language used when the demo was created.

## Connect Supabase

Use a separate, empty Supabase project for staging. This schema is independent of earlier applications in the repository history.

1. In the Supabase SQL editor, run the five files in [supabase/migrations](supabase/migrations) once in numeric order. The first creates tables, triggers, and direct-chat functions. The second adds indexes. The third restricts grants and enables [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). The fourth adds two tables to the existing [Realtime publication](https://supabase.com/docs/guides/realtime/postgres-changes). The fifth reserves Storage for later and creates no buckets. Complete the migrations before connecting clients.
2. Enable [email/password authentication](https://supabase.com/docs/guides/auth/passwords), keep email confirmation enabled, and configure the site URL and permitted redirect URLs for the exact origins used in testing and production. The confirmation redirect uses the current origin. Configure your own email delivery provider before high-volume registration.
3. Copy `.env.example` to `.env.local`. Supply your project URL in `VITE_SUPABASE_URL` and its **public publishable key** in `VITE_SUPABASE_PUBLISHABLE_KEY`. Never put database passwords, service-role keys or other secrets in a Vite variable. Vite embeds public variables at build time.
4. Restart Vite or rebuild the production site. With both values configured, continuing opens sign-in or registration. A saved valid session opens the inbox. Missing configuration enables the labeled demo. A failed connected request shows an error.
5. Use two separate browser profiles with real test users you control. Sign up, complete confirmation if prompted, and sign in. In **Profile**, copy the Snapgram ID. Share it privately and use **New chat** in the other session to enter the ID. Check both directions without refreshing, then reload to check history. Check that repeating New chat for the same pair reopens the existing thread. Test sign-out and reconnect.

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

The database test executes the migrations in an ephemeral PGlite database with simulated Supabase roles, auth schema and publication. It checks member and outsider access, sender spoofing, duplicate chats, unread state and profile visibility. Unit tests cover merging and attachment limits. Playwright runs a separate local demo server on port 4187 with empty settings, checks the main flows and runs axe on the welcome and chat views. These tests do not exercise hosted email or WebSocket delivery.
