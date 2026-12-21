const crypto = require('crypto');

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RECOVERY_TTL_MS = 15 * 60 * 1000;
const attempts = new Map();
const emailRateKey = crypto.randomBytes(32);

function hostedOrigins() {
  const raw = process.env.APP_ORIGINS || '';
  if (!raw.trim()) return [];
  const origins = raw.split(',').map(value => value.trim());
  try {
    for (const value of origins) {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.origin !== value || url.username || url.password || value.includes('*')) return [];
    }
    return origins;
  } catch {
    return [];
  }
}

function requestOrigin(req) {
  const host = (req.headers.host || '').toLowerCase();
  const port = process.env.PORT || '3000';
  const peer = req.socket.remoteAddress || '';
  if ((host === `localhost:${port}` || host === `127.0.0.1:${port}`) &&
      (peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1')) {
    return `http://${host}`;
  }
  if (req.socket.encrypted !== true && req.headers['x-forwarded-proto'] !== 'https') return null;
  return hostedOrigins().find(origin => new URL(origin).host === host) || null;
}

function configuration() {
  try {
    const url = new URL(process.env.SUPABASE_URL || '');
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
    const secret = process.env.SESSION_SECRET || '';
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname) ||
        url.port || url.pathname !== '/' || url.search || url.hash || url.username || url.password ||
        !key.startsWith('sb_publishable_') || Buffer.byteLength(secret) < 32) return null;
    return {
      url: url.origin,
      key,
      sessionKey: crypto.createHash('sha256').update(secret).digest(),
    };
  } catch {
    return null;
  }
}

function reply(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(JSON.stringify(data));
}

function cookieFlags(origin, maxAge) {
  return `HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${origin.startsWith('https:') ? '; Secure' : ''}`;
}

function cookieValue(req, name) {
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([A-Za-z0-9_.-]+)(?:;|$)`));
  return match && match[1];
}

function seal(value, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}

function unseal(value, key) {
  if (!value || value.length > 8192) return null;
  try {
    const [ivValue, tagValue, encryptedValue] = value.split('.');
    const iv = Buffer.from(ivValue, 'base64url');
    const tag = Buffer.from(tagValue, 'base64url');
    const encrypted = Buffer.from(encryptedValue, 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || !encrypted.length) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString());
  } catch {
    return null;
  }
}

function sessionCookie(session, config, origin) {
  const age = Math.max(0, Math.floor((session.cookieExpiresAt - Date.now()) / 1000));
  return `libra_session=${seal(session, config.sessionKey)}; ${cookieFlags(origin, age)}`;
}

function clearCookie(name, origin) {
  return `${name}=; ${cookieFlags(origin, 0)}`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = '';
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= 4096) body += chunk;
    });
    req.on('end', () => {
      if (size > 4096) return reject(new Error('Request body is too large.'));
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function limited(action, email, limit, peer) {
  const now = Date.now();
  for (const [key, value] of attempts) {
    if (value.until <= now) attempts.delete(key);
  }
  const account = email && crypto.createHmac('sha256', emailRateKey)
    .update(email.trim().toLowerCase()).digest('hex');
  for (const key of [`global:${action}`, `peer:${action}:${peer}`, ...(account ? [`account:${action}:${account}`] : [])]) {
    if (!attempts.has(key) && attempts.size >= MAX_ENTRIES) return true;
    let entry = attempts.get(key);
    if (!entry) {
      entry = { count: 0, until: now + WINDOW_MS };
      attempts.set(key, entry);
    }
    entry.count++;
    const ceiling = key.startsWith('account:') ? limit : 60;
    if (entry.count > ceiling) return true;
  }
  return false;
}

async function authRequest(config, endpoint, { method = 'POST', body, accessToken, query = '' } = {}) {
  const headers = { apikey: config.key, 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response;
  try {
    response = await fetch(`${config.url}/auth/v1/${endpoint}${query}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
  } catch {
    return { kind: 'network' };
  }
  let data = null;
  if (response.status !== 204) {
    try {
      data = await response.json();
    } catch {
      if (response.ok) return { kind: 'malformed' };
    }
  }
  return { kind: 'response', response, data };
}

