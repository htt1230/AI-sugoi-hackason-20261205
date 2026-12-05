// MusicBrainz の検索を中継する。MusicBrainz は 1秒1回まで・User-Agent 必須なので、ここで列に並べてキャッシュする。
const UA = 'juhachiban-karaoke-mock/0.1 (hackathon prototype)';
const cache = new Map();
let chain = Promise.resolve();
let last = 0;

function throttled(fn) {
  const run = chain.then(async () => {
    const wait = Math.max(0, last + 1100 - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  chain = run.catch(() => {});
  return run;
}

async function mbJson(url, retry = 1) {
  try {
    return await throttled(async () => {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
      return res.json();
    });
  } catch (e) {
    if (retry > 0) { console.warn('MB retry:', e.message); return mbJson(url, retry - 1); } // 混雑（503）や遅延は1回だけ待って再試行
    throw e;
  }
}

const genreCache = new Map();
/** 歌手のジャンル（多い順に最大3つ）。失敗したら [] */
export async function artistGenres(artistMbid) {
  if (!artistMbid) return [];
  if (genreCache.has(artistMbid)) return genreCache.get(artistMbid);
  try {
    const j = await mbJson(`https://musicbrainz.org/ws/2/artist/${artistMbid}?inc=genres+tags&fmt=json`);
    const list = (j.genres?.length ? j.genres : j.tags || []).sort((a, b) => b.count - a.count).slice(0, 3).map((g) => g.name);
    genreCache.set(artistMbid, list);
    return list;
  } catch { return []; }
}

// ---- 曲の検索 ----
// ebina（おはこ帖）の検索の作りを取り込み：1つの入力で曲名でも歌手名でも引ける／完全一致・日本のシングルを優先／
// ライブ・ツアー版を下げる／カラオケ・インスト版を除く／最大45件
const normalize = (t) => String(t || '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
const BS = String.fromCharCode(92); // バックスラッシュ
const phrase = (t) => '"' + t.split(BS).join(BS + BS).split('"').join(BS + '"') + '"';
const LIVE = /\blive\b|\btour\b|ライブ/i;
const KARAOKE = /[([（]\s*(?:original karaoke|karaoke|instrumental|オリジナル・カラオケ|カラオケ|インストゥルメンタル)/i;
const REMIX = /remix|\bmix\)|re-?recording|リミックス/i; // 原曲を上に出すため少し下げる

function searchQuery(title, artist) {
  // 空白で区切った複数語（例：「曲名 歌手名」）は、語ごとに曲名か歌手のどちらかに当たればよい AND 条件にする
  const words = artist ? [] : title.split(' ').filter(Boolean);
  if (words.length > 1) {
    const each = words.map((w) => `(recording:${phrase(w)}^3 OR artist:${phrase(w)} OR artistname:${phrase(w)})`).join(' AND ');
    return `(${each}) OR ((${each}) AND country:JP^2 AND primarytype:single^2)`;
  }
  const term = phrase(title);
  const name = phrase(artist || title);
  const credits = `(artist:${name} OR artistname:${name})`;
  const fields = `recording:${term}^3`;
  const match = artist ? `(${fields} AND ${credits})` : `(${fields} OR ${credits})`;
  return `${match} OR (${match} AND country:JP^2 AND primarytype:single^2)`;
}

/** q = 曲名または歌手名（必須）、artist = 歌手名で絞り込み（任意） → 曲の候補（最大45件、良い順） */
export async function searchRecordings(q, artist = '') {
  q = String(q || '').normalize('NFKC').trim().slice(0, 100);
  artist = String(artist || '').normalize('NFKC').trim().slice(0, 100);
  if (!q) return [];
  const key = JSON.stringify([normalize(q), normalize(artist)]);
  if (cache.has(key)) return cache.get(key);

  const json = await mbJson(`https://musicbrainz.org/ws/2/recording?fmt=json&limit=100&query=${encodeURIComponent(searchQuery(q, artist))}`);

  const input = normalize(q);
  const candidates = [];
  for (const r of json.recordings || []) {
    const credit = r['artist-credit'] || [];
    if (!r.title || r.video || !credit.length) continue;
    const artistName = credit.map((c) => (c.artist?.name || c.name || '') + (c.joinphrase || '')).join('');
    if (!artistName.trim()) continue;
    const title = normalize(r.title);
    if (title !== input && KARAOKE.test(title)) continue;
    const live = LIVE.test(r.disambiguation || '') || (r.releases?.length > 0 && r.releases.every((x) => LIVE.test(x.title)));
    const rel = (r.releases || []).find((x) => x.status === 'Official' && !LIVE.test(x.title)) || (r.releases || [])[0];
    candidates.push({
      rank: Number(r.score || 0) + (title === input ? 35 : 0) - (live ? 12 : 0) - (REMIX.test(r.title) ? 15 : 0),
      releaseCount: (r.releases || []).length,
      artistKey: credit.map((c) => c.artist?.id || normalize(c.name || '')).join('|'),
      item: {
        mbid: r.id,
        title: r.title,
        artist: artistName,
        artistMbid: credit[0]?.artist?.id || null,
        releaseId: rel?.id || null,
        releaseTitle: rel?.title || null,
        lengthMs: r.length || null,
        year: (r['first-release-date'] || '').slice(0, 4) || null,
        score: r.score ?? null,
        tags: (r.tags || []).sort((a, b) => b.count - a.count).slice(0, 3).map((t) => t.name),
      },
    });
  }
  // 有名な方を上げる：同じ曲名・同じ歌手の recording の数と収録リリースの数が多いほど加点（最大 +25）
  const pop = new Map();
  for (const c of candidates) {
    c.groupKey = normalize(c.item.title) + '|' + c.artistKey;
    pop.set(c.groupKey, (pop.get(c.groupKey) || 0) + 1 + c.releaseCount);
  }
  for (const c of candidates) c.rank += Math.min(25, 5 * Math.log2(1 + pop.get(c.groupKey)));
  candidates.sort((a, b) => b.rank - a.rank);
  // 同じ曲・同じ歌手の重複（別テイク・別収録）をまとめる
  const seen = new Set();
  const items = [];
  for (const c of candidates) {
    const k = normalize(c.item.title) + '|' + c.artistKey;
    if (seen.has(k)) continue;
    seen.add(k);
    items.push(c.item);
    if (items.length >= 45) break;
  }
  cache.set(key, items);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return items;
}
