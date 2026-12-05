import { readFile } from "node:fs/promises";

const assetFiles = [
  ["/", "./web/index.html", "text/html"],
  ["/style.css", "./web/style.css", "text/css"],
  ["/app.js", "./web/app.js", "text/javascript"]
];
const assets = Object.fromEntries(await Promise.all(assetFiles.map(async ([path, file, type]) =>
  [path, { type, content: await readFile(new URL(file, import.meta.url), "utf8") }]
)));

const userAgent = "OhakoCho/0.1.0 (https://github.com/htt1230/AI-sugoi-hackason-20261205/issues)";
const catalog = new URL("https://musicbrainz.org/ws/2/recording");
const cacheLifetime = 5 * 60 * 1000;
const cache = new Map();
const pending = new Map();
let nextRequestAt = 0;

function normalize(text) {
  return text.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

function phrase(text) {
  return '"' + text.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

function searchQuery(title, artist) {
  const term = phrase(title);
  const name = phrase(artist || title);
  const credits = '(artist:' + name + ' OR artistname:' + name + ')';
  const fields = 'recording:' + term + '^3';
  const match = artist ? '(' + fields + ' AND ' + credits + ')' : '(' + fields + ' OR ' + credits + ')';
  return match + ' OR (' + match + ' AND country:JP^2 AND primarytype:single^2)';
}

function readRecordings(recordings, term) {
  const input = normalize(term);
  const candidates = [];
  for (const item of recordings) {
    const credit = item["artist-credit"];
    if (!item.title || item.video || !Array.isArray(credit) || !credit.length) continue;
    const artist = credit.map(person => (person.artist?.name || person.name || "") + (person.joinphrase || "")).join("");
    if (!artist.trim()) continue;
    const title = normalize(item.title);
    if (title !== input && /[([]\s*(?:original karaoke|karaoke|instrumental)\b/i.test(title)) continue;

    const artistId = credit.map(person => person.artist?.id || normalize(person.name || "")).join("|");
    const exact = title === input;
    const live = /\blive\b|\btour\b|ライブ/i.test(item.disambiguation || "") ||
      (item.releases?.length > 0 && item.releases.every(release => /\btour\b|\blive\b|ライブ/i.test(release.title)));
    candidates.push({
      id: item.id, title: item.title, artist, artistId,
      score: Number(item.score || 0) + (exact ? 35 : 0) - (live ? 12 : 0)
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const seen = new Set();
  return candidates.flatMap(({ id, title, artist, artistId }) => {
    const key = normalize(title) + "\u0000" + artistId;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ id, title, artist, artistId }];
  }).slice(0, 45);
}

async function fetchSongs(key, query, artist) {
  const delay = Math.max(0, nextRequestAt - Date.now());
  if (delay > 4500) throw new Error("Search queue full");
  nextRequestAt = Date.now() + delay + 1100;
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
  const url = new URL(catalog);
  url.search = new URLSearchParams({ query: searchQuery(query, artist), fmt: "json", limit: "100" });
  const response = await fetch(url, {
    headers: { "User-Agent": userAgent, Accept: "application/json" },
    signal: AbortSignal.timeout(8500)
  });
  if (!response.ok) throw new Error("MusicBrainz HTTP " + response.status);
  const data = await response.json();
  const songs = readRecordings(data.recordings, query);
  cache.delete(key);
  cache.set(key, { songs, expires: Date.now() + cacheLifetime });
  if (cache.size > 80) cache.delete(cache.keys().next().value);
  return songs;
}

async function handleSearch(url) {
  const query = url.searchParams.get("q")?.normalize("NFKC").trim() || "";
  const artist = url.searchParams.get("artist")?.normalize("NFKC").trim() || "";
  if (!query || query.length > 100 || artist.length > 100) {
    return Response.json({ error: "invalid_search" }, { status: 400 });
  }
  const key = JSON.stringify([normalize(query), normalize(artist)]);
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return Response.json({ songs: previous.songs });
  if (!pending.has(key)) {
    pending.set(key, fetchSongs(key, query, artist).finally(() => pending.delete(key)));
  }
  try {
    return Response.json({ songs: await pending.get(key) });
  } catch (error) {
    console.error("MusicBrainz search:", error.message);
    return Response.json({ error: "catalog_unavailable" }, { status: 503 });
  }
}

const headers = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    if (url.pathname === "/api/songs") return handleSearch(url);
    if (!Object.hasOwn(assets, url.pathname)) return new Response("Not found", { status: 404 });
    const { content, type } = assets[url.pathname];
    return new Response(content, { headers: { ...headers, "Content-Type": type + "; charset=utf-8" } });
  }
};
