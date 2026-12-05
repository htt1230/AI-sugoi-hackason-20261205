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

const esc = (s) => s.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');

/** q = 曲名（必須）、artist = 歌手名（任意） → 曲の候補 */
export async function searchRecordings(q, artist = '') {
  q = String(q || '').trim();
  artist = String(artist || '').trim();
  if (!q) return [];
  const key = `${q}\u0000${artist}`;
  if (cache.has(key)) return cache.get(key);

  let query = `recording:(${esc(q)})`;
  if (artist) query += ` AND artist:(${esc(artist)})`;
  query += ' AND video:false';
  const url = `https://musicbrainz.org/ws/2/recording?fmt=json&limit=25&query=${encodeURIComponent(query)}`;

  const json = await throttled(async () => {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
    return res.json();
  });

  // 同じ曲・同じ歌手の重複（別テイク・別収録）をまとめる
  const seen = new Set();
  const items = [];
  for (const r of json.recordings || []) {
    const credit = r['artist-credit'] || [];
    const artistName = credit.map((c) => c.name + (c.joinphrase || '')).join('') || '不明';
    const dedupe = `${r.title.toLowerCase()}|${artistName.toLowerCase()}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const rel = (r.releases || []).find((x) => x.status === 'Official') || (r.releases || [])[0];
    items.push({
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
    });
    if (items.length >= 12) break;
  }
  cache.set(key, items);
  return items;
}
