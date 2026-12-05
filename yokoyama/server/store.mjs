// 部屋の状態を持つ。メモリが正本、変更のたびに data/db.json へ書き出す（モックなので最低限）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DB_PATH = path.resolve(import.meta.dirname, '../data/db.json');
const listeners = new Map(); // code -> Set<fn>

let db = { rooms: {} };
try { db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch { /* 初回 */ }

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(db));
  }, 200);
}

export const id = () => crypto.randomUUID().slice(0, 8);

export function getRoom(code) {
  return db.rooms[String(code || '').toUpperCase()] || null;
}

export function createRoom(name) {
  let code;
  do { code = Math.random().toString(36).slice(2, 6).toUpperCase(); } while (db.rooms[code]);
  const room = { code, name: name || 'カラオケ', createdAt: Date.now(), members: {}, juhachiban: [], performances: [] };
  db.rooms[code] = room;
  save();
  return room;
}

export function putRoom(room) {
  db.rooms[room.code] = room;
  save();
}

/** 変更を保存して購読者に配る */
export function commit(room) {
  room.updatedAt = Date.now();
  save();
  for (const fn of listeners.get(room.code) || []) fn(room);
}

export function subscribe(code, fn) {
  if (!listeners.has(code)) listeners.set(code, new Set());
  listeners.get(code).add(fn);
  return () => listeners.get(code).delete(fn);
}
