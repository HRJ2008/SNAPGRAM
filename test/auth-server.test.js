const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');

const originalFetch = global.fetch;
process.env.SUPABASE_URL = 'https://fixture.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture';
process.env.SESSION_SECRET = 'fixture-session-secret-that-is-not-a-credential';
process.env.APP_ORIGINS = 'https://libra.example,https://another.example';
process.env.PORT = '3000';

const { handleAuth } = require('../auth-server');
const calls = [];
const tokens = new Map();
const codeChallenges = new Map();
const recoveryEmails = new Map();
const passwords = new Map();

function result(status, data = {}) {
  return { status, ok: status >= 200 && status < 300, json: async () => data };
}

function issueTokens(email, { provider = 'email', additionalProviders = [], userId, emailConfirmed = true } = {}) {
  const providers = [provider, ...additionalProviders];
  const user = {
    id: userId || `user-${email}`,
    email,
    email_confirmed_at: emailConfirmed ? '2026-01-01T00:00:00Z' : null,
    confirmed_at: emailConfirmed ? '2026-01-01T00:00:00Z' : null,
    user_metadata: { full_name: 'Fixture User' },
    app_metadata: { providers },
    identities: providers.map(identityProvider => ({ provider: identityProvider })),
  };
  const accessToken = `access-${email}-${Math.random()}`;
  const data = { access_token: accessToken, refresh_token: `refresh-${email}`, expires_in: 3600, user };
  tokens.set(accessToken, user);
  return data;
}

global.fetch = async (url, options) => {
  const parsed = new URL(url);
  const body = options.body ? JSON.parse(options.body) : {};
  calls.push({ url: parsed.toString(), options, body });

  if (parsed.pathname.endsWith('/signup')) {
    if (body.email === 'autoconfirm@example.test') return result(200, issueTokens(body.email));
    return result(200, { id: `user-${body.email}`, email: body.email });
  }
  if (parsed.pathname.endsWith('/resend')) return result(200);
  if (parsed.pathname.endsWith('/verify')) {
    if (body.token === '000000') return result(400);
    if (body.token === '999999') return result(200, issueTokens(body.email, { emailConfirmed: false }));
    if (body.token === '888888') return result(200, issueTokens('someoneelse@example.test'));
    return result(200, issueTokens(body.email));
  }
  if (parsed.pathname.endsWith('/recover')) {
    recoveryEmails.set(body.email, body.code_challenge);
    return result(200);
  }
  if (parsed.pathname.endsWith('/token') && parsed.searchParams.get('grant_type') === 'password') {
    passwords.set(body.email, body.password);
    return result(200, issueTokens(body.email, { emailConfirmed: body.password !== 'unverified' }));
  }
  if (parsed.pathname.endsWith('/token') && parsed.searchParams.get('grant_type') === 'pkce') {
    const expected = codeChallenges.get(body.auth_code) || recoveryEmails.get('recovery@example.test');
    const actual = require('node:crypto').createHash('sha256').update(body.code_verifier).digest('base64url');
    if (!expected || expected !== actual) return result(400);
    if (body.auth_code === 'recovery-code') return result(200, issueTokens('recovery@example.test'));
    if (body.auth_code === 'unlinked-google-code') return result(200, issueTokens('unlinked@example.test'));
    if (body.auth_code === 'unverified-google-code') return result(200, issueTokens('unverified-google@example.test', { provider: 'google', emailConfirmed: false }));
    if (body.auth_code === 'linked-google-code') return result(200, issueTokens('signup@example.test', {
      provider: 'google',
      additionalProviders: ['email'],
      userId: 'user-signup@example.test',
    }));
    return result(200, issueTokens('google@example.test', { provider: 'google' }));
  }
  if (parsed.pathname.endsWith('/token') && parsed.searchParams.get('grant_type') === 'refresh_token') {
    return result(200, issueTokens('signup@example.test'));
  }
  if (parsed.pathname.endsWith('/user') && options.method === 'GET') {
    const accessToken = (options.headers.Authorization || '').replace(/^Bearer /, '');
    const user = tokens.get(accessToken);
    return user ? result(200, user) : result(401);
  }
  if (parsed.pathname.endsWith('/user') && options.method === 'PUT') return result(200, {});
  if (parsed.pathname.endsWith('/logout')) return result(204);
  throw new Error(`Unexpected mocked Supabase route ${parsed.pathname}`);
};

after(() => {
  for (const name of ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SESSION_SECRET', 'APP_ORIGINS', 'PORT']) {
    delete process.env[name];
  }
  global.fetch = originalFetch;
});

