// 部屋の保存先。Vercel では Upstash Redis（REST、依存なし）、手元ではメモリ＋data/db.json。
// 使い方：room = await loadRoom(code) → 変更 → await saveRoom(room)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const TTL = 60 * 60 * 24 * 14; // 部屋は2週間で消える
export const backend = REDIS_URL ? 'redis' : 'file';

export const id = () => crypto.randomUUID().slice(0, 8);

// ---- Redis（REST） ----
async function redis(cmd) {
  const res = await fetch(REDIS_URL, { method: 'POST', headers: { Authorization: `Bearer ${REDIS_TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await res.json();
  if (j.error) throw new Error('redis: ' + j.error);
  return j.result;
}

// ---- ファイル（手元。Vercel で Redis が無いときは /tmp のメモリ相当） ----
const DB_PATH = process.env.VERCEL ? '/tmp/juhachi-db.json' : path.resolve(import.meta.dirname, '../data/db.json');
let db = null;
function fileDb() {
  if (!db) { try { db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch { db = { rooms: {} }; } }
  return db;
}
let saveTimer = null;
function flushFile() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(path.dirname(DB_PATH), { recursive: true }); fs.writeFileSync(DB_PATH, JSON.stringify(db)); } catch {}
  }, 200);
}

export async function loadRoom(code) {
  code = String(code || '').toUpperCase();
  if (!code) return null;
  if (backend === 'redis') { const s = await redis(['GET', `room:${code}`]); return s ? JSON.parse(s) : null; }
  const r = fileDb().rooms[code];
  return r ? structuredClone(r) : null;
}

export async function saveRoom(room) {
  room.updatedAt = Date.now();
  if (backend === 'redis') { await redis(['SET', `room:${room.code}`, JSON.stringify(room), 'EX', TTL]); return room; }
  fileDb().rooms[room.code] = structuredClone(room);
  flushFile();
  return room;
}

export async function newRoomCode() {
  for (;;) {
    const code = Math.random().toString(36).slice(2, 6).toUpperCase();
    if (/^[A-Z0-9]{4}$/.test(code) && code !== 'DEMO' && !(await loadRoom(code))) return code;
  }
}
