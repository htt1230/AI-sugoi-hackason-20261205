// ジャケット画像（読めなければ曲名の頭文字の図案が見える）
import { esc } from '/js/util.js';
import { coverUrl } from '/js/api.js';

export const initialOf = (t) => (Array.from(String(t || '?').trim())[0] || '?').toUpperCase();

export function coverHtml(song, size = 250) {
  const url = coverUrl(song.releaseId, size);
  return `<span class="jb-cover"><span class="jb-cover__glyph">${esc(initialOf(song.title))}</span>${url ? `<img src="${esc(url)}" alt="" loading="lazy" data-cover>` : ''}</span>`;
}

/** img の読み込み失敗は消し、成功したら現れる（error は泡立たないので capture で拾う） */
export function watchCovers(root) {
  root.addEventListener('error', (e) => { if (e.target.matches?.('img[data-cover]')) e.target.remove(); }, true);
  root.addEventListener('load', (e) => { if (e.target.matches?.('img[data-cover]')) e.target.classList.add('is-in'); }, true);
}

export const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const songOf = (r) => ({
  mbid: r.mbid ?? null, title: r.title, artist: r.artist, artistMbid: r.artistMbid ?? null,
  releaseId: r.releaseId ?? null, lengthMs: r.lengthMs ?? null, year: r.year ?? null, tags: r.tags || [],
});