async function call(pathname, { host = 'libra.example', origin = 'https://libra.example', proto = 'https',
  peer = '10.0.0.1', method = 'POST', body = {}, cookie = '', extra = {} } = {}) {
  const req = Readable.from(method === 'POST' ? [JSON.stringify(body)] : []);
  req.method = method;
  req.headers = { host, origin, 'x-forwarded-proto': proto, 'content-type': 'application/json', cookie, ...extra };
  req.socket = { remoteAddress: peer };
  let status;
  let headers = {};
  let data;
  const res = {
    setHeader(name, value) { headers[name] = value; },
    writeHead(code, value = {}) { status = code; headers = { ...headers, ...value }; },
    end(value) {
      if (value) {
        try { data = JSON.parse(value); } catch { data = value; }
      }
    },
  };
  await handleAuth(req, res, pathname);
  return { status, headers, data };
}

function sessionCookie(response) {
  const values = Array.isArray(response.headers['Set-Cookie']) ?
    response.headers['Set-Cookie'] : [response.headers['Set-Cookie']];
  const value = values.find(cookie => cookie?.startsWith('libra_session='));
  return value && value.split(';')[0];
}

test('signup requests an actual Supabase signup OTP and verifies only type=signup', async () => {
  const signup = await call('/api/auth/signup', {
    body: { name: 'New Reader', email: 'signup@example.test', password: 'a-strong-password' },
  });
  assert.equal(signup.status, 200);
  assert.deepEqual(signup.data, { ok: true, verificationRequired: true });
  const signupCall = calls.findLast(entry => entry.url.endsWith('/auth/v1/signup'));
  assert.equal(signupCall.body.email, 'signup@example.test');
  assert.equal(signupCall.body.password, 'a-strong-password');
  assert.deepEqual(signupCall.body.data, { full_name: 'New Reader' });
  assert.equal(signupCall.options.headers.Authorization, undefined);

  let verify = await call('/api/auth/signup/verify', {
    body: { email: 'signup@example.test', code: '000000' },
  });
  assert.equal(verify.status, 400);
  assert.equal(verify.headers['Set-Cookie'], undefined);
  verify = await call('/api/auth/signup/verify', {
    body: { email: 'signup@example.test', code: '123456' },
  });
  assert.equal(verify.status, 200);
  const verifyCall = calls.findLast(entry => entry.url.endsWith('/auth/v1/verify'));
  assert.deepEqual(verifyCall.body, { email: 'signup@example.test', token: '123456', type: 'signup' });
  assert.equal(verify.data.profile.email, 'signup@example.test');
  const cookie = sessionCookie(verify);
  assert.match(verify.headers['Set-Cookie'], /HttpOnly; SameSite=Lax/);
  assert.match(verify.headers['Set-Cookie'], /; Secure/);
  assert(!verify.headers['Set-Cookie'].includes('access-signup'));
  const status = await call('/api/auth/status', { method: 'GET', cookie });
  assert.equal(status.data.authenticated, true);
});

