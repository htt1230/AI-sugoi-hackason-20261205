// ラベルをタップしたときに開く小さな詳細（ジャケット・年・長さ・ジャンル）と「この人にリクエスト」
import { esc, gsap } from '/js/util.js';
import { coverUrl } from '/js/api.js';
import * as sel from '/js/selectors.js';

const songOf = (r) => ({ mbid: r.mbid ?? null, title: r.title, artist: r.artist, artistMbid: r.artistMbid ?? null, releaseId: r.releaseId ?? null, lengthMs: r.lengthMs ?? null, year: r.year ?? null, tags: r.tags || [] });
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function mountSheet(host, ctx) {
  const { api, store, toast } = ctx;
  let current = null;
  host.className = 'bd-sheet';
  host.hidden = true;

  function open(entry, near) {
    const { room, me } = store.state;
    const owner = sel.member(room, entry.memberId);
    if (!owner) return;
    const mine = owner.id === me.id;
    const url = coverUrl(entry.releaseId, 250);
    const bits = [entry.year, sel.fmtLen(entry.lengthMs) !== '--:--' ? sel.fmtLen(entry.lengthMs) : null].filter(Boolean).join(' · ');
    current = entry.id;
    host.innerHTML = `
      <div class="bd-sheet__top">
        <span class="bd-cover"><span class="bd-cover__g">${esc((Array.from(entry.title.trim())[0] || '?').toUpperCase())}</span>${url ? `<img src="${esc(url)}" alt="" data-cover>` : ''}</span>
        <div class="grow">
          <div class="bd-sheet__title">${esc(entry.title)}</div>
          <div class="bd-sheet__artist ellipsis">${esc(entry.artist)}</div>
          <div class="bd-sheet__meta"><span class="ch${mine ? ' ch--me' : ''}">${sel.chLabel(owner)}</span> ${esc(owner.name)} の十八番${bits ? ` · ${esc(bits)}` : ''}</div>
        </div>
        <button class="bd-x" data-act="close" aria-label="閉じる">×</button>
      </div>
      ${(entry.tags || []).length ? `<div class="bd-sheet__tags">${entry.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
      ${near.length ? `<p class="bd-sheet__near">同じ歌手：${near.map((m) => `<span class="ch">${sel.chLabel(m)}</span> ${esc(m.name)}`).join('、')} も十八番にしています</p>` : ''}
      <button class="btn btn--live bd-req" data-act="req">${mine ? '歌う順番に入れる' : `${esc(owner.name)}さんにリクエスト`}</button>`;
    host.hidden = false;
    const g = gsap();
    if (g && !calm()) g.fromTo(host, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' });
    host._entry = entry; host._owner = owner;
  }

  function close() {
    if (host.hidden) return;
    current = null; host.hidden = true;
    host.dispatchEvent(new CustomEvent('sheetclose'));
  }

  host.addEventListener('error', (e) => { if (e.target.matches?.('img[data-cover]')) e.target.remove(); }, true);
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'close') return close();
    if (b.dataset.act === 'req') {
      const { room, me } = store.state;
      const entry = host._entry, owner = host._owner;
      b.disabled = true;
      try {
        await api.enqueue(room.code, owner.id, songOf(entry));
        toast(owner.id === me.id ? `「${entry.title}」を歌う順番に入れました` : `${owner.name}さんの十八番をリクエストしました`);
        close();
      } catch { toast('リクエストできませんでした'); b.disabled = false; }
    }
  });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  return { open, close, get current() { return current; }, destroy() { document.removeEventListener('keydown', onKey); } };
}
