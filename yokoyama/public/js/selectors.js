// 部屋の状態から読み取るだけの関数（共有・読むだけ）。サーバーの rooms.mjs と同じ判定を使う。
const norm = (s) => String(s || '').toLowerCase().normalize('NFKC').replace(/[\s・\-_'"’“”()（）!！?？.,、。~〜]/g, '');

export const sameSong = (a, b) => (a.mbid && a.mbid === b.mbid) || (norm(a.title) === norm(b.title) && norm(a.artist) === norm(b.artist));
export const sameArtist = (a, b) => (a.artistMbid && a.artistMbid === b.artistMbid) || norm(a.artist) === norm(b.artist);

export const members = (room) => Object.values(room.members).sort((a, b) => a.channel - b.channel);
export const member = (room, id) => room.members[id] || null;
export const chLabel = (m) => `CH${String(m?.channel ?? 0).padStart(2, '0')}`;

export const juhachibanOf = (room, memberId) => room.juhachiban.filter((j) => j.memberId === memberId);
/** 同じ曲を推し曲にしている全員の entry（「どれくらい歌える？」の高い順） */
export const claimsOf = (room, song) => room.juhachiban.filter((j) => sameSong(j, song)).sort((a, b) => (b.level ?? 4) - (a.level ?? 4) || a.createdAt - b.createdAt);
/** いちばん高い段階で推している人たちの entry（同じ段階の人が複数いれば全員） */
export function topOf(room, song) {
  const all = claimsOf(room, song);
  if (!all.length) return [];
  const top = all[0].level ?? 4;
  return all.filter((j) => (j.level ?? 4) === top);
}
/**
 * おはこ（相方 ebina の決まりを元に）：同じ曲を推し曲にした人のうち、段階がいちばん高い1人がその曲の「おはこ」。
 * 1人だけが登録した曲も、その人のおはこ。同じ段階で並んだら、だれのおはこにもしない（オーナー決定 2026-12-05）。→ entry の配列（0 か 1 件）
 */
export function oreutaOf(room, song) {
  const top = topOf(room, song);
  return new Set(top.map((j) => j.memberId)).size === 1 ? top : [];
}
/** この entry はオレウタか */
export const isOreuta = (room, entry) => oreutaOf(room, entry).some((j) => j.id === entry.id);
/** 曲のオレウタの代表（いちばん高い人の entry。無ければ null）。前の版の「だれの十八番か」の代わり */
export const claimOf = (room, song) => claimsOf(room, song)[0] || null;
/** 部屋で2人以上が推し曲にしている曲の数（オレウタ争い） */
export const contestedCount = (room) => {
  const seen = new Set(); let n = 0;
  for (const j of room.juhachiban) {
    if (seen.has(j.id)) continue;
    const all = claimsOf(room, j);
    all.forEach((x) => seen.add(x.id));
    if (new Set(all.map((x) => x.memberId)).size > 1) n++;
  }
  return n;
};
/** 同じ歌手を十八番にしている他の人の entry（被りではないが「近い」） */
export const sameArtistClaims = (room, song, exceptMemberId) =>
  room.juhachiban.filter((j) => j.memberId !== exceptMemberId && sameArtist(j, song) && !sameSong(j, song));

export const singing = (room) => room.performances.find((p) => p.state === 'singing') || null;
export const queue = (room) => room.performances.filter((p) => p.state === 'queued').sort((a, b) => a.createdAt - b.createdAt);
export const history = (room) => room.performances.filter((p) => p.state === 'done').sort((a, b) => b.endedAt - a.endedAt);

export function scoreOf(perf) {
  const rs = Object.values(perf.ratings || {});
  if (!rs.length) return { avg: null, count: 0, tags: [] };
  const avg = rs.reduce((s, r) => s + r.score, 0) / rs.length;
  const tally = {};
  for (const r of rs) for (const t of r.tags || []) tally[t] = (tally[t] || 0) + 1;
  const tags = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([t, n]) => ({ tag: t, n }));
  return { avg: Math.round(avg * 10) / 10, count: rs.length, tags };
}

/** メンバー別の成績：歌った数・平均点・最高点 */
export function standings(room) {
  return members(room).map((m) => {
    const mine = history(room).filter((p) => p.memberId === m.id).map((p) => ({ p, s: scoreOf(p) })).filter((x) => x.s.avg != null);
    const avg = mine.length ? Math.round((mine.reduce((s, x) => s + x.s.avg, 0) / mine.length) * 10) / 10 : null;
    const best = mine.sort((a, b) => b.s.avg - a.s.avg)[0] || null;
    return { member: m, sung: mine.length, avg, best };
  }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
}

export const fmtLen = (ms) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}` : '--:--');
