// 画面全体の状態（共有）。state = { room, me, meta }。部屋に入るとサーバーからの SSE で room が自動更新される。
import { api } from './api.js';

const KEY = 'juhachi.session';
const subs = new Set();
const bus = new Map();

export const state = { room: null, me: null, meta: { ratingTags: [], maxJuhachiban: 5 } };

function notify() { for (const fn of subs) fn(state); }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }

/** 画面をまたぐ一瞬の出来事（例：'pulse' {kind:'rated'|'claimed'|'taken'|'start', strength}）。背景の演出などが聞く */
export function emit(type, detail) { for (const fn of bus.get(type) || []) fn(detail); }
export const hasListener = (type) => (bus.get(type)?.size || 0) > 0;
export function on(type, fn) { if (!bus.has(type)) bus.set(type, new Set()); bus.get(type).add(fn); return () => bus.get(type).delete(fn); }

export function saveSession(code, memberId, name) { try { localStorage.setItem(KEY, JSON.stringify({ code, memberId, name })); } catch {} }
export function loadSession() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }

export function enterRoom(room, me) {
  state.room = room;
  state.me = me;
  saveSession(room.code, me.id, me.name);
  history.replaceState(null, '', `?room=${room.code}`);
  connect(room.code);
  notify();
}

export function leaveRoom() {
  clearTimeout(pollTimer); pollCode = null;
  state.room = null; state.me = null;
  try { localStorage.removeItem(KEY); } catch {}
  history.replaceState(null, '', location.pathname);
  notify();
}

/** 新しい room を反映（ポーリングでも、自分の操作の返事でも） */
function applyRoom(room) {
  // 入室前（state.room が無い）に来た返事は無視する（入室は enterRoom が行う。先に room だけ入ると me が無いまま画面が切り替わる）
  if (!room || !state.room || room.code !== state.room.code) return;
  if (state.room && room.updatedAt && state.room.updatedAt > room.updatedAt) return; // 古い返事は捨てる
  const prev = state.room;
  state.room = room;
  if (state.me && room.members[state.me.id]) state.me = room.members[state.me.id];
  diffPulse(prev, room);
  notify();
}
api.onRoom = applyRoom;

// Vercel でも動くように SSE ではなく 1.5秒ごとのポーリング（変わっていなければ中身は来ない）。
// パソコンのブラウザは、ほかのウィンドウに隠れただけでも「非表示」になるので止めない。非表示の間は 5 秒ごとに間引く
const POLL_MS = 1500, POLL_HIDDEN_MS = 5000;
let pollTimer = null;
let pollCode = null;
function connect(code, now = false) {
  pollCode = code;
  clearTimeout(pollTimer);
  const tick = async () => {
    if (pollCode !== code) return;
    try {
      const r = await api.getRoom(code, state.room?.updatedAt);
      if (r.room) applyRoom(r.room);
    } catch {}
    if (pollCode === code) pollTimer = setTimeout(tick, document.hidden ? POLL_HIDDEN_MS : POLL_MS);
  };
  pollTimer = setTimeout(tick, now ? 0 : POLL_MS);
}
// 画面に戻った・ウィンドウを前に出したときは、すぐ取りに行く
document.addEventListener('visibilitychange', () => { if (!document.hidden && pollCode) connect(pollCode, true); });
window.addEventListener('focus', () => { if (pollCode) connect(pollCode, true); });

// 他の人の操作も背景に響かせるため、更新の差分から出来事を拾う
function diffPulse(prev, next) {
  if (!prev) return;
  const ratings = (r) => r.performances.reduce((n, p) => n + Object.keys(p.ratings).length, 0);
  if (ratings(next) > ratings(prev)) emit('pulse', { kind: 'rated', strength: 1 });
  const sing = (r) => r.performances.find((p) => p.state === 'singing')?.id;
  if (sing(next) && sing(next) !== sing(prev)) emit('pulse', { kind: 'start', strength: 1.4 });
  if (next.juhachiban.length > prev.juhachiban.length) emit('pulse', { kind: 'claimed', strength: 0.8 });
  const cheers = (r) => r.performances.reduce((n, p) => n + Object.values(p.cheers || {}).reduce((a, b) => a + b, 0), 0);
  const dc = cheers(next) - cheers(prev);
  if (dc > 0) emit('pulse', { kind: 'cheer', strength: Math.min(1.5, 0.4 + dc * 0.15) });
}

export async function boot() {
  try { state.meta = await api.meta(); } catch {}
  const urlCode = new URLSearchParams(location.search).get('room');
  const s = loadSession();
  if (s && (!urlCode || urlCode.toUpperCase() === s.code)) {
    try {
      const { room } = await api.getRoom(s.code);
      const me = room.members[s.memberId];
      if (me) return enterRoom(room, me);
    } catch {}
  }
  notify();
}
