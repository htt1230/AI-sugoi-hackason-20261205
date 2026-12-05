// ジャケット画像（無い・読めない曲は淡い面に disc-3）。juhachiban/cover.js と同じ作り（機能どうしで import しないため複製）
import { esc, icon } from '/js/util.js';
import { coverUrl } from '/js/api.js';

export function coverHtml(song, size = 250) {
  const url = coverUrl(song.releaseId, size);
  return `<span class="bd-cover">${icon('disc-3', 'bd-cover__note', 24)}${url ? `<img src="${esc(url)}" alt="" loading="lazy" data-cover>` : ''}</span>`;
}
if (!window.__bdCoverWatch) {
  window.__bdCoverWatch = true;
  document.addEventListener('error', (e) => { if (e.target.matches?.('img[data-cover]')) e.target.remove(); }, true);
}
export const songOf = (r) => ({
  mbid: r.mbid ?? null, title: r.title, artist: r.artist, artistMbid: r.artistMbid ?? null,
  releaseId: r.releaseId ?? null, lengthMs: r.lengthMs ?? null, year: r.year ?? null, tags: r.tags || [],
});
