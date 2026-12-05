// 部屋のルール（十八番の被り判定・歌う順番・採点）。HTTP は知らない。失敗は {error, status, ...} を返す。
import { loadRoom, newRoomCode, id } from './store.mjs';
const commit = () => {}; // 保存は呼び出し側（server/api.mjs）がまとめて行う
import { artistGenres } from './musicbrainz.mjs';

export const MAX_JUHACHIBAN = 100; // 推し曲の数は実質無制限（オーナー決定 2026-12-05）
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s・\-_'"’“”()（）!！?？.,、。~〜]/g, '');

function err(status, error, extra = {}) { return { status, error, ...extra }; }

function songFrom(input) {
  const s = input || {};
  if (!s.title || !s.artist) return null;
  return {
    mbid: s.mbid || null, title: String(s.title).slice(0, 120), artist: String(s.artist).slice(0, 120),
    artistMbid: s.artistMbid || null, releaseId: s.releaseId || null, releaseTitle: s.releaseTitle ? String(s.releaseTitle).slice(0, 120) : null, lengthMs: s.lengthMs || null,
    year: s.year || null, tags: Array.isArray(s.tags) ? s.tags.slice(0, 3) : [],
    level: [1, 2, 3, 4, 5].includes(Number(s.level)) ? Number(s.level) : 4, // どれくらい歌える？（ebina から取り込み）
  };
}

export const sameSong = (a, b) => (a.mbid && a.mbid === b.mbid) || (norm(a.title) === norm(b.title) && norm(a.artist) === norm(b.artist));

export function addMember(room, name) {
  name = String(name || '').trim().slice(0, 16) || 'ゲスト';
  const existing = Object.values(room.members).find((m) => m.name === name);
  if (existing) return existing; // 同じ名前なら同じ人として戻す（モックの簡易ログイン）
  const channel = Object.keys(room.members).length + 1;
  const m = { id: id(), name, channel, joinedAt: Date.now() };
  room.members[m.id] = m;
  return m;
}

export async function create({ roomName, memberName }) {
  const room = { code: await newRoomCode(), name: String(roomName || '').slice(0, 24) || 'カラオケ', createdAt: Date.now(), members: {}, juhachiban: [], performances: [] };
  const me = addMember(room, memberName);
  commit(room);
  return { room, me };
}

export async function join(code, { memberName }) {
  const room = await loadRoom(code);
  if (!room) return err(404, 'room_not_found');
  const me = addMember(room, memberName);
  commit(room);
  return { room, me };
}

function memberOf(room, memberId) { return room.members[memberId] || null; }

export async function claim(room, { memberId, song }) {
  const me = memberOf(room, memberId);
  if (!me) return err(403, 'not_member');
  const s = songFrom(song);
  if (!s) return err(400, 'bad_song');
  // 相方（ebina）の決まり「オレウタ」：同じ曲を複数人が推し曲にしてよい。いちばん「どれくらい歌える？」が高い人がその曲のオレウタ（同率は全員）
  const hit = room.juhachiban.find((j) => sameSong(j, s) && j.memberId === memberId);
  if (hit) return err(409, 'already_mine', { entry: hit });
  const mine = room.juhachiban.filter((j) => j.memberId === memberId);
  if (mine.length >= MAX_JUHACHIBAN) return err(409, 'limit', { max: MAX_JUHACHIBAN });
  const entry = { id: id(), memberId, ...s, createdAt: Date.now() };
  room.juhachiban.push(entry);
  commit(room);
  // 歌手のジャンルを足す（最大1.5秒だけ待つ。間に合わなければ無しで進む）
  if (s.artistMbid && !s.tags.length) {
    const g = await Promise.race([artistGenres(s.artistMbid), new Promise((r) => setTimeout(() => r([]), 1500))]);
    if (g.length) entry.tags = g;
  }
  return { entry };
}

