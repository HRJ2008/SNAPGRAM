const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

function availablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function request(port, pathname, { method = 'GET', origin = 'https://libra.example',
  host = 'libra.example', cookie = '', body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: pathname,
      method,
      headers: {
        Host: host,
        Origin: origin,
        'X-Forwarded-Proto': 'https',
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
    }, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => {
        let data = text;
        try { data = JSON.parse(text); } catch {}
        resolve({ status: response.statusCode, data, headers: response.headers });
      });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

function mockAuthServer(port, storePath) {
  const script = `
    const user = {
      id: 'durable-user-id',
      email: 'durable@example.test',
      email_confirmed_at: '2026-01-01T00:00:00Z',
      user_metadata: { full_name: 'Durable User' },
      app_metadata: { providers: ['email'] },
      identities: [{ provider: 'email' }]
    };
    global.fetch = async (url, options) => {
      const parsed = new URL(url);
      if (parsed.pathname === '/rest/v1/libra_otp_verified') {
        const fs = require('node:fs');
        if (options.headers.Authorization !== 'Bearer fixture-access-token') return { ok: false, status: 401 };
        if (options.method === 'POST') {
          fs.writeFileSync(process.env.FIXTURE_STORE, options.body);
          return { ok: true, status: 204 };
        }
        const rows = fs.existsSync(process.env.FIXTURE_STORE) ? [{ proof: JSON.parse(fs.readFileSync(process.env.FIXTURE_STORE, 'utf8')).proof }] : [];
        return { ok: true, status: 200, json: async () => rows };
      }
      if (parsed.pathname.endsWith('/signup')) return { ok: true, status: 200, json: async () => ({ id: user.id, email: user.email }) };
      if (parsed.pathname.endsWith('/verify')) return { ok: true, status: 200, json: async () => ({
        access_token: 'fixture-access-token', refresh_token: 'fixture-refresh-token', expires_in: 3600, user
      }) };
      if (parsed.pathname.endsWith('/user') && options.method === 'GET') return {
        ok: options.headers.Authorization === 'Bearer fixture-access-token',
        status: options.headers.Authorization === 'Bearer fixture-access-token' ? 200 : 401,
        json: async () => user
      };
      if (parsed.pathname.endsWith('/logout')) return { ok: true, status: 204 };
      return { ok: false, status: 404, json: async () => ({}) };
    };
    require('./server.js');
  `;
  const env = {};
  for (const name of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  Object.assign(env, {
    PORT: String(port),
    APP_ORIGINS: 'https://libra.example',
    SUPABASE_URL: 'https://fixture.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
    SESSION_SECRET: 'integration-fixture-secret-that-is-not-a-credential',
    FIXTURE_STORE: storePath,
  });
  return spawn(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env,
    stdio: 'ignore',
    windowsHide: true,
  });
}

async function waitReady(port, child) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error('HTTP server exited before becoming ready.');
    try {
      const response = await request(port, '/api/auth/status');
      if (response.status === 200) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('HTTP server did not start.');
}

async function stop(child) {
  if (child.exitCode !== null) return;
  await new Promise(resolve => {
    child.once('exit', resolve);
    child.kill();
  });
}

test('HTTP signup verification keeps an encrypted session valid across server restart', async () => {
  const port = await availablePort();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'libra-test-'));
  const storePath = path.join(directory, 'store.json');
  let child = mockAuthServer(port, storePath);
  try {
    await waitReady(port, child);
    let response = await request(port, '/auth.html');
    assert.equal(response.status, 200);
    assert.match(response.data, /Continue with Google|root/);
    response = await request(port, '/api/auth/signup', {
      method: 'POST',
      body: { name: 'Durable User', email: 'durable@example.test', password: 'a-strong-password' },
    });
    assert.equal(response.status, 200);
    response = await request(port, '/api/auth/signup/verify', {
      method: 'POST',
      body: { email: 'durable@example.test', code: '123456' },
    });
    assert.equal(response.status, 200);
    const setCookie = response.headers['set-cookie'][0];
    assert.match(setCookie, /HttpOnly; SameSite=Lax/);
    assert.match(setCookie, /; Secure/);
    assert(!setCookie.includes('fixture-access-token'));
    const cookie = setCookie.split(';')[0];

    await stop(child);
    child = mockAuthServer(port, storePath);
    await waitReady(port, child);
    response = await request(port, '/api/auth/status', { cookie });
    assert.equal(response.status, 200);
    assert.equal(response.data.authenticated, true);
    assert.equal(response.data.profile.name, 'Durable User');

    response = await request(port, '/api/auth/signup', {
      method: 'POST',
      origin: 'https://attacker.example',
      body: { name: 'Attacker', email: 'attacker@example.test', password: 'a-strong-password' },
    });
    assert.equal(response.status, 403);
  } finally {
    await stop(child);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
