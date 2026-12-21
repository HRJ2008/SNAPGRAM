# Libra authentication setup

Libra delegates identity, OTP delivery and verification, password checks, and OAuth linking to Supabase Auth. A separate server-signed record proves that Libra observed a successful email OTP for the Supabase user ID and email. Google email confirmation alone does not establish this proof. Every Libra session checks the record; missing or unavailable storage fails closed.

The app uses only the Supabase publishable key. It does not need a Supabase service-role/secret key, Google client secret, or Google password. Google credentials belong only in the Supabase Auth provider settings.

## Required application environment

Set these variables in the process environment or deployment secret manager; do not commit them or place them in browser code:

- `SUPABASE_URL`: the exact HTTPS project URL, such as `https://<project-ref>.supabase.co`.
- `SUPABASE_PUBLISHABLE_KEY`: that project's `sb_publishable_...` key.
- `SESSION_SECRET`: a private random value of at least 32 bytes. Keep it stable across restarts and all app instances; changing it invalidates existing cookies and OTP proofs, requiring users to verify again. Store it as a secret, never log or print it.
- `APP_ORIGINS`: required for hosting; comma-separated canonical HTTPS origins controlled by you, e.g. `https://library.example.com`. No paths, trailing slashes, wildcards, or credentials. Every entry must be valid. The request `Host` must match an entry.
- `PORT`: supplied by the hosting platform; local default is `3000`.

All Supabase values and the session secret are validated at runtime. Missing or invalid configuration disables auth and responds with an error; no mock or fallback authentication is enabled. For local development, the server accepts only loopback requests at `http://localhost:<PORT>` or `http://127.0.0.1:<PORT>`. Hosted requests require an allowed origin and HTTPS indicated by the trusted TLS-terminating proxy. Do not expose the app directly to untrusted clients if the proxy supplies `X-Forwarded-Proto`.

## Supabase project configuration

1. In **Authentication → Providers → Email**, enable email/password auth and require email confirmation. Do not enable email auto-confirmation. The server rejects a signup response that already contains a session.
2. Configure both the **Signup** and **Magic Link** email templates to deliver the actual one-time code with `{{ .Token }}`. Signup uses the signup code; Google users and existing accounts without a Libra proof use an email OTP from the Magic Link template. Keep the token numeric (6–10 digits) and configure expiry, provider limits, and production SMTP. Do not substitute a link for the code.
3. Configure the **Password recovery** email template to use Supabase's normal confirmation link. The app requests recovery with a PKCE challenge and redirects to `/auth.html?recovery=1`; configure that destination in **Authentication → URL Configuration → Redirect URLs** for each deployment origin. The user must open the reset link in the same browser that requested it so its short-lived PKCE verifier cookie is available.
4. In the same Redirect URLs list, allow the OAuth callback `https://<your-app-host>/auth.html?oauth=callback`. Add the equivalent local `http://localhost:3000/auth.html?oauth=callback` only for local testing.
5. In **Authentication → Providers → Google**, enable Google using your existing OAuth client. In Google Cloud, the authorized redirect URI must be the Supabase callback shown by the project, normally `https://<project-ref>.supabase.co/auth/v1/callback`. Google authentication is the Supabase-hosted OAuth redirect with PKCE; Libra never handles Google credentials.
6. Supabase Auth owns identity linking. Libra does not merge accounts by comparing submitted emails. Google users without a valid Libra proof must complete a separate email OTP; returning users with a valid proof can sign in directly. Existing accounts also need one OTP because earlier confirmations cannot prove the separate requirement.
7. An authorized project owner must review and run [the migration](migrations/001_signup_otp.sql) in the Supabase SQL editor. It creates an RLS-protected table accessible with each user's authenticated token; the server signs proofs, so a client-writable row alone is not evidence of verification. The migration has not been applied. Keep the table in the Data API exposed schema and keep RLS enabled. No service-role key is needed. If the table or API is unavailable, authentication fails closed. If a code is consumed while storage is unavailable, retry by signing in or using the reset link and requesting a fresh email OTP.

See the Supabase guides for [email/password auth](https://supabase.com/docs/guides/auth/passwords), [password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail), [Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), and [auth redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## Hosting and operational notes

Use a supported Node.js 20+ runtime, build with `npm ci`, and start with `npm start`. On Render, set the environment values in the service's Environment settings, keep the service behind Render's HTTPS proxy, and restrict direct access to the application port. Configure `APP_ORIGINS` to the exact public origin and the Supabase redirect allowlist to the corresponding callback/recovery URLs.

The session is an AES-256-GCM encrypted, HttpOnly cookie containing Supabase access/refresh tokens. The browser cannot read its contents. It is bound to the configured app origin, uses `SameSite=Lax` and `Secure` on HTTPS, is refreshed through Supabase, and has a 30-day maximum cookie lifetime. Keeping `SESSION_SECRET` stable allows sessions to survive app restarts and instances; a logout also asks Supabase to revoke the current session. Treat the secret as high-impact: rotating it signs out users.

Request limits are in process memory (60 requests per action and socket peer per 15 minutes; per-account limits are 8 for signup/login/recovery and 10 for signup-code verification/resend). Those abuse counters reset on restart and are not shared across instances. Supabase's own Auth limits also apply. This implementation has no shared distributed abuse-limit store; review capacity and abuse controls before scaling.

## Verification and limitations

Run `npm test` for local tests using mocked Supabase responses and a local fixture store. They cover OTP signup, first-time and returning Google users, invalid, expired and replayed codes, proof failures, password login and recovery, origin/cookie checks, rate limits, and restart persistence. They do not send email or contact a real Supabase project.

Live provider behavior, SMTP delivery, project redirect allowlists, Google consent, Supabase's production identity-link policy, and the hosting proxy have **not** been exercised. Before production use, an authorized project owner must test a new signup (correct, invalid, and expired codes), existing-user password login, reset link completion, Google sign-in with verified and unverified identities, logout, and restart/redeployment using a test account. The application environment and Supabase project have not been configured or changed here.
