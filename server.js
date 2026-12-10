import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';

const visitors = new Map();
const onlineVisitors = new Set();
const waiting = new Set();
const cache = new Map();
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/gallery-10.jpg', ['images/gallery-10.jpg', 'image/jpeg']],
  ['/snapgram-logo.png', ['images/snapgram-logo.png', 'image/png']],
]);
let presenceTimer;

function containsLinkOrHandle(message) {
  const text = message.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '');
  const handle = /@[\p{L}\p{N}_]/u;
  const scheme = /(?:\b[a-z][a-z\d+.-]*:\/\/|\b(?:https?|mailto|tel|sms|data|javascript):\s*\S)/i;
  const host = /(?:^|[^\p{L}\p{N}_-])(?:www\.|(?:[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?[.。｡])+[\p{L}]{2,}|(?:\d{1,3}\.){3}\d{1,3})(?![\p{L}\p{N}_-])/iu;
  return handle.test(text) || scheme.test(text) || host.test(text);
}

function eventFrame(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function writeFrame(visitor, frame) {
  const stream = visitor.stream;
  if (!stream || stream.destroyed) return;
  if (stream.writableLength > 64_000) {
    stream.destroy();
    return;
  }
  stream.write(frame);
}

function emit(visitor, event, data) {
  writeFrame(visitor, eventFrame(event, data));
}

function presence() {
  if (presenceTimer) return;
  presenceTimer = setTimeout(() => {
    presenceTimer = null;
    const frame = eventFrame('presence', onlineVisitors.size);
    for (const visitor of onlineVisitors) writeFrame(visitor, frame);
  }, 100);
}

function setState(visitor, state) {
  visitor.state = state;
  const partner = state === 'connected' ? visitor.peer?.profile : undefined;
  emit(visitor, 'state', { state, room: visitor.room, partner });
}

function leave(visitor, state) {
  clearTimeout(visitor.nextSearch);
  visitor.nextSearch = null;
  waiting.delete(visitor);
  const peer = visitor.peer;
  visitor.peer = null;
  visitor.room = null;
  if (peer) {
    peer.peer = null;
    peer.room = null;
    setState(peer, 'partner-left');
  }
  if (state) setState(visitor, state);
  return peer;
}

function clearPrevious(visitor) {
  if (visitor.previous?.previous === visitor) visitor.previous.previous = null;
  visitor.previous = null;
}

function match(visitor) {
  if (!visitor.stream || visitor.peer || visitor.nextSearch) return;
  let partner;
  let previousPartner;
  let eligibleCount = 0;
  for (const candidate of waiting) {
    if (!candidate.stream || candidate === visitor) continue;
    if (candidate === visitor.previous || candidate.previous === visitor) {
      previousPartner ??= candidate;
      continue;
    }
    if (randomInt(++eligibleCount) === 0) partner = candidate;
  }
  partner ??= previousPartner;
  if (partner) {
    waiting.delete(partner);
    waiting.delete(visitor);
    visitor.peer = partner;
    partner.peer = visitor;
    clearPrevious(visitor);
    clearPrevious(partner);
    visitor.room = partner.room = randomUUID();
    setState(visitor, 'connected');
    setState(partner, 'connected');
    return;
  }
  waiting.add(visitor);
  if (visitor.state !== 'finding-next') setState(visitor, 'waiting');
}

function openStream(id, res) {
  let visitor = visitors.get(id);
  if (!visitor) {
    visitor = { state: 'idle', room: null, lastAction: 0, lastMessage: 0 };
    visitors.set(id, visitor);
  }
  clearTimeout(visitor.expiry);
  const oldStream = visitor.stream;
  visitor.stream = res;
  oldStream?.end();
  onlineVisitors.add(visitor);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.on('close', () => {
    if (visitor.stream !== res) return;
    visitor.stream = null;
    onlineVisitors.delete(visitor);
    leave(visitor, visitor.state === 'idle' ? 'idle' : 'ended');
    clearPrevious(visitor);
    presence();
    visitor.expiry = setTimeout(() => visitors.delete(id), 15_000).unref();
  });
  emit(visitor, 'presence', onlineVisitors.size);
  setState(visitor, visitor.state);
  presence();
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && assets.has(url.pathname)) {
      const [file, type] = assets.get(url.pathname);
      if (!cache.has(file)) {
        cache.set(file, readFile(new URL(`./public/${file}`, import.meta.url)));
      }
      const body = await cache.get(file);
      res.setHeader('Content-Type', type);
      res.end(body);
      return;
    }
    if (url.pathname === '/events' && req.method === 'GET') {
      const id = url.searchParams.get('id');
      if (!/^[a-f0-9]{48}$/.test(id ?? '')) return res.writeHead(400).end();
      return openStream(id, res);
    }
    if (url.pathname !== '/chat' || req.method !== 'POST') return res.writeHead(404).end();
    const visitor = visitors.get(req.headers['x-visitor']);
    const stream = visitor?.stream;
    if (!stream) return res.writeHead(409).end();
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end();
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 12_800) {
        res.writeHead(413, { Connection: 'close' }).end();
        return;
      }
      chunks.push(chunk);
    }
    if (visitor.stream !== stream || stream.destroyed) return res.writeHead(409).end();
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (!data || typeof data !== 'object') return res.writeHead(400).end();
    const now = Date.now();
    if (data.action === 'message') {
      const peer = visitor.peer;
      if (!peer?.stream || visitor.room !== data.room) return res.writeHead(409).end();
      const message = typeof data.text === 'string' ? data.text.trim() : '';
      if (!message || message.length > 2000) return res.writeHead(400).end();
      if (containsLinkOrHandle(message)) return res.writeHead(422).end();
      if (now - visitor.lastMessage < 175) return res.writeHead(429).end();
      visitor.lastMessage = now;
      emit(peer, 'message', { room: visitor.room, message, own: false });
      emit(visitor, 'message', { room: visitor.room, message, own: true });
    } else {
      if (data.action === 'next' && visitor.state === 'finding-next') return res.writeHead(204).end();
      if (data.action === 'join') {
        if (now - visitor.lastAction < 250) return res.writeHead(429).end();
        if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 40 ||
            !Number.isInteger(data.age) || data.age < 18 || data.age > 120 || data.agreed !== true) {
          return res.writeHead(400).end();
        }
        visitor.profile = { name: data.name.trim(), age: data.age };
        visitor.eligible = true;
        match(visitor);
      } else if ((data.action === 'next' || data.action === 'end') && visitor.eligible) {
        const peer = leave(visitor);
        if (peer) {
          clearPrevious(visitor);
          clearPrevious(peer);
          visitor.previous = peer;
          peer.previous = visitor;
        }
        if (data.action === 'end') {
          setState(visitor, 'left');
        } else {
          setState(visitor, 'finding-next');
          visitor.nextSearch = setTimeout(() => {
            visitor.nextSearch = null;
            match(visitor);
          }, 1000).unref();
        }
      } else if (data.action === 'leave') {
        clearPrevious(visitor);
        visitor.eligible = false;
        visitor.profile = undefined;
        leave(visitor, 'idle');
      } else {
        return res.writeHead(400).end();
      }
      visitor.lastAction = now;
    }
    res.writeHead(204).end();
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : error.code === 'ENOENT' ? 404 : 500;
    if (!res.headersSent) res.writeHead(status);
    res.end();
  }
});

setInterval(() => {
  for (const visitor of onlineVisitors) writeFrame(visitor, ': heartbeat\n\n');
}, 15_000).unref();

server.listen({ port: Number(process.env.PORT || 3000), host: '0.0.0.0', backlog: 2048 }, () => {
  console.log(`Snapgram is running at http://localhost:${server.address().port}`);
});