/** 歌っている曲に拍手（何回でも）。cheers = { [memberId]: 回数 } */
export function cheer(room, { memberId, perfId, n = 1 }) {
  if (!memberOf(room, memberId)) return err(403, 'not_member');
  const p = room.performances.find((x) => x.id === perfId);
  if (!p || p.state !== 'singing') return err(409, 'not_singing');
  p.cheers = p.cheers || {};
  p.cheers[memberId] = (p.cheers[memberId] || 0) + Math.max(1, Math.min(20, Number(n) || 1));
  commit(room);
  return { cheers: p.cheers };
}

export function unclaim(room, { memberId, entryId }) {
  const i = room.juhachiban.findIndex((j) => j.id === entryId && j.memberId === memberId);
  if (i < 0) return err(404, 'not_found');
  room.juhachiban.splice(i, 1);
  commit(room);
  return { ok: true };
}

export function enqueue(room, { memberId, song }) {
  if (!memberOf(room, memberId)) return err(403, 'not_member');
  const s = songFrom(song);
  if (!s) return err(400, 'bad_song');
  const p = { id: id(), memberId, song: s, state: 'queued', createdAt: Date.now(), startedAt: null, endedAt: null, ratings: {} };
  room.performances.push(p);
  commit(room);
  return { performance: p };
}

const NEXT = { queued: ['singing', 'skipped'], singing: ['done', 'skipped'], done: [], skipped: [] };

export function setState(room, { memberId, perfId, state }) {
  if (!memberOf(room, memberId)) return err(403, 'not_member');
  const p = room.performances.find((x) => x.id === perfId);
  if (!p) return err(404, 'not_found');
  if (!NEXT[p.state].includes(state)) return err(409, 'bad_transition', { from: p.state, to: state });
  if (state === 'singing') {
    // 同時に歌えるのは1曲。歌っている曲があれば終わらせる
    for (const q of room.performances) if (q.state === 'singing') { q.state = 'done'; q.endedAt = Date.now(); }
    p.startedAt = Date.now();
  }
  if (state === 'done' || state === 'skipped') p.endedAt = Date.now();
  p.state = state;
  commit(room);
  return { performance: p };
}

export const RATING_TAGS = ['エモい', '声量', '音程', '盛り上げ', '選曲', 'しっとり', '笑った', '鳥肌'];

export function rate(room, { memberId, perfId, score, tags, comment }) {
  if (!memberOf(room, memberId)) return err(403, 'not_member');
  const p = room.performances.find((x) => x.id === perfId);
  if (!p) return err(404, 'not_found');
  if (p.memberId === memberId) return err(409, 'self_rating');
  if (!['singing', 'done'].includes(p.state)) return err(409, 'not_rateable');
  const n = Math.round(Number(score));
  if (!(n >= 0 && n <= 100)) return err(400, 'bad_score');
  p.ratings[memberId] = {
    score: n,
    tags: (Array.isArray(tags) ? tags : []).filter((t) => RATING_TAGS.includes(t)).slice(0, 3),
    comment: String(comment || '').slice(0, 60),
    at: Date.now(),
  };
  commit(room);
  return { performance: p };
}

/** 名前の変更（ebina のプロフィール編集から取り込み） */
export function rename(room, { memberId, name }) {
  const m = memberOf(room, memberId);
  if (!m) return err(403, 'not_member');
  name = String(name || '').trim().slice(0, 16);
  if (!name) return err(400, 'bad_name');
  if (Object.values(room.members).some((x) => x.id !== memberId && x.name === name)) return err(409, 'name_taken');
  m.name = name;
  return { member: m };
}

/** 十八番の「どれくらい歌える？」を変える */
export function setLevel(room, { memberId, entryId, level }) {
  const j = room.juhachiban.find((x) => x.id === entryId && x.memberId === memberId);
  if (!j) return err(404, 'not_found');
  if (![1, 2, 3, 4, 5].includes(Number(level))) return err(400, 'bad_level');
  j.level = Number(level);
  return { entry: j };
}
