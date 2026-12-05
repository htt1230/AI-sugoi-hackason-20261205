// 手元用の HTTP の入口：静的ファイルと API。依存なし（node server/index.mjs）。Vercel では api/index.mjs が API を受ける。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { handle } from './api.mjs';
import { backend } from './store.mjs';

const PORT = Number(process.env.PORT || 5180);
const PUBLIC = path.resolve(import.meta.dirname, '../public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 1e5) break; }
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

function serveStatic(req, res, pathname) {
  let file = path.join(PUBLIC, decodeURIComponent(pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: 'forbidden' });
  if (pathname === '/' || !path.extname(file)) file = path.join(PUBLIC, 'index.html');
  fs.readFile(file, (e, buf) => {
    if (e) return send(res, 404, { error: 'not_found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
  const body = req.method === 'GET' ? {} : await readJson(req);
  const r = await handle({ method: req.method, pathname: url.pathname, query: url.searchParams, body });
  send(res, r.status, r.body);
}).listen(PORT, '0.0.0.0', () => console.log(`JUHACHI → http://localhost:${PORT}  (保存先: ${backend})`));