// Rows are client-writable under RLS, so only a server-authenticated proof counts.
function otpProof(config, user) {
  return crypto.createHmac('sha256', config.sessionKey)
    .update(JSON.stringify(['libra-signup-otp-v1', user.id, emailOf(user)])).digest('hex');
}

async function otpRecord(config, user, accessToken, write = false) {
  try {
    const base = `${config.url}/rest/v1/libra_otp_verified`;
    const response = await fetch(write ? base : `${base}?user_id=eq.${encodeURIComponent(user.id)}&select=proof`, {
      method: write ? 'POST' : 'GET',
      headers: { apikey: config.key, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json',
        ...(write ? { Prefer: 'resolution=merge-duplicates,return=minimal' } : {}) },
      body: write ? JSON.stringify({ user_id: user.id, proof: otpProof(config, user) }) : undefined,
      signal: AbortSignal.timeout(10000), redirect: 'error',
    });
    if (!response.ok) return 'unavailable';
    if (write) return 'ok';
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length > 1) return 'unavailable';
    return rows.length && rows[0].proof === otpProof(config, user) ? 'ok' : 'missing';
  } catch { return 'unavailable'; }
}

async function beginEmailOtp(res, config, user, origin, recovery = false) {
  const sent = await authRequest(config, 'otp', { body: { email: user.email, create_user: false } });
  if (sent.kind !== 'response' || !sent.response.ok) return reply(res, 503, { error: 'Could not send the verification code.' });
  const pending = seal({ userId: user.id, email: user.email, origin, recovery, expiresAt: Date.now() + 600000 }, config.sessionKey);
  return reply(res, 200, { verificationRequired: true, email: user.email }, { 'Set-Cookie': [
    `libra_google_pending=${pending}; ${cookieFlags(origin, 600)}`, clearCookie('libra_oauth', origin),
  ] });
}

function confirmed(user) {
  return user && (typeof user.email_confirmed_at === 'string' || typeof user.confirmed_at === 'string');
}

function emailOf(user) {
  return typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
}

function profileOf(user) {
  const metadata = user.user_metadata || {};
  const name = typeof metadata.full_name === 'string' ? metadata.full_name :
    typeof metadata.name === 'string' ? metadata.name : '';
  return { name: name.trim().slice(0, 100) || emailOf(user).split('@')[0], email: user.email };
}

function tokenResponse(data) {
  return data && typeof data.access_token === 'string' && data.access_token.length > 0 &&
    typeof data.refresh_token === 'string' && data.refresh_token.length > 0 &&
    Number.isFinite(Number(data.expires_in)) && Number(data.expires_in) > 0 &&
    data.user && typeof data.user.id === 'string' && emailOf(data.user) ? data : null;
}

async function verifiedSession(config, data, origin, { expectedEmail, recovery = false, requiredProvider, otpCompleted = false } = {}) {
  const tokens = tokenResponse(data);
  if (!tokens) return { kind: 'invalid' };
  const result = await authRequest(config, 'user', { method: 'GET', accessToken: tokens.access_token });
  if (result.kind === 'network' || result.kind === 'malformed') return { kind: 'unavailable' };
  if (!result.response.ok) return { kind: result.response.status >= 500 ? 'unavailable' : 'invalid' };
  const user = result.data;
  if (!user || user.id !== tokens.user.id || emailOf(user) !== emailOf(tokens.user) ||
      (expectedEmail && emailOf(user) !== expectedEmail.trim().toLowerCase())) return { kind: 'invalid' };
  if (requiredProvider) {
    const providers = Array.isArray(user.app_metadata?.providers) ? user.app_metadata.providers : [];
    const hasIdentity = Array.isArray(user.identities) &&
      user.identities.some(identity => identity.provider === requiredProvider);
    if (!providers.includes(requiredProvider) && !hasIdentity) return { kind: 'invalid' };
  }
  if (!confirmed(user)) return { kind: 'unconfirmed' };
  if (!otpCompleted) {
    const gate = await otpRecord(config, user, tokens.access_token);
    if (gate !== 'ok') return { kind: gate, user };
  }
  const now = Date.now();
  return {
    kind: 'ok',
    user,
    session: {
      origin,
      userId: user.id,
      email: user.email,
      name: profileOf(user).name,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      accessExpiresAt: now + Math.min(Number(tokens.expires_in), 86400) * 1000,
      cookieExpiresAt: now + SESSION_TTL_MS,
      recoveryUntil: recovery ? now + RECOVERY_TTL_MS : 0,
    },
  };
}

