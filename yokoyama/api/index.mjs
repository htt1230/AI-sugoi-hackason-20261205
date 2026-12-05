// Vercel の関数：/api/* をすべてここで受けて server/api.mjs に渡す（vercel.json の rewrites）。
import { handle } from '../server/api.mjs';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const pathname = url.searchParams.get('__path') ? '/api/' + url.searchParams.get('__path') : url.pathname;
  url.searchParams.delete('__path');
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const r = await handle({ method: req.method, pathname, query: url.searchParams, body: body || {} });
  res.setHeader('Cache-Control', 'no-store');
  res.status(r.status).json(r.body);
}
