// HTTP の入口：静的ファイル・API・SSE。依存なし（node server/index.mjs）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { getRoom, subscribe } from './store.mjs';
import * as rooms from './rooms.mjs';
import { searchRecordings } from './musicbrainz.mjs';
import { resetDemo } from './demo.mjs';

const PORT = Number(process.env.PORT || 5180);
const PUBLIC = path.resolve(import.meta.dirname, '../public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
const out = (res, r, ok = 200) => (r && r.error ? send(res, r.status || 400, r) : send(res, ok, r));

async function readJson(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 1e5) break; }
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

function serveStatic(req, res, pathname) {
  let file = path.join(PUBLIC, decodeURIComponent(pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: 'forbidden' });
  if (pathname === '/' || !path.extname(file)) file = path.join(PUBLIC, 'index.html'); // SPA
  fs.readFile(file, (e, buf) => {
    if (e) return send(res, 404, { error: 'not_found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

function sse(req, res, room) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  const push = (r) => res.write(`event: room\ndata: ${JSON.stringify(r)}\n\n`);
  push(room);
  const off = subscribe(room.code, push);
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { off(); clearInterval(ping); });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (!p.startsWith('/api/')) return serveStatic(req, res, p);
  const parts = p.split('/').filter(Boolean); // ['api', ...]
  const m = req.method;
  try {
    if (p === '/api/mb/search' && m === 'GET') {
      return send(res, 200, { items: await searchRecordings(url.searchParams.get('q'), url.searchParams.get('artist')) });
    }
    if (p === '/api/meta' && m === 'GET') return send(res, 200, { ratingTags: rooms.RATING_TAGS, maxJuhachiban: rooms.MAX_JUHACHIBAN });
    if (p === '/api/demo/reset' && m === 'POST') return send(res, 200, { room: resetDemo() });
    if (p === '/api/rooms' && m === 'POST') return out(res, rooms.create(await readJson(req)), 201);

    if (parts[1] === 'rooms' && parts[2]) {
      const code = parts[2].toUpperCase();
      if (parts.length === 4 && parts[3] === 'join' && m === 'POST') return out(res, rooms.join(code, await readJson(req)));
      const room = getRoom(code);
      if (!room) return send(res, 404, { error: 'room_not_found' });
      if (parts.length === 3 && m === 'GET') return send(res, 200, { room });
      if (parts[3] === 'events' && m === 'GET') return sse(req, res, room);
      const body = m === 'GET' ? {} : await readJson(req);
      if (parts[3] === 'juhachiban') {
        if (parts.length === 4 && m === 'POST') return out(res, rooms.claim(room, body), 201);
        if (parts.length === 5 && m === 'DELETE') return out(res, rooms.unclaim(room, { memberId: url.searchParams.get('memberId') || body.memberId, entryId: parts[4] }));
      }
      if (parts[3] === 'performances') {
        if (parts.length === 4 && m === 'POST') return out(res, rooms.enqueue(room, body), 201);
        if (parts[5] === 'state' && m === 'POST') return out(res, rooms.setState(room, { ...body, perfId: parts[4] }));
        if (parts[5] === 'ratings' && m === 'POST') return out(res, rooms.rate(room, { ...body, perfId: parts[4] }));
      }
    }
    send(res, 404, { error: 'no_route' });
  } catch (e) {
    console.error(e);
    send(res, 502, { error: 'upstream', message: String(e.message || e) });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`十八番 mock → http://localhost:${PORT}`));