async function refreshSession(config, session, origin) {
  const result = await authRequest(config, 'token?grant_type=refresh_token', {
    body: { refresh_token: session.refreshToken },
  });
  if (result.kind !== 'response') return { kind: 'unavailable' };
  if (!result.response.ok) return { kind: result.response.status >= 500 ? 'unavailable' : 'invalid' };
  return verifiedSession(config, result.data, origin, { recovery: session.recoveryUntil > Date.now() });
}

async function loadSession(req, res, config, origin) {
  const session = unseal(cookieValue(req, 'libra_session'), config.sessionKey);
  if (!session || session.origin !== origin || session.cookieExpiresAt <= Date.now() ||
      typeof session.userId !== 'string' || typeof session.refreshToken !== 'string') return { kind: 'none' };

  if (session.accessExpiresAt <= Date.now() + 60000) {
    const refreshed = await refreshSession(config, session, origin);
    if (refreshed.kind === 'ok') {
      sessionCookieHeader(res, refreshed.session, config, origin);
      return refreshed;
    }
    return refreshed;
  }

  const result = await authRequest(config, 'user', { method: 'GET', accessToken: session.accessToken });
  if (result.kind === 'network' || result.kind === 'malformed') return { kind: 'unavailable' };
  if (result.response.ok) {
    const user = result.data;
    if (user?.id === session.userId && emailOf(user) === session.email.toLowerCase() && confirmed(user)) {
      const gate = await otpRecord(config, user, session.accessToken);
      if (gate !== 'ok') return { kind: gate };
      session.name = profileOf(user).name;
      return { kind: 'ok', session, user };
    }
    return { kind: 'none' };
  }
  if (result.response.status >= 500) return { kind: 'unavailable' };
  const refreshed = await refreshSession(config, session, origin);
  if (refreshed.kind === 'ok') sessionCookieHeader(res, refreshed.session, config, origin);
  return refreshed;
}

function sessionCookieHeader(res, session, config, origin) {
  res.setHeader('Set-Cookie', sessionCookie(session, config, origin));
}

function oauthCookie(req, config, name, origin) {
  const value = unseal(cookieValue(req, name), config.sessionKey);
  return value && value.origin === origin && value.expiresAt > Date.now() ? value : null;
}

function requestRejected(req, res, origin) {
  if (!origin || req.headers.origin !== origin ||
      !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    reply(res, 403, { error: 'Request rejected.' });
    return true;
  }
  return false;
}