test('does not issue sessions for auto-confirmed signup or unverified identities', async () => {
  let response = await call('/api/auth/signup', {
    body: { name: 'Auto', email: 'autoconfirm@example.test', password: 'a-strong-password' },
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers['Set-Cookie'], undefined);
  response = await call('/api/auth/signup/verify', {
    body: { email: 'signup@example.test', code: '999999' },
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers['Set-Cookie'], undefined);
  response = await call('/api/auth/signup/verify', {
    body: { email: 'signup@example.test', code: '888888' },
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers['Set-Cookie'], undefined);
});

test('password login checks the durable Supabase user and email confirmation', async () => {
  let response = await call('/api/auth/password/login', {
    body: { email: 'returning@example.test', password: 'correct-password' },
  });
  assert.equal(response.status, 200);
  assert.equal(response.data.profile.email, 'returning@example.test');
  assert.equal(calls.findLast(entry => entry.url.includes('grant_type=password')).body.password, 'correct-password');

  response = await call('/api/auth/password/login', {
    body: { email: 'unverified@example.test', password: 'unverified' },
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers['Set-Cookie'], undefined);
});

test('Google uses Supabase hosted OAuth with PKCE and requires its verified provider identity', async () => {
  let start = await call('/api/auth/google/start', { method: 'GET' });
  assert.equal(start.status, 302);
  const authorize = new URL(start.headers.Location);
  assert.equal(authorize.searchParams.get('provider'), 'google');
  assert.equal(authorize.searchParams.get('redirect_to'), 'https://libra.example/auth.html?oauth=callback');
  assert.equal(authorize.searchParams.get('code_challenge_method'), 's256');
  assert.equal(authorize.searchParams.get('apikey'), 'sb_publishable_fixture');
  codeChallenges.set('google-code', authorize.searchParams.get('code_challenge'));
  const oauthCookie = start.headers['Set-Cookie'].split(';')[0];

  let callback = await call('/api/auth/google/callback', {
    body: { code: 'google-code' },
    cookie: oauthCookie,
  });
  assert.equal(callback.status, 200);
  assert.equal(callback.data.profile.email, 'google@example.test');
  assert(sessionCookie(callback));
  assert(!JSON.stringify(callback.data).includes('access-'));

  callback = await call('/api/auth/google/callback', {
    body: { code: 'google-code' },
  });
  assert.equal(callback.status, 400);
  assert.equal(callback.headers['Set-Cookie'], 'libra_oauth=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Secure');

  start = await call('/api/auth/google/start', { method: 'GET' });
  const unlinkedUrl = new URL(start.headers.Location);
  codeChallenges.set('unlinked-google-code', unlinkedUrl.searchParams.get('code_challenge'));
  callback = await call('/api/auth/google/callback', {
    body: { code: 'unlinked-google-code' },
    cookie: start.headers['Set-Cookie'].split(';')[0],
  });
  assert.equal(callback.status, 401);
  assert.equal(sessionCookie(callback), undefined);

  start = await call('/api/auth/google/start', { method: 'GET' });
  const linkedUrl = new URL(start.headers.Location);
  codeChallenges.set('linked-google-code', linkedUrl.searchParams.get('code_challenge'));
  callback = await call('/api/auth/google/callback', {
    body: { code: 'linked-google-code' },
    cookie: start.headers['Set-Cookie'].split(';')[0],
  });
  assert.equal(callback.status, 200);
  assert.equal(callback.data.profile.email, 'signup@example.test');

  start = await call('/api/auth/google/start', { method: 'GET' });
  const unverifiedUrl = new URL(start.headers.Location);
  codeChallenges.set('unverified-google-code', unverifiedUrl.searchParams.get('code_challenge'));
  callback = await call('/api/auth/google/callback', {
    body: { code: 'unverified-google-code' },
    cookie: start.headers['Set-Cookie'].split(';')[0],
  });
  assert.equal(callback.status, 401);
  assert.equal(sessionCookie(callback), undefined);
});

test('password recovery requires a Supabase PKCE code and one-time server-granted reset session', async () => {
  const requested = await call('/api/auth/password/forgot', {
    body: { email: 'recovery@example.test' },
  });
  assert.equal(requested.status, 200);
  const recoveryRequest = calls.findLast(entry => entry.url.includes('/auth/v1/recover'));
  assert.equal(new URL(recoveryRequest.url).searchParams.get('redirect_to'), 'https://libra.example/auth.html?recovery=1');
  assert.equal(recoveryRequest.body.code_challenge_method, 's256');
  assert.deepEqual(requested.data, { ok: true });
  const recoveryCookie = requested.headers['Set-Cookie'].split(';')[0];
  const recovery = await call('/api/auth/password/recovery', {
    body: { code: 'recovery-code' },
    cookie: recoveryCookie,
  });
  assert.equal(recovery.status, 200);
  const session = sessionCookie(recovery);
  assert(session);
  assert.equal(await call('/api/auth/password/update', {
    body: { password: 'new-secure-password' },
  }).then(response => response.status), 403);

  let update = await call('/api/auth/password/update', {
    body: { password: 'new-secure-password' },
    cookie: session,
  });
  assert.equal(update.status, 200);
  assert.equal(calls.findLast(entry => entry.options.method === 'PUT').body.password, 'new-secure-password');
  update = await call('/api/auth/password/update', {
    body: { password: 'another-secure-password' },
    cookie: sessionCookie(update),
  });
  assert.equal(update.status, 403);
});

test('rejects forged origins, invalid inputs, tampered cookies, and missing configuration', async () => {
  const before = calls.length;
  let response = await call('/api/auth/signup', {
    origin: 'https://attacker.example',
    body: { name: 'Attack', email: 'attacker@example.test', password: 'a-strong-password' },
  });
  assert.equal(response.status, 403);
  assert.equal(calls.length, before);
  response = await call('/api/auth/signup/verify', {
    body: { email: 'signup@example.test', code: 'not-a-code' },
  });
  assert.equal(response.status, 400);

  const valid = await call('/api/auth/password/login', {
    body: { email: 'tamper@example.test', password: 'correct-password' },
  });
  const cookie = sessionCookie(valid);
  const token = cookie.slice('libra_session='.length);
  const changed = token[20] === 'a' ? 'b' : 'a';
  const tampered = `libra_session=${token.slice(0, 20)}${changed}${token.slice(21)}`;
  response = await call('/api/auth/status', { method: 'GET', cookie: tampered });
  assert.equal(response.data.authenticated, false);

  process.env.SESSION_SECRET = '';
  response = await call('/api/auth/password/login', {
    body: { email: 'disabled@example.test', password: 'correct-password' },
  });
  assert.equal(response.status, 503);
  process.env.SESSION_SECRET = 'fixture-session-secret-that-is-not-a-credential';
});

test('rate limits repeated signup-code resend attempts by account', async () => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await call('/api/auth/signup/resend', {
      body: { email: 'limited@example.test' },
    });
    assert.equal(response.status, 200);
  }
  const blocked = await call('/api/auth/signup/resend', {
    body: { email: 'limited@example.test' },
  });
  assert.equal(blocked.status, 429);
});
