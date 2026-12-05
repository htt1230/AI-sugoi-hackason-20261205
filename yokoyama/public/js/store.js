// 画面全体の状態（共有）。state = { room, me, meta }。部屋に入るとサーバーからの SSE で room が自動更新される。
import { api } from './api.js';

const KEY = 'juhachi.session';
const subs = new Set();
const bus = new Map();
let es = null;

export const state = { room: null, me: null, meta: { ratingTags: [], maxJuhachiban: 5 } };

function notify() { for (const fn of subs) fn(state); }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }

/** 画面をまたぐ一瞬の出来事（例：'pulse' {kind:'rated'|'claimed'|'taken'|'start', strength}）。背景の演出などが聞く */
export function emit(type, detail) { for (const fn of bus.get(type) || []) fn(detail); }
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
  es?.close(); es = null;
  state.room = null; state.me = null;
  try { localStorage.removeItem(KEY); } catch {}
  history.replaceState(null, '', location.pathname);
  notify();
}

function connect(code) {
  es?.close();
  es = api.events(code);
  es.addEventListener('room', (ev) => {
    const room = JSON.parse(ev.data);
    const prev = state.room;
    state.room = room;
    if (state.me && room.members[state.me.id]) state.me = room.members[state.me.id];
    diffPulse(prev, room);
    notify();
  });
}

// 他の人の操作も背景に響かせるため、更新の差分から出来事を拾う
function diffPulse(prev, next) {
  if (!prev) return;
  const ratings = (r) => r.performances.reduce((n, p) => n + Object.keys(p.ratings).length, 0);
  if (ratings(next) > ratings(prev)) emit('pulse', { kind: 'rated', strength: 1 });
  const sing = (r) => r.performances.find((p) => p.state === 'singing')?.id;
  if (sing(next) && sing(next) !== sing(prev)) emit('pulse', { kind: 'start', strength: 1.4 });
  if (next.juhachiban.length > prev.juhachiban.length) emit('pulse', { kind: 'claimed', strength: 0.8 });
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