async function handleAuth(req, res, pathname) {
  const origin = requestOrigin(req);
  if (pathname === '/api/auth/status' && req.method === 'GET') {
    const config = configuration();
    if (!config || !origin) return reply(res, 200, { configured: false, authenticated: false, profile: null });
    const session = await loadSession(req, res, config, origin);
    if (session.kind === 'unavailable') return reply(res, 503, { error: 'Authentication service is unavailable.' });
    if (session.kind !== 'ok') {
      if (cookieValue(req, 'libra_session')) res.setHeader('Set-Cookie', clearCookie('libra_session', origin));
      return reply(res, 200, { configured: true, authenticated: false, profile: null });
    }
    return reply(res, 200, { configured: true, authenticated: true, profile: profileOf(session.user) });
  }

  if (pathname === '/api/auth/google/start' && req.method === 'GET') {
    const config = configuration();
    if (!config || !origin) return reply(res, 503, { error: 'Authentication is not configured.' });
    if (limited('google:start', '', 8, req.socket.remoteAddress || 'unknown')) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const state = seal({ verifier, origin, expiresAt: Date.now() + 10 * 60 * 1000 }, config.sessionKey);
    const redirectTo = `${origin}/auth.html?oauth=callback`;
    const authorize = new URL(`${config.url}/auth/v1/authorize`);
    authorize.searchParams.set('provider', 'google');
    authorize.searchParams.set('redirect_to', redirectTo);
    authorize.searchParams.set('code_challenge', challenge);
    authorize.searchParams.set('code_challenge_method', 's256');
    authorize.searchParams.set('apikey', config.key);
    res.writeHead(302, {
      Location: authorize.toString(),
      'Cache-Control': 'no-store',
      'Set-Cookie': `libra_oauth=${state}; ${cookieFlags(origin, 600)}`,
    });
    return res.end();
  }

  const routes = new Set([
    '/api/auth/signup',
    '/api/auth/signup/resend',
    '/api/auth/signup/verify',
    '/api/auth/password/login',
    '/api/auth/password/forgot',
    '/api/auth/password/recovery',
    '/api/auth/password/update',
    '/api/auth/google/callback',
    '/api/auth/google/verify',
    '/api/auth/google/resend',
    '/api/auth/logout',
  ]);
  if (!routes.has(pathname)) return false;
  if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed.' }, { Allow: 'POST' });
  if (requestRejected(req, res, origin)) return;
  const config = configuration();
  if (!config) return reply(res, 503, { error: 'Authentication is not configured.' });

  if (pathname === '/api/auth/logout') {
    const headers = { 'Set-Cookie': clearCookie('libra_session', origin) };
    const loaded = await loadSession(req, res, config, origin);
    if (loaded.kind === 'unavailable') {
      return reply(res, 502, { error: 'Could not contact Supabase. The local session was cleared.' }, headers);
    }
    if (loaded.kind === 'ok') {
      const result = await authRequest(config, 'logout?scope=local', { accessToken: loaded.session.accessToken });
      if (result.kind !== 'response' || (!result.response.ok && result.response.status !== 401)) {
        return reply(res, 502, { error: 'Could not revoke the Supabase session. The local session was cleared.' }, headers);
      }
    }
    return reply(res, 200, { ok: true }, headers);
  }

  let data;
  try {
    data = await readBody(req);
  } catch {
    return reply(res, 400, { error: 'Invalid request.' });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return reply(res, 400, { error: 'Invalid request.' });

  const pendingRate = pathname === '/api/auth/google/verify' || pathname === '/api/auth/google/resend' ?
    oauthCookie(req, config, 'libra_google_pending', origin) : null;
  const email = pendingRate?.email || (typeof data.email === 'string' ? data.email.trim() : '');
  const rateAction = pathname.split('/').slice(3).join(':');
  const peer = req.socket.remoteAddress || 'unknown';
  const accountLimit = pathname.endsWith('/verify') || pathname.endsWith('/resend') ? 10 : 8;
  if (limited(rateAction, validEmail(email) ? email : '', accountLimit, peer)) {
    return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
  }

  if (pathname === '/api/auth/signup') {
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!validEmail(email) || !name || name.length > 100 ||
        typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 128) {
      return reply(res, 400, { error: 'Enter a valid name, email, and password (at least 8 characters).' });
    }
    const result = await authRequest(config, 'signup', {
      body: { email, password: data.password, data: { full_name: name } },
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Could not start email verification.' });
    if (result.response.status === 429) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!result.response.ok) return reply(res, result.response.status >= 500 ? 502 : 400, {
      error: 'Could not start email verification. Check the details and try again.',
    });
    if (result.data?.access_token || result.data?.refresh_token) {
      return reply(res, 503, { error: 'Supabase must require email confirmation before signup.' });
    }
    return reply(res, 200, { ok: true, verificationRequired: true });
  }

  if (pathname === '/api/auth/signup/resend') {
    if (!validEmail(email)) return reply(res, 400, { error: 'Enter a valid email address.' });
    const result = await authRequest(config, 'resend', { body: { email, type: 'signup' } });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Could not resend the verification code.' });
    if (result.response.status === 429) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!result.response.ok && result.response.status >= 500) return reply(res, 502, { error: 'Could not resend the verification code.' });
    return reply(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/signup/verify') {
    if (!validEmail(email) || typeof data.code !== 'string' || !/^\d{6,10}$/.test(data.code)) {
      return reply(res, 400, { error: 'Enter a valid email and the code from your email.' });
    }
    const result = await authRequest(config, 'verify', {
      body: { email, token: data.code, type: 'signup' },
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Could not verify the code.' });
    if (result.response.status === 429) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!result.response.ok) return reply(res, 400, { error: 'Code is invalid or expired.' });
    const checked = await verifiedSession(config, result.data, origin, { expectedEmail: email, otpCompleted: true });
    if (checked.kind === 'unavailable') return reply(res, 502, { error: 'Could not verify the account with Supabase.' });
    if (checked.kind !== 'ok') return reply(res, 400, { error: 'Code is invalid or expired.' });
    if (await otpRecord(config, checked.user, checked.session.accessToken, true) !== 'ok') return reply(res, 503, { error: 'Verification storage is unavailable.' });
    return reply(res, 200, { ok: true, profile: profileOf(checked.user) }, {
      'Set-Cookie': sessionCookie(checked.session, config, origin),
    });
  }

  if (pathname === '/api/auth/password/login') {
    if (!validEmail(email) || typeof data.password !== 'string' || data.password.length > 128) {
      return reply(res, 400, { error: 'Enter a valid email and password.' });
    }
    const result = await authRequest(config, 'token?grant_type=password', {
      body: { email, password: data.password },
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Email sign-in is unavailable. Please try again.' });
    if (result.response.status === 429) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!result.response.ok) return reply(res, 401, { error: 'Email or password is incorrect, or the email is not verified.' });
    const checked = await verifiedSession(config, result.data, origin, { expectedEmail: email });
    if (checked.kind === 'unavailable') return reply(res, 502, { error: 'Could not verify the account with Supabase.' });
    if (checked.kind === 'missing') return beginEmailOtp(res, config, checked.user, origin);
    if (checked.kind !== 'ok') return reply(res, 401, { error: 'Email or password is incorrect, or the email is not verified.' });
    return reply(res, 200, { ok: true, profile: profileOf(checked.user) }, {
      'Set-Cookie': sessionCookie(checked.session, config, origin),
    });
  }

  if (pathname === '/api/auth/password/forgot') {
    if (!validEmail(email)) return reply(res, 400, { error: 'Enter a valid email address.' });
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const redirectTo = `${origin}/auth.html?recovery=1`;
    const result = await authRequest(config, `recover`, {
      body: { email, code_challenge: challenge, code_challenge_method: 's256' },
      query: `?redirect_to=${encodeURIComponent(redirectTo)}`,
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Password reset is unavailable. Please try again.' });
    if (result.response.status === 429) return reply(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!result.response.ok && result.response.status >= 500) return reply(res, 502, { error: 'Password reset is unavailable. Please try again.' });
    const recovery = seal({ verifier, origin, expiresAt: Date.now() + 30 * 60 * 1000 }, config.sessionKey);
    return reply(res, 200, { ok: true }, {
      'Set-Cookie': `libra_recovery=${recovery}; ${cookieFlags(origin, 1800)}`,
    });
  }

  if (pathname === '/api/auth/password/recovery') {
    const recovery = oauthCookie(req, config, 'libra_recovery', origin);
    if (!recovery || typeof data.code !== 'string' || data.code.length < 1 || data.code.length > 2048) {
      return reply(res, 400, { error: 'This password reset link is invalid or expired. Request a new one.' }, {
        'Set-Cookie': clearCookie('libra_recovery', origin),
      });
    }
    const result = await authRequest(config, 'token?grant_type=pkce', {
      body: { auth_code: data.code, code_verifier: recovery.verifier },
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Password reset service is unavailable.' });
    if (!result.response.ok) {
      return reply(res, 400, { error: 'This password reset link is invalid or expired. Request a new one.' }, {
        'Set-Cookie': clearCookie('libra_recovery', origin),
      });
    }
    const checked = await verifiedSession(config, result.data, origin, { recovery: true });
    if (checked.kind === 'unavailable') return reply(res, 502, { error: 'Authentication service is unavailable.' });
    if (checked.kind === 'missing') return beginEmailOtp(res, config, checked.user, origin, true);
    if (checked.kind !== 'ok') return reply(res, 400, { error: 'This password reset link is invalid or expired. Request a new one.' }, {
      'Set-Cookie': clearCookie('libra_recovery', origin),
    });
    return reply(res, 200, { ok: true }, {
      'Set-Cookie': [
        sessionCookie(checked.session, config, origin),
        clearCookie('libra_recovery', origin),
      ],
    });
  }

  if (pathname === '/api/auth/password/update') {
    if (typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 128) {
      return reply(res, 400, { error: 'Choose a password with at least 8 characters.' });
    }
    const loaded = await loadSession(req, res, config, origin);
    if (loaded.kind === 'unavailable') return reply(res, 503, { error: 'Authentication service is unavailable.' });
    if (loaded.kind !== 'ok' || loaded.session.recoveryUntil <= Date.now()) {
      return reply(res, 403, { error: 'Use a valid password reset link before changing your password.' });
    }
    const result = await authRequest(config, 'user', {
      method: 'PUT',
      accessToken: loaded.session.accessToken,
      body: { password: data.password },
    });
    if (result.kind !== 'response' || !result.response.ok) {
      return reply(res, result.response?.status === 429 ? 429 : 502, { error: 'Could not update the password. Please try again.' });
    }
    loaded.session.recoveryUntil = 0;
    return reply(res, 200, { ok: true }, {
      'Set-Cookie': sessionCookie(loaded.session, config, origin),
    });
  }

  if (pathname === '/api/auth/google/verify' || pathname === '/api/auth/google/resend') {
    const pending = oauthCookie(req, config, 'libra_google_pending', origin);
    if (!pending || typeof pending.userId !== 'string' || !validEmail(pending.email))
      return reply(res, 400, { error: 'Google verification expired. Please sign in again.' });
    if (pathname.endsWith('/resend')) {
      const sent = await authRequest(config, 'otp', { body: { email: pending.email, create_user: false } });
      if (sent.kind !== 'response' || !sent.response.ok) return reply(res, 503, { error: 'Could not send the verification code.' });
      return reply(res, 200, { ok: true });
    }
    if (typeof data.code !== 'string' || !/^\d{6,10}$/.test(data.code)) return reply(res, 400, { error: 'Enter the code from your email.' });
    const result = await authRequest(config, 'verify', { body: { email: pending.email, token: data.code, type: 'email' } });
    if (result.kind !== 'response') return reply(res, 503, { error: 'Verification service is unavailable.' });
    if (!result.response.ok) return reply(res, 400, { error: 'Code is invalid or expired.' });
    const checked = await verifiedSession(config, result.data, origin, { expectedEmail: pending.email, otpCompleted: true, recovery: pending.recovery === true });
    if (checked.kind !== 'ok' || checked.user.id !== pending.userId) return reply(res, 400, { error: 'Code is invalid or expired.' });
    if (await otpRecord(config, checked.user, checked.session.accessToken, true) !== 'ok') return reply(res, 503, { error: 'Verification storage is unavailable.' });
    return reply(res, 200, { ok: true, profile: profileOf(checked.user), recovery: pending.recovery === true }, { 'Set-Cookie': [
      sessionCookie(checked.session, config, origin), clearCookie('libra_google_pending', origin),
    ] });
  }

  if (pathname === '/api/auth/google/callback') {
    const oauth = oauthCookie(req, config, 'libra_oauth', origin);
    if (!oauth || typeof data.code !== 'string' || data.code.length < 1 || data.code.length > 2048) {
      return reply(res, 400, { error: 'Google sign-in was not completed. Please try again.' }, {
        'Set-Cookie': clearCookie('libra_oauth', origin),
      });
    }
    const result = await authRequest(config, 'token?grant_type=pkce', {
      body: { auth_code: data.code, code_verifier: oauth.verifier },
    });
    if (result.kind !== 'response') return reply(res, 502, { error: 'Google sign-in is unavailable. Please try again.' });
    if (!result.response.ok) {
      return reply(res, 401, { error: 'Google sign-in was not completed. Please try again.' }, {
        'Set-Cookie': clearCookie('libra_oauth', origin),
      });
    }
    const checked = await verifiedSession(config, result.data, origin, { requiredProvider: 'google' });
    if (checked.kind === 'unavailable') return reply(res, 502, { error: 'Could not verify the Google account with Supabase.' });
    if (checked.kind === 'missing') return beginEmailOtp(res, config, checked.user, origin);
    if (checked.kind !== 'ok') {
      return reply(res, 401, { error: 'Google did not provide a verified email address.' }, {
        'Set-Cookie': clearCookie('libra_oauth', origin),
      });
    }
    return reply(res, 200, { ok: true, profile: profileOf(checked.user) }, {
      'Set-Cookie': [
        sessionCookie(checked.session, config, origin),
        clearCookie('libra_oauth', origin),
      ],
    });
  }
}

module.exports = { handleAuth };
